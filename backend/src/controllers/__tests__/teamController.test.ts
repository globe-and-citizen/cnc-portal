import { faker } from '@faker-js/faker';
import { Prisma, Team, User } from '../../generated/prisma/client';
import express, { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authorizeUser } from '../../middleware/authMiddleware';
import teamRoutes from '../../routes/teamRoutes';
import { addNotification, prisma } from '../../utils';

const ACTIVE_OFFICER_VERSION = '2.0.0';

const { mockGetPresignedDownloadUrl, mockCaller } = vi.hoisted(() => ({
  mockGetPresignedDownloadUrl: vi.fn((key: string) => `https://signed.example.com/${key}`),
  // Mutable so a test can sign the caller in as an admin.
  mockCaller: { roles: ['ROLE_USER'] as string[] },
}));

// Mock the authorizeUser middleware
vi.mock('../../middleware/authMiddleware', () => ({
  authorizeUser: vi.fn((req: Request, res: Response, next: NextFunction) => {
    req.address = '0x1234567890123456789012345678901234567890';
    req.user = {
      address: '0x1234567890123456789012345678901234567890',
      roles: mockCaller.roles,
    } as unknown as User;
    next();
  }),
}));

vi.mock('../../middleware/teamAuthzMiddleware', () => ({
  requireTeamMember: vi.fn(() => (req: Request, res: Response, next: NextFunction) => next()),
  requireTeamOwner: vi.fn(() => (req: Request, res: Response, next: NextFunction) => next()),
  rejectIfArchived: vi.fn(() => (req: Request, res: Response, next: NextFunction) => next()),
}));

// Mock prisma
vi.mock('../../utils', async () => {
  const actual = await vi.importActual('../../utils');
  return {
    ...actual,
    prisma: {
      team: {
        findUnique: vi.fn(),
        create: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      user: {
        findUnique: vi.fn(),
        create: vi.fn(),
      },
      teamMember: {
        findUnique: vi.fn(),
        create: vi.fn(),
        createMany: vi.fn(),
      },
      boardOfDirectorActions: {
        deleteMany: vi.fn(),
      },
      memberTeamsData: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        deleteMany: vi.fn(),
      },
      teamContract: {
        deleteMany: vi.fn(),
      },
      weeklyClaim: {
        deleteMany: vi.fn(),
      },
      claim: {
        deleteMany: vi.fn(),
      },
      wage: {
        deleteMany: vi.fn(),
        findMany: vi.fn(),
      },
      expense: {
        deleteMany: vi.fn(),
      },
    },
    addNotification: vi.fn(),
  };
});

// Mock viem config
vi.mock('../../utils/viem.config', () => ({
  default: {
    readContract: vi.fn(),
  },
}));

vi.mock('../../services/storageService', () => ({
  getPresignedDownloadUrl: mockGetPresignedDownloadUrl,
}));

const app = express();
app.use(express.json());
app.use('/', authorizeUser, teamRoutes);

const mockOwner: User = {
  address: '0x1234567890123456789012345678901234567890',
  name: 'Test Owner',
  nonce: '123456',
  imageUrl: 'https://example.com/image.jpg',
  createdAt: new Date(),
  updatedAt: new Date(),
};
const mockTeamData = {
  name: 'Test Team',
  description: 'Test Description',
  members: [
    { address: faker.finance.ethereumAddress(), name: 'Member 1' },
    { address: faker.finance.ethereumAddress(), name: 'Member 2' },
  ],
};

const teamMockResolve = {
  ...mockTeamData,
  id: 1,
  ownerAddress: mockOwner.address,

  members: [
    {
      address: '0x2222222222222222222222222222222222222222',
      name: 'Member 1',
      imageUrl: 'https://example.com/image.jpg',
      nonce: '',
      createdAt: new Date(),
      updatedAt: new Date(),
      Wage: [],
    },
    {
      address: mockOwner.address,
      name: mockOwner.name,
      imageUrl: 'https://example.com/image.jpg',
      nonce: '',
      createdAt: new Date(),
      updatedAt: new Date(),
      Wage: [],
    },
  ],
} as unknown as Team;

describe('Team Controller', () => {
  describe('addTeam', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it('returns 400 if invalid wallet address provided', async () => {
      const response = await request(app)
        .post('/')
        .send({
          ...mockTeamData,
          members: [{ address: 'invalid-address', name: 'Invalid Member' }],
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('Invalid');
    });

    it('creates a company and returns it', async () => {
      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockOwner);
      vi.spyOn(prisma.team, 'create').mockResolvedValue(teamMockResolve);

      const response = await request(app).post('/').send(mockTeamData);

      expect(response.status).toBe(201);
      expect(response.body.name).toEqual('Test Team');
    });

    it('[AC-US-COMPANIES-001-03] creates a team with its owner in the member list', async () => {
      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockOwner);
      vi.spyOn(prisma.team, 'create').mockResolvedValue(teamMockResolve);

      const response = await request(app).post('/').send(mockTeamData);

      expect(response.status).toBe(201);
      const data = vi.mocked(prisma.team.create).mock.calls[0][0].data;
      expect(data.ownerAddress).toBe(mockOwner.address);
      expect(data.members.connect).toContainEqual({ address: mockOwner.address });
      expect(data.memberTeamsData.create).toContainEqual({ memberAddress: mockOwner.address });
    });

    it('returns 404 if owner is not found', async () => {
      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(null);

      const response = await request(app).post('/').send(mockTeamData);

      expect(response.status).toBe(404);
      expect(response.body.message).toEqual('Owner not found');
      expect(prisma.team.create).not.toHaveBeenCalled();
    });

    it('returns 500 if there is a server error', async () => {
      vi.spyOn(prisma.user, 'findUnique').mockRejectedValue(new Error('Server error'));

      const response = await request(app).post('/').send(mockTeamData);

      expect(response.status).toBe(500);
      expect(response.body.message).toEqual('Internal server error has occured');
    });

    it('does not write any officerAddress field on team creation', async () => {
      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockOwner);
      vi.spyOn(prisma.team, 'create').mockResolvedValue(teamMockResolve);

      const response = await request(app).post('/').send({
        name: 'No Officer Team',
        description: 'desc',
        members: mockTeamData.members,
      });

      expect(response.status).toBe(201);
      // Officer is now managed via POST /contract/officer; team.create must
      // not touch any officerAddress column (the column no longer exists).
      const createCall = vi.mocked(prisma.team.create).mock.calls[0][0];
      expect(createCall.data).not.toHaveProperty('officerAddress');
    });

    it('falls back notification author to empty string when owner address is missing', async () => {
      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
        ...mockOwner,
        address: undefined,
      } as unknown as User);
      vi.spyOn(prisma.team, 'create').mockResolvedValue(teamMockResolve);

      const response = await request(app)
        .post('/')
        .send({
          ...mockTeamData,
          members: [
            {
              address: '0x1234567890123456789012345678901234567890',
              name: 'Caller',
            },
          ],
        });

      expect(response.status).toBe(201);
      expect(vi.mocked(addNotification)).toHaveBeenCalledWith(
        expect.any(Array),
        expect.objectContaining({ author: '' })
      );
    });

    it('returns 500 when addTeam throws non-Error value', async () => {
      vi.spyOn(prisma.user, 'findUnique').mockRejectedValue('boom' as never);

      const response = await request(app).post('/').send(mockTeamData);

      expect(response.status).toBe(500);
      expect(response.body.message).toBe('Internal server error has occured');
    });

    it('auto-generates a slug from the team name', async () => {
      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockOwner);
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue(null);
      vi.spyOn(prisma.team, 'create').mockResolvedValue(teamMockResolve);

      const response = await request(app)
        .post('/')
        .send({ ...mockTeamData, name: 'Acme Corp' });

      expect(response.status).toBe(201);
      const createCall = vi.mocked(prisma.team.create).mock.calls[0][0];
      expect(createCall.data).toMatchObject({ slug: 'acme-corp' });
    });

    it('[AC-US-COMPANIES-001-06] appends a numeric suffix when the slug is already taken', async () => {
      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockOwner);
      // `acme-corp` is taken; the next candidate is free.
      vi.spyOn(prisma.team, 'findUnique').mockImplementation((async (args: {
        where: { slug: string };
      }) => (args.where.slug === 'acme-corp' ? { id: 1 } : null)) as never);
      vi.spyOn(prisma.team, 'create').mockResolvedValue(teamMockResolve);

      const response = await request(app)
        .post('/')
        .send({ ...mockTeamData, name: 'Acme Corp' });

      expect(response.status).toBe(201);
      const createCall = vi.mocked(prisma.team.create).mock.calls[0][0];
      expect(createCall.data).toMatchObject({ slug: 'acme-corp-2' });
    });

    it('retries once with a fresh slug when the insert loses a unique-constraint race', async () => {
      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockOwner);
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue(null);
      const slugRace = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '6.19.2',
      });
      vi.spyOn(prisma.team, 'create')
        .mockRejectedValueOnce(slugRace)
        .mockResolvedValueOnce(teamMockResolve);

      const response = await request(app)
        .post('/')
        .send({ ...mockTeamData, name: 'Acme Corp' });

      expect(response.status).toBe(201);
      expect(prisma.team.create).toHaveBeenCalledTimes(2);
    });

    it('surfaces a 500 when team creation fails for a non-slug reason', async () => {
      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockOwner);
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue(null);
      vi.spyOn(prisma.team, 'create').mockRejectedValue(new Error('DB down'));

      const response = await request(app).post('/').send(mockTeamData);

      expect(response.status).toBe(500);
      expect(prisma.team.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('getTeam', () => {
    beforeEach(() => {
      vi.clearAllMocks();
      mockCaller.roles = ['ROLE_USER'];
    });

    it('returns 403 if user is not part of the team', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue({
        id: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
        name: 'Test Team',
        ownerAddress: '0xOwnerAddress',
        description: 'Test Description',
      });

      const response = await request(app).get('/1').query({ teamId: 1 }).set('address', '0xDEF');

      expect(response.status).toBe(403);
      expect(response.body.message).toBe('Unauthorized');
    });

    it.each([['ROLE_ADMIN'], ['ROLE_SUPER_ADMIN']])(
      'returns 200 for a %s who is not part of the team',
      async (role) => {
        mockCaller.roles = [role];
        vi.spyOn(prisma.team, 'findUnique').mockResolvedValue({
          ...teamMockResolve,
          members: [
            {
              address: '0x2222222222222222222222222222222222222222',
              name: 'Member 1',
              imageUrl: null,
              Wage: [],
            },
          ],
        } as unknown as Team);
        // Non-members have no MemberTeamsData row for the team.
        vi.spyOn(prisma.memberTeamsData, 'findUnique').mockResolvedValue(null);

        const response = await request(app).get('/1');

        expect(response.status).toBe(200);
        expect(response.body.name).toBe('Test Team');
        expect(response.body.isHidden).toBe(false);
      }
    );

    it('[AC-US-COMPANIES-003-09] returns not found when the company is unavailable', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue(null);

      const response = await request(app).get('/1').query({ teamId: 1 }).set('address', '0xABC');

      expect(response.status).toBe(404);
      expect(response.body.message).toBe('Team not found');
    });

    it('[AC-US-COMPANIES-003-05] returns team data when the requester is a member', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue(teamMockResolve);
      vi.spyOn(prisma.memberTeamsData, 'findUnique').mockResolvedValue({
        isHidden: false,
      } as never);

      const response = await request(app)
        .get('/1')
        .query({ teamId: 1 })
        .set('Authorization', 'Bearer mock-token');

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        id: 1,
        name: 'Test Team',
        ownerAddress: mockOwner.address,
        members: expect.arrayContaining([expect.objectContaining({ address: mockOwner.address })]),
      });
    });

    it('exposes isMigrated=true when current officer matches the active network version', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue({
        ...teamMockResolve,
        teamOfficers: [
          {
            id: 7,
            address: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
            teamId: 1,
            deployer: mockOwner.address,
            deployBlockNumber: null,
            deployedAt: null,
            previousOfficerId: null,
            version: ACTIVE_OFFICER_VERSION,
            createdAt: new Date(),
            updatedAt: new Date(),
            previousOfficer: null,
            contracts: [],
          },
        ],
        teamContracts: [],
      } as never);
      vi.spyOn(prisma.memberTeamsData, 'findUnique').mockResolvedValue({
        isHidden: false,
      } as never);

      const response = await request(app).get('/1');
      expect(response.status).toBe(200);
      expect(response.body.isMigrated).toBe(true);
      expect(response.body.currentOfficer?.version).toBe(ACTIVE_OFFICER_VERSION);
    });

    it('exposes isMigrated=true for a point release of the active generation', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue({
        ...teamMockResolve,
        teamOfficers: [
          {
            id: 7,
            address: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
            teamId: 1,
            deployer: mockOwner.address,
            deployBlockNumber: null,
            deployedAt: null,
            previousOfficerId: null,
            // One minor above the generation floor: still V2, still migrated.
            version: '2.1.0',
            createdAt: new Date(),
            updatedAt: new Date(),
            previousOfficer: null,
            contracts: [],
          },
        ],
        teamContracts: [],
      } as never);
      vi.spyOn(prisma.memberTeamsData, 'findUnique').mockResolvedValue({
        isHidden: false,
      } as never);

      const response = await request(app).get('/1');
      expect(response.status).toBe(200);
      expect(response.body.isMigrated).toBe(true);
    });

    it('exposes isMigrated=false when current officer is legacy', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue({
        ...teamMockResolve,
        teamOfficers: [
          {
            id: 7,
            address: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
            teamId: 1,
            deployer: mockOwner.address,
            deployBlockNumber: null,
            deployedAt: null,
            previousOfficerId: null,
            version: 'legacy',
            createdAt: new Date(),
            updatedAt: new Date(),
            previousOfficer: null,
            contracts: [],
          },
        ],
        teamContracts: [],
      } as never);
      vi.spyOn(prisma.memberTeamsData, 'findUnique').mockResolvedValue({
        isHidden: false,
      } as never);

      const response = await request(app).get('/1');
      expect(response.status).toBe(200);
      expect(response.body.isMigrated).toBe(false);
    });

    it('returns 500 if an exception is thrown', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockRejectedValue(new Error('DB failure'));

      const response = await request(app).get('/1').query({ teamId: 1 }).set('address', '0xABC');

      expect(response.status).toBe(500);
      expect(response.body.message).toBe('Internal server error has occured');
    });

    it('returns 500 if getTeam throws non-Error value', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockRejectedValue('failure' as never);

      const response = await request(app).get('/1');

      expect(response.status).toBe(500);
      expect(response.body.message).toBe('Internal server error has occured');
    });
  });

  describe('getAllTeams', () => {
    beforeEach(() => {
      vi.clearAllMocks();
      mockCaller.roles = ['ROLE_USER'];
    });

    it('[AC-US-TEAM-OPS-001-01] returns all teams for an administrator when no userAddress is provided', async () => {
      mockCaller.roles = ['ROLE_ADMIN'];
      const mockTeams = [
        {
          id: 1,
          name: 'Team 1',
          description: 'Description 1',
          ownerAddress: '0xOtherOwner',
          _count: { members: 3 },
          teamOfficers: [],
        },
        {
          id: 2,
          name: 'Team 2',
          description: 'Description 2',
          ownerAddress: mockOwner.address,
          _count: { members: 5 },
          teamOfficers: [],
        },
      ];

      vi.spyOn(prisma.team, 'findMany').mockResolvedValue(mockTeams);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([] as never);

      const response = await request(app).get('/');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(
        mockTeams.map(({ teamOfficers: _teamOfficers, ...t }) => ({
          ...t,
          currentOfficer: null,
          isMigrated: false,
          isArchived: false,
          isHidden: false,
          isFavorite: false,
          teamContracts: [],
          callerWage: null,
        }))
      );
      expect(prisma.team.findMany).toHaveBeenCalledWith({
        where: { isArchived: false },
        include: {
          _count: { select: { members: true } },
          members: { select: { address: true, name: true } },
          teamOfficers: {
            where: { nextOfficer: { is: null } },
            take: 1,
            include: {
              previousOfficer: { select: { id: true, address: true } },
              contracts: true,
            },
          },
          teamContracts: { where: { officerId: null } },
        },
      });
    });

    it('returns 200 and all teams for a super administrator when no userAddress is provided', async () => {
      mockCaller.roles = ['ROLE_SUPER_ADMIN'];
      vi.spyOn(prisma.team, 'findMany').mockResolvedValue([] as never);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([] as never);

      const response = await request(app).get('/');

      expect(response.status).toBe(200);
      expect(response.body).toEqual([]);
      expect(prisma.team.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { isArchived: false } })
      );
    });

    /**
     * Covers:
     * - [AC-US-COMPANIES-003-04]
     * - [AC-US-TEAM-OPS-001-08]
     */
    it('rejects a regular user requesting the unfiltered platform list', async () => {
      const response = await request(app).get('/');

      expect(response.status).toBe(403);
      expect(response.body.message).toBe('Unauthorized');
      expect(prisma.team.findMany).not.toHaveBeenCalled();
    });

    it('returns 200 and only user teams when userAddress matches callerAddress', async () => {
      const mockTeams = [
        {
          id: 1,
          name: 'Team 1',
          description: 'Description 1',
          ownerAddress: mockOwner.address,
          _count: { members: 3 },
          teamOfficers: [],
        },
        {
          id: 2,
          name: 'Team 2',
          description: 'Description 2',
          ownerAddress: mockOwner.address,
          _count: { members: 5 },
          teamOfficers: [],
        },
      ];

      vi.spyOn(prisma.team, 'findMany').mockResolvedValue(mockTeams);
      vi.spyOn(prisma.memberTeamsData, 'findMany').mockResolvedValue([
        { teamId: 1, isHidden: false },
        { teamId: 2, isHidden: false },
      ] as never);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([] as never);

      const response = await request(app).get('/').query({ userAddress: mockOwner.address });

      expect(response.status).toBe(200);
      expect(response.body).toEqual(
        mockTeams.map(({ teamOfficers: _teamOfficers, ...t }) => ({
          ...t,
          currentOfficer: null,
          isMigrated: false,
          isArchived: false,
          isHidden: false,
          isFavorite: false,
          teamContracts: [],
          callerWage: null,
        }))
      );
      expect(prisma.team.findMany).toHaveBeenCalledWith({
        where: {
          OR: [
            {
              isArchived: false,
              memberTeamsData: {
                some: {
                  memberAddress: mockOwner.address,
                  isHidden: false,
                },
              },
            },
          ],
        },
        include: {
          _count: { select: { members: true } },
          members: { select: { address: true, name: true } },
          teamOfficers: {
            where: { nextOfficer: { is: null } },
            take: 1,
            include: {
              previousOfficer: { select: { id: true, address: true } },
              contracts: true,
            },
          },
          teamContracts: { where: { officerId: null } },
        },
      });
    });

    it("attaches the caller's own active wage to each team it belongs to", async () => {
      vi.spyOn(prisma.team, 'findMany').mockResolvedValue([
        { id: 1, name: 'Team 1', ownerAddress: mockOwner.address, teamOfficers: [] },
        { id: 2, name: 'Team 2', ownerAddress: mockOwner.address, teamOfficers: [] },
      ] as never);
      vi.spyOn(prisma.memberTeamsData, 'findMany').mockResolvedValue([] as never);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([
        { id: 9, teamId: 2, userAddress: mockOwner.address, maximumHoursPerWeek: 40 },
      ] as never);

      const response = await request(app).get('/').query({ userAddress: mockOwner.address });

      expect(response.status).toBe(200);
      // Only the team the caller actually draws a wage on carries one.
      expect(response.body[0].callerWage).toBeNull();
      expect(response.body[1].callerWage).toMatchObject({ id: 9, teamId: 2 });
      // A single query for the whole page, scoped to the caller's active wages.
      expect(prisma.wage.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.wage.findMany).toHaveBeenCalledWith({
        where: {
          userAddress: mockOwner.address,
          teamId: { in: [1, 2] },
          nextWageId: null,
        },
      });
    });

    it('[AC-US-COMPANIES-003-07] returns an empty list when the member has no companies', async () => {
      vi.spyOn(prisma.team, 'findMany').mockResolvedValue([] as never);
      vi.spyOn(prisma.memberTeamsData, 'findMany').mockResolvedValue([] as never);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([] as never);

      const response = await request(app).get('/').query({ userAddress: mockOwner.address });

      expect(response.status).toBe(200);
      expect(response.body).toEqual([]);
      expect(prisma.wage.findMany).not.toHaveBeenCalled();
    });

    it('[AC-US-COMPANIES-007-02] includes hidden companies when requested', async () => {
      vi.spyOn(prisma.team, 'findMany').mockResolvedValue([]);
      vi.spyOn(prisma.memberTeamsData, 'findMany').mockResolvedValue([] as never);

      await request(app)
        .get('/')
        .query({ userAddress: mockOwner.address, showHidden: 'true', showArchived: 'false' });

      expect(prisma.team.findMany).toHaveBeenCalled();
      const callArg = vi.mocked(prisma.team.findMany).mock.calls[0][0] as {
        where: { OR: Array<Record<string, unknown>> };
      };
      const hiddenActiveBranch = callArg.where.OR.find(
        (clause) =>
          'memberTeamsData' in clause &&
          typeof clause.memberTeamsData === 'object' &&
          clause.memberTeamsData !== null &&
          'some' in clause.memberTeamsData &&
          (clause.memberTeamsData.some as { isHidden?: boolean }).isHidden === true &&
          (clause as { isArchived?: boolean }).isArchived === false
      );
      expect(hiddenActiveBranch).toBeDefined();

      const archivedHiddenBranch = callArg.where.OR.find(
        (clause) =>
          (clause as { isArchived?: boolean }).isArchived === true &&
          'memberTeamsData' in clause &&
          (clause.memberTeamsData as { some?: { isHidden?: boolean } }).some?.isHidden === true
      );
      expect(archivedHiddenBranch).toBeDefined();
    });

    it('scopes archived-only filter to memberships still listed as visible when showHidden is false', async () => {
      vi.spyOn(prisma.team, 'findMany').mockResolvedValue([]);
      vi.spyOn(prisma.memberTeamsData, 'findMany').mockResolvedValue([] as never);

      await request(app)
        .get('/')
        .query({ userAddress: mockOwner.address, showHidden: 'false', showArchived: 'true' });

      const callArg = vi.mocked(prisma.team.findMany).mock.calls[0][0] as {
        where: { OR: Array<Record<string, unknown>> };
      };
      const archivedBranch = callArg.where.OR.find(
        (clause) =>
          (clause as { isArchived?: boolean }).isArchived === true &&
          'memberTeamsData' in clause &&
          clause.memberTeamsData !== null &&
          typeof clause.memberTeamsData === 'object' &&
          'some' in clause.memberTeamsData
      );
      expect(archivedBranch).toBeDefined();
      expect(
        (archivedBranch as { memberTeamsData: { some: { isHidden?: boolean } } }).memberTeamsData
          .some
      ).toMatchObject({ isHidden: false });
    });

    it('returns 400 when userAddress is invalid', async () => {
      const response = await request(app)
        .get('/')
        .query({ userAddress: '0xDifferentAddress1234567890123456789' });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('Invalid');
    });

    it('returns 403 when userAddress does not match callerAddress', async () => {
      const response = await request(app)
        .get('/')
        .query({ userAddress: '0x9999999999999999999999999999999999999999' });

      expect(response.status).toBe(403);
      expect(response.body.message).toBe('Unauthorized');
    });

    it('[AC-US-COMPANIES-003-08] reports a company-list persistence failure', async () => {
      mockCaller.roles = ['ROLE_ADMIN'];
      vi.spyOn(prisma.team, 'findMany').mockRejectedValue(new Error('Database failure'));

      const response = await request(app).get('/');

      expect(response.status).toBe(500);
      expect(response.body.message).toBe('Internal server error has occured');
    });

    it('returns 500 if getAllTeams throws non-Error value', async () => {
      mockCaller.roles = ['ROLE_ADMIN'];
      vi.spyOn(prisma.team, 'findMany').mockRejectedValue('failure' as never);

      const response = await request(app).get('/');

      expect(response.status).toBe(500);
      expect(response.body.message).toBe('Internal server error has occured');
    });
  });

  describe('updateTeam', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it.each([
      {
        body: { isArchived: true },
        status: 403,
        message: 'Unauthorized: Only team owner can archive/unarchive the team',
      },
      { body: {}, status: 400, message: 'No fields to update' },
    ])('rejects an ineligible team update $body', async ({ body, status, message }) => {
      vi.mocked(prisma.team.findUnique).mockResolvedValueOnce({
        id: 1,
        ownerAddress: '0x1111111111111111111111111111111111111111',
        isArchived: false,
        members: [{ address: mockOwner.address }],
      } as never);
      const response = await request(app).put('/1').send(body);
      expect(response.status).toBe(status);
      expect(response.body.message).toBe(message);
      expect(prisma.team.update).not.toHaveBeenCalled();
    });

    it('[AC-US-COMPANIES-004-06] rejects metadata updates for an unavailable company', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue(null);

      const response = await request(app).put('/1').send({
        id: 1,
        name: 'Updated Team',
        description: 'Updated Description',
      });

      expect(response.status).toBe(404);
      expect(response.body.message).toBe('Team not found');
    });

    it('[AC-US-COMPANIES-007-05] rejects visibility updates from a non-member', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue({
        id: 1,
        ownerAddress: faker.finance.ethereumAddress(),
        isArchived: false,
        members: [],
        name: 'Test Team',
        description: 'Test Description',
      });

      const response = await request(app).put('/1').send({ isHidden: true });

      expect(response.status).toBe(403);
      expect(response.body.message).toBe('Unauthorized: Caller is not a member of the team');
      expect(prisma.team.update).not.toHaveBeenCalled();
    });

    it('[AC-US-COMPANIES-007-06] rejects visibility updates for an unavailable company', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue(null);

      const response = await request(app).put('/1').send({ isHidden: true });

      expect(response.status).toBe(404);
      expect(response.body.message).toBe('Team not found');
      expect(prisma.team.update).not.toHaveBeenCalled();
    });

    it('[AC-US-COMPANIES-004-02] rejects metadata updates from a non-owner', async () => {
      const mockTeam = {
        id: 1,
        ownerAddress: faker.finance.ethereumAddress(),
        members: [{ address: mockOwner.address }],
        name: 'Test Team',
        description: 'Test Description',
      };

      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue(mockTeam);

      const response = await request(app).put('/1').send({
        id: 1,
        name: 'Updated Team',
        description: 'Updated Description',
      });

      expect(response.status).toBe(403);
      expect(response.body.message).toBe('Unauthorized: Only team owner can update metadata');
    });

    describe('[AC-US-PAYROLL-015-01] weekly goals requirement', () => {
      const teamOwnedBy = (ownerAddress: string) => ({
        id: 1,
        ownerAddress,
        isArchived: false,
        members: [{ address: mockOwner.address }],
        name: 'Test Team',
        description: 'Test Description',
      });

      it('lets the owner require weekly goals', async () => {
        vi.spyOn(prisma.team, 'findUnique').mockResolvedValue(teamOwnedBy(mockOwner.address));
        const updateSpy = vi.spyOn(prisma.team, 'update').mockResolvedValue({
          ...teamOwnedBy(mockOwner.address),
          requireWeeklyGoals: true,
          teamOfficers: [],
          teamContracts: [],
        } as never);
        vi.spyOn(prisma.memberTeamsData, 'findUnique').mockResolvedValue(null);

        const response = await request(app).put('/1').send({ requireWeeklyGoals: true });

        expect(response.status).toBe(200);
        expect(updateSpy).toHaveBeenCalledWith(
          expect.objectContaining({ data: { requireWeeklyGoals: true } })
        );
        expect(response.body.requireWeeklyGoals).toBe(true);
      });

      it('rejects a member who is not the owner', async () => {
        vi.spyOn(prisma.team, 'findUnique').mockResolvedValue(
          teamOwnedBy(faker.finance.ethereumAddress())
        );

        const response = await request(app).put('/1').send({ requireWeeklyGoals: true });

        expect(response.status).toBe(403);
        expect(prisma.team.update).not.toHaveBeenCalled();
      });
    });

    it('[AC-US-COMPANIES-006-01] allows the owner to restore an archived company', async () => {
      const mockTeam = {
        id: 1,
        ownerAddress: mockOwner.address,
        isArchived: true,
        members: [{ address: mockOwner.address }],
        name: 'Test Team',
        description: 'Test Description',
      };

      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.team, 'update').mockResolvedValue({
        ...mockTeam,
        isArchived: false,
        teamOfficers: [],
        teamContracts: [],
        members: mockTeam.members.map((m) => ({ ...m, name: mockOwner.name })),
      } as never);
      vi.spyOn(prisma.memberTeamsData, 'findUnique').mockResolvedValue({
        isHidden: false,
      } as never);

      const response = await request(app).put('/1').send({ isArchived: false });

      expect(response.status).toBe(200);
      expect(response.body.isArchived).toBe(false);
    });

    /**
     * Covers:
     * - [AC-US-COMPANIES-006-06]
     * - [AC-US-COMPANIES-007-04]
     */
    it('allows a member to change visibility for an archived company', async () => {
      const mockTeam = {
        id: 1,
        ownerAddress: '0x9999999999999999999999999999999999999999',
        isArchived: true,
        members: [{ address: mockOwner.address }],
        name: 'Test Team',
        description: 'Test Description',
      };

      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.team, 'update').mockResolvedValue({
        ...mockTeam,
        teamOfficers: [],
        teamContracts: [],
        members: [{ address: mockOwner.address, name: mockOwner.name }],
      } as never);
      vi.spyOn(prisma.memberTeamsData, 'findUnique').mockResolvedValue({ isHidden: true } as never);

      const response = await request(app).put('/1').send({ isHidden: true });

      expect(response.status).toBe(200);
      expect(response.body.isHidden).toBe(true);
    });

    /**
     * Covers:
     * - [AC-US-COMPANIES-004-04]
     * - [AC-US-COMPANIES-006-07]
     */
    it('rejects metadata changes while the company is archived', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue({
        id: 1,
        ownerAddress: mockOwner.address,
        isArchived: true,
        members: [{ address: mockOwner.address }],
        name: 'Test Team',
        description: 'Test Description',
      });

      const response = await request(app).put('/1').send({ name: 'new name' });

      expect(response.status).toBe(409);
      expect(response.body.message).toBe('Team is archived — unarchive to modify');
    });

    it('returns 409 when re-archiving archived team', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue({
        id: 1,
        ownerAddress: mockOwner.address,
        isArchived: true,
        members: [{ address: mockOwner.address }],
        name: 'Test Team',
        description: 'Test Description',
      });

      const response = await request(app).put('/1').send({ isArchived: true });

      expect(response.status).toBe(409);
      expect(response.body.message).toBe('Team is archived — unarchive to modify');
    });

    it('updates company metadata and returns the company', async () => {
      const mockTeam = {
        id: 1,
        ownerAddress: mockOwner.address,
        isArchived: false,
        members: [{ address: mockOwner.address }],
        name: 'Test Team',
        description: 'Test Description',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.team, 'update').mockResolvedValue({
        ...mockTeam,
        name: 'Updated Team',
        description: 'Updated Description',
      });
      vi.spyOn(prisma.memberTeamsData, 'findUnique').mockResolvedValue({
        isHidden: false,
      } as never);

      const response = await request(app).put('/1').send({
        id: 1,

        owenrAddress: mockOwner.address,
        name: 'Updated Team',
        description: 'Updated Description',
      });

      expect(response.status).toBe(200);
      expect(response.body.name).toEqual('Updated Team');
    });

    it('returns 500 if there is a server error', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue({
        id: 1,
        ownerAddress: mockOwner.address,
        name: 'Test Team',
        description: 'Test Description',
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      vi.spyOn(prisma.team, 'update').mockRejectedValue(new Error('Server error'));

      const response = await request(app).put('/1').send(mockTeamData);

      expect(response.status).toBe(500);
      expect(response.body.message).toEqual('Internal server error has occured');
    });

    it('returns 500 when updateTeam throws non-Error value', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockRejectedValue('failure' as never);

      const response = await request(app).put('/1').send(mockTeamData);

      expect(response.status).toBe(500);
      expect(response.body.message).toEqual('Internal server error has occured');
    });
  });

  describe('[US-COMPANIES-009] pinning a company', () => {
    const memberTeam = {
      id: 1,
      ownerAddress: '0x9999999999999999999999999999999999999999',
      isArchived: false,
      members: [{ address: mockOwner.address }],
      name: 'Test Team',
      description: 'Test Description',
    };

    const mockSuccessfulUpdate = (team: typeof memberTeam, isFavorite: boolean) => {
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue(team);
      vi.spyOn(prisma.team, 'update').mockResolvedValue({
        ...team,
        teamOfficers: [],
        teamContracts: [],
        members: [{ address: mockOwner.address, name: mockOwner.name }],
      } as never);
      vi.spyOn(prisma.memberTeamsData, 'findUnique').mockResolvedValue({
        isHidden: false,
        isFavorite,
      } as never);
    };

    it('[AC-US-COMPANIES-009-01] saves the pin and returns it', async () => {
      mockSuccessfulUpdate(memberTeam, true);

      const response = await request(app).put('/1').send({ isFavorite: true });

      expect(response.status).toBe(200);
      expect(response.body.isFavorite).toBe(true);
    });

    it('[AC-US-COMPANIES-009-03] writes only the requesting member relationship', async () => {
      mockSuccessfulUpdate(memberTeam, true);

      await request(app).put('/1').send({ isFavorite: true });

      expect(prisma.team.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            memberTeamsData: {
              updateMany: {
                where: { teamId: 1, memberAddress: mockOwner.address },
                data: { isFavorite: true },
              },
            },
          },
        })
      );
    });

    it('[AC-US-COMPANIES-009-04] lets a member pin an archived company', async () => {
      mockSuccessfulUpdate({ ...memberTeam, isArchived: true }, true);

      const response = await request(app).put('/1').send({ isFavorite: true });

      expect(response.status).toBe(200);
    });

    it('still rejects metadata sent alongside a pin on an archived company', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue({
        ...memberTeam,
        isArchived: true,
        ownerAddress: mockOwner.address,
      });

      const response = await request(app).put('/1').send({ isFavorite: true, name: 'Renamed' });

      expect(response.status).toBe(409);
    });

    it('[AC-US-COMPANIES-009-06] rejects a pin from a non-member', async () => {
      const updateSpy = vi.spyOn(prisma.team, 'update');
      updateSpy.mockClear();
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue({ ...memberTeam, members: [] });

      const response = await request(app).put('/1').send({ isFavorite: true });

      expect(response.status).toBe(403);
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('[AC-US-COMPANIES-009-02] lists pinned companies first', async () => {
      vi.spyOn(prisma.team, 'findMany').mockResolvedValue([
        { ...memberTeam, id: 1, teamOfficers: [], teamContracts: [] },
        { ...memberTeam, id: 2, teamOfficers: [], teamContracts: [] },
      ] as never);
      vi.spyOn(prisma.memberTeamsData, 'findMany').mockResolvedValue([
        { teamId: 1, isHidden: false, isFavorite: false },
        { teamId: 2, isHidden: false, isFavorite: true },
      ] as never);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([] as never);

      const response = await request(app).get('/').query({ userAddress: mockOwner.address });

      expect(response.body.map((team: { id: number }) => team.id)).toEqual([2, 1]);
    });

    it('[AC-US-COMPANIES-009-05] keeps hidden companies out of the default list', async () => {
      vi.spyOn(prisma.team, 'findMany').mockResolvedValue([] as never);
      vi.spyOn(prisma.memberTeamsData, 'findMany').mockResolvedValue([] as never);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([] as never);

      await request(app).get('/').query({ userAddress: mockOwner.address });

      expect(prisma.team.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              {
                isArchived: false,
                memberTeamsData: { some: { memberAddress: mockOwner.address, isHidden: false } },
              },
            ],
          },
        })
      );
    });

    it('[AC-US-COMPANIES-009-01] returns each company with the pin of the caller', async () => {
      vi.spyOn(prisma.team, 'findMany').mockResolvedValue([
        { ...memberTeam, teamOfficers: [], teamContracts: [] },
      ] as never);
      vi.spyOn(prisma.memberTeamsData, 'findMany').mockResolvedValue([
        { teamId: 1, isHidden: false, isFavorite: true },
      ] as never);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([] as never);

      const response = await request(app).get('/').query({ userAddress: mockOwner.address });

      expect(response.body[0].isFavorite).toBe(true);
    });
  });

  describe('deleteTeam', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it('returns 204 when delete is called', async () => {
      vi.spyOn(prisma.team, 'delete').mockResolvedValue(teamMockResolve);

      const response = await request(app).delete('/1').set('address', '0xOwnerAddress');

      expect(response.status).toBe(204);
    });

    it('still returns 204 regardless of caller address when authz middleware allows request', async () => {
      vi.spyOn(prisma.team, 'delete').mockResolvedValue(teamMockResolve);

      const response = await request(app).delete('/1').set('address', '0xAnotherAddress');

      expect(response.status).toBe(204);
    });

    it('[AC-US-COMPANIES-008-02] removes the company and its related records', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue(teamMockResolve);
      vi.spyOn(prisma.team, 'delete').mockResolvedValue(teamMockResolve);
      vi.spyOn(prisma.boardOfDirectorActions, 'deleteMany').mockResolvedValue({
        count: 0,
      });
      vi.spyOn(prisma.memberTeamsData, 'deleteMany').mockResolvedValue({
        count: 0,
      });
      vi.spyOn(prisma.teamContract, 'deleteMany').mockResolvedValue({
        count: 0,
      });
      vi.spyOn(prisma.boardOfDirectorActions, 'deleteMany').mockResolvedValue({
        count: 0,
      });
      vi.spyOn(prisma.weeklyClaim, 'deleteMany').mockResolvedValue({
        count: 0,
      });
      vi.spyOn(prisma.claim, 'deleteMany').mockResolvedValue({
        count: 0,
      });
      vi.spyOn(prisma.wage, 'deleteMany').mockResolvedValue({
        count: 0,
      });
      vi.spyOn(prisma.expense, 'deleteMany').mockResolvedValue({
        count: 0,
      });

      const response = await request(app).delete('/1').set('address', '0xOwnerAddress');

      expect(response.status).toBe(204);
    });

    it('returns 500 if there is a server error', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue(teamMockResolve);
      vi.spyOn(prisma.team, 'delete').mockRejectedValue(new Error('Server error'));

      const response = await request(app).delete('/1').set('address', '0xOwnerAddress');

      expect(response.status).toBe(500);
      expect(response.body.message).toEqual('Internal server error has occured');
    });

    it('returns 500 when deleteTeam throws non-Error value', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockRejectedValue('failure' as never);

      const response = await request(app).delete('/1').set('address', '0xOwnerAddress');

      expect(response.status).toBe(500);
      expect(response.body.message).toEqual('Internal server error has occured');
    });
  });
});
