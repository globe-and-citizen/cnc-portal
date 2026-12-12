import request from 'supertest';
import express, { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { TransactionNotFoundError } from 'viem';
import { prisma } from '../../utils';
import publicClient from '../../utils/viem.config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import transactionMemoRoutes from '../../routes/transactionMemoRoute';
import { authorizeUser } from '../../middleware/authMiddleware';

const CALLER_ADDRESS = '0x1234567890123456789012345678901234567890';
const OTHER_ADDRESS = '0x9876543210987654321098765432109876543210';
const TX_HASH = `0x${'a'.repeat(64)}`;

vi.mock('../../middleware/authMiddleware', () => ({
  authorizeUser: vi.fn((req: Request, res: Response, next: NextFunction) => {
    req.address = CALLER_ADDRESS;
    next();
  }),
}));

vi.mock('../../utils/viem.config', () => ({
  default: { getTransaction: vi.fn() },
}));

vi.mock('../../utils', async () => {
  const actual = await vi.importActual('../../utils');
  return {
    ...actual,
    prisma: {
      transactionMemo: {
        findMany: vi.fn(),
        upsert: vi.fn(),
        delete: vi.fn(),
      },
      team: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
      },
    },
  };
});

const app = express();
app.use(express.json());
app.use(
  '/',
  rateLimit({ windowMs: 15 * 60 * 1000, max: 1000 }),
  authorizeUser,
  transactionMemoRoutes
);

const AUTHOR_INCLUDE = { author: { select: { name: true, address: true, imageUrl: true } } };

const mockMemo = {
  id: 1,
  teamId: 1,
  txHash: TX_HASH,
  memo: 'Client invoice #INV-0142',
  authorAddress: CALLER_ADDRESS,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const givenTeam = (ownerAddress: string, isArchived = false) =>
  vi.mocked(prisma.team.findUnique).mockResolvedValue({ ownerAddress, isArchived } as never);

const givenSender = (from: string) =>
  vi.mocked(publicClient.getTransaction).mockResolvedValue({ from } as never);

const putMemo = (body: Record<string, unknown>) =>
  request(app)
    .put('/')
    .send({ teamId: 1, txHash: TX_HASH, memo: 'Client invoice #INV-0142', ...body });

describe('TransactionMemo Controller', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    givenTeam(OTHER_ADDRESS);
    givenSender(CALLER_ADDRESS);
    vi.mocked(prisma.team.findFirst).mockResolvedValue({ id: 1 } as never);
  });

  describe('GET /', () => {
    it('returns 400 when teamId is missing', async () => {
      expect((await request(app).get('/')).status).toBe(400);
    });

    it('[AC-US-ACCT-011-08] returns 403 when the caller is not a team member', async () => {
      vi.mocked(prisma.team.findFirst).mockResolvedValueOnce(null as never);
      const response = await request(app).get('/').query({ teamId: 1 });
      expect(response.status).toBe(403);
    });

    it('[AC-US-ACCT-011-08] lets any member read the team memos, newest first', async () => {
      vi.mocked(prisma.transactionMemo.findMany).mockResolvedValueOnce([mockMemo] as never);

      const response = await request(app).get('/').query({ teamId: 1 });

      expect(response.status).toBe(200);
      expect(response.body).toEqual([JSON.parse(JSON.stringify(mockMemo))]);
      expect(prisma.transactionMemo.findMany).toHaveBeenCalledWith({
        where: { teamId: 1 },
        orderBy: { updatedAt: 'desc' },
        include: AUTHOR_INCLUDE,
      });
    });

    it('returns 500 on a server error', async () => {
      vi.mocked(prisma.transactionMemo.findMany).mockRejectedValueOnce('boom' as never);
      expect((await request(app).get('/').query({ teamId: 1 })).status).toBe(500);
    });
  });

  describe('PUT /', () => {
    it('[AC-US-ACCT-011-10] rejects an empty or too long memo', async () => {
      expect((await putMemo({ memo: '   ' })).status).toBe(400);
      expect((await putMemo({ memo: 'x'.repeat(501) })).status).toBe(400);
      expect(prisma.transactionMemo.upsert).not.toHaveBeenCalled();
    });

    it('[AC-US-ACCT-011-10] rejects a malformed transaction hash', async () => {
      expect((await putMemo({ txHash: `${TX_HASH}-3` })).status).toBe(400);
    });

    it('[AC-US-ACCT-011-06] [AC-US-ACCT-011-04] saves the sender memo under the lowercase hash', async () => {
      vi.mocked(prisma.transactionMemo.upsert).mockResolvedValueOnce(mockMemo as never);

      const response = await putMemo({
        txHash: `0x${'A'.repeat(64)}`,
        memo: '  Client invoice #INV-0142  ',
      });

      expect(response.status).toBe(200);
      expect(prisma.transactionMemo.upsert).toHaveBeenCalledWith({
        where: { teamId_txHash: { teamId: 1, txHash: TX_HASH } },
        create: {
          teamId: 1,
          txHash: TX_HASH,
          memo: 'Client invoice #INV-0142',
          authorAddress: CALLER_ADDRESS,
        },
        update: { memo: 'Client invoice #INV-0142', authorAddress: CALLER_ADDRESS },
        include: AUTHOR_INCLUDE,
      });
    });

    it('[AC-US-ACCT-011-08] lets the owner write a memo without reading the chain', async () => {
      givenTeam(CALLER_ADDRESS);
      vi.mocked(prisma.transactionMemo.upsert).mockResolvedValueOnce(mockMemo as never);

      const response = await putMemo({});

      expect(response.status).toBe(200);
      expect(publicClient.getTransaction).not.toHaveBeenCalled();
    });

    it('[AC-US-ACCT-011-08] returns 403 when another member sent the transaction', async () => {
      givenSender(OTHER_ADDRESS);

      const response = await putMemo({});

      expect(response.status).toBe(403);
      expect(prisma.transactionMemo.upsert).not.toHaveBeenCalled();
    });

    it('[AC-US-ACCT-011-10] returns 404 when the chain does not know the transaction', async () => {
      vi.mocked(publicClient.getTransaction).mockRejectedValueOnce(
        new TransactionNotFoundError({ hash: TX_HASH as `0x${string}` })
      );

      const response = await putMemo({});

      expect(response.status).toBe(404);
      expect(response.body.message).toBe('Transaction not found');
    });

    it('returns 500 when the chain read fails', async () => {
      vi.mocked(publicClient.getTransaction).mockRejectedValueOnce(new Error('rpc down'));
      expect((await putMemo({})).status).toBe(500);
    });

    it('[AC-US-ACCT-011-08] returns 409 when the team is archived', async () => {
      givenTeam(CALLER_ADDRESS, true);

      const response = await putMemo({});

      expect(response.status).toBe(409);
      expect(prisma.transactionMemo.upsert).not.toHaveBeenCalled();
    });

    it('returns 403 when the caller is not a team member', async () => {
      vi.mocked(prisma.team.findFirst).mockResolvedValueOnce(null as never);
      expect((await putMemo({})).status).toBe(403);
    });

    it('returns 500 when the memo cannot be saved', async () => {
      vi.mocked(prisma.transactionMemo.upsert).mockRejectedValueOnce('boom' as never);
      expect((await putMemo({})).status).toBe(500);
    });
  });

  describe('DELETE /', () => {
    const deleteMemo = () => request(app).delete('/').query({ teamId: 1, txHash: TX_HASH });

    it('[AC-US-ACCT-011-04] lets the sender remove the memo', async () => {
      vi.mocked(prisma.transactionMemo.delete).mockResolvedValueOnce(mockMemo as never);

      const response = await deleteMemo();

      expect(response.status).toBe(200);
      expect(prisma.transactionMemo.delete).toHaveBeenCalledWith({
        where: { teamId_txHash: { teamId: 1, txHash: TX_HASH } },
      });
    });

    it('[AC-US-ACCT-011-08] returns 403 when another member sent the transaction', async () => {
      givenSender(OTHER_ADDRESS);
      expect((await deleteMemo()).status).toBe(403);
      expect(prisma.transactionMemo.delete).not.toHaveBeenCalled();
    });

    it('returns 404 when the transaction has no memo', async () => {
      vi.mocked(prisma.transactionMemo.delete).mockRejectedValueOnce({ code: 'P2025' } as never);

      const response = await deleteMemo();

      expect(response.status).toBe(404);
      expect(response.body.message).toBe('Transaction memo not found');
    });

    it('returns 500 on a server error', async () => {
      vi.mocked(prisma.transactionMemo.delete).mockRejectedValueOnce('boom' as never);
      expect((await deleteMemo()).status).toBe(500);
    });
  });
});
