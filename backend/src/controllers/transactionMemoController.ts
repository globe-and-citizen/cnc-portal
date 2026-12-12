import { Request, Response } from 'express';
import { errorResponse, prisma } from '../utils';
import {
  deleteTransactionMemoQuerySchema,
  getTransactionMemosQuerySchema,
  upsertTransactionMemoBodySchema,
  z,
} from '../validation';

type GetTransactionMemosQuery = z.infer<typeof getTransactionMemosQuerySchema>;
type DeleteTransactionMemoQuery = z.infer<typeof deleteTransactionMemoQuerySchema>;
type UpsertTransactionMemoBody = z.infer<typeof upsertTransactionMemoBodySchema>;

const AUTHOR_SELECT = {
  author: { select: { name: true, address: true, imageUrl: true } },
} as const;

const isRecordNotFound = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025';

/** List the transaction memos visible to any member of one team. */
export const getTransactionMemos = async (req: Request, res: Response) => {
  const { teamId } = res.locals.validatedQuery as GetTransactionMemosQuery;

  try {
    const memos = await prisma.transactionMemo.findMany({
      where: { teamId },
      orderBy: { updatedAt: 'desc' },
      include: AUTHOR_SELECT,
    });
    return res.status(200).json(memos);
  } catch (error) {
    return errorResponse(500, error, res);
  }
};

/** Create or replace the memo of one team transaction. */
export const upsertTransactionMemo = async (req: Request, res: Response) => {
  const authorAddress = req.address;
  const { teamId, txHash, memo } = req.body as UpsertTransactionMemoBody;

  try {
    const saved = await prisma.transactionMemo.upsert({
      where: { teamId_txHash: { teamId, txHash } },
      create: { teamId, txHash, memo, authorAddress },
      update: { memo, authorAddress },
      include: AUTHOR_SELECT,
    });
    return res.status(200).json(saved);
  } catch (error) {
    return errorResponse(500, error, res);
  }
};

/** Remove the memo of one team transaction. */
export const deleteTransactionMemo = async (req: Request, res: Response) => {
  const { teamId, txHash } = res.locals.validatedQuery as DeleteTransactionMemoQuery;

  try {
    await prisma.transactionMemo.delete({ where: { teamId_txHash: { teamId, txHash } } });
    return res.status(200).json({ success: true });
  } catch (error) {
    if (isRecordNotFound(error)) return errorResponse(404, 'Transaction memo not found', res);
    return errorResponse(500, error, res);
  }
};
