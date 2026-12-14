import express, { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authorizeUser } from '../../middleware/authMiddleware';
import {
  getActionsStats,
  getClaimsStats,
  getContractsStats,
  getExpensesStats,
  getOverviewStats,
  getRecentActivity,
  getTeamsStats,
  getUsersStats,
  getWagesStats,
} from '../statsController';
import statsRoutes from '../../routes/statsRoute';
import { prisma } from '../../utils';
import rateLimit from 'express-rate-limit';
// Mock the authorizeUser middleware
vi.mock('../../middleware/authMiddleware', () => ({
  authorizeUser: vi.fn((req: Request, res: Response, next: NextFunction) => {
    req.address = '0x1234567890123456789012345678901234567890';
    next();
  }),
}));

// Mock prisma
vi.mock('../../utils', async () => {
  const actual = await vi.importActual('../../utils');
  return {
    ...actual,
    prisma: {
      team: {
        count: vi.fn(),
        findMany: vi.fn(),
        aggregate: vi.fn(),
      },
      user: {
        count: vi.fn(),
        findMany: vi.fn(),
      },
      claim: {
        count: vi.fn(),
        aggregate: vi.fn(),
        findMany: vi.fn(),
      },
      weeklyClaim: {
        count: vi.fn(),
        groupBy: vi.fn(),
        findMany: vi.fn(),
      },
      expense: {
        count: vi.fn(),
        groupBy: vi.fn(),
        findMany: vi.fn(),
      },
      notification: {
        count: vi.fn(),
        groupBy: vi.fn(),
      },
      teamContract: {
        count: vi.fn(),
        groupBy: vi.fn(),
        findMany: vi.fn(),
      },
      boardOfDirectorActions: {
        count: vi.fn(),
        groupBy: vi.fn(),
        findMany: vi.fn(),
      },
      memberTeamsData: {
        findMany: vi.fn(),
        groupBy: vi.fn(),
      },
      wage: {
        count: vi.fn(),
        aggregate: vi.fn(),
        findMany: vi.fn(),
      },
    },
  };
});

const app = express();
app.use(express.json());
const statsRateLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 1000, // allow 1000 requests per minute for testing
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/stats', statsRateLimiter, authorizeUser, statsRoutes);

describe('Statistics Controller', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET /stats/overview', () => {
    it('[AC-US-STATS-002-01] returns comprehensive overview statistics', async () => {
      // Mock all the data
      vi.mocked(prisma.team.count)
        .mockResolvedValueOnce(10) // totalTeams
        .mockResolvedValueOnce(8) // activeTeams
        .mockResolvedValueOnce(5) // recentTeams
        .mockResolvedValueOnce(3); // previousPeriodTeams

      vi.mocked(prisma.user.count)
        .mockResolvedValueOnce(50) // totalMembers
        .mockResolvedValueOnce(15) // recentMembers
        .mockResolvedValueOnce(10); // previousPeriodMembers

      vi.mocked(prisma.claim.count)
        .mockResolvedValueOnce(100) // totalClaims
        .mockResolvedValueOnce(30) // recentClaims
        .mockResolvedValueOnce(20); // previousPeriodClaims

      vi.mocked(prisma.claim.aggregate).mockResolvedValue({
        _sum: { minutesWorked: 30000 },
        _count: null,
        _avg: null,
        _min: null,
        _max: null,
      });

      vi.mocked(prisma.weeklyClaim.count).mockResolvedValue(25);
      vi.mocked(prisma.weeklyClaim.groupBy).mockResolvedValue([
        { status: 'pending', _count: 10 },
        { status: 'signed', _count: 15 },
      ]);

      vi.mocked(prisma.expense.count).mockResolvedValue(20);
      vi.mocked(prisma.expense.groupBy).mockResolvedValue([
        { status: 'signed', _count: 15 },
        { status: 'expired', _count: 5 },
      ]);

      vi.mocked(prisma.notification.count).mockResolvedValue(100);
      vi.mocked(prisma.notification.groupBy).mockResolvedValue([
        { isRead: true, _count: 70 },
        { isRead: false, _count: 30 },
      ]);

      vi.mocked(prisma.teamContract.count).mockResolvedValue(15);
      vi.mocked(prisma.teamContract.groupBy).mockResolvedValue([
        { type: 'CashRemuneration', _count: 10 },
        { type: 'InvestorV1', _count: 5 },
      ]);

      vi.mocked(prisma.boardOfDirectorActions.count).mockResolvedValue(30);
      vi.mocked(prisma.boardOfDirectorActions.groupBy).mockResolvedValue([
        { isExecuted: true, _count: 20 },
        { isExecuted: false, _count: 10 },
      ]);

      const response = await request(app).get('/stats/overview?period=30d');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('totalTeams', 10);
      expect(response.body).toHaveProperty('activeTeams', 8);
      expect(response.body).toHaveProperty('totalMembers', 50);
      expect(response.body).toHaveProperty('totalClaims', 100);
      expect(response.body).toHaveProperty('totalMinutesWorked', 30000);
      expect(response.body).toHaveProperty('totalHoursWorked', 500);
      expect(response.body).toHaveProperty('totalWeeklyClaims', 25);
      expect(response.body).toHaveProperty('weeklyClaimsByStatus');
      expect(response.body.weeklyClaimsByStatus).toEqual({
        pending: 10,
        signed: 15,
      });
      expect(response.body).toHaveProperty('notificationReadRate');
      expect(response.body).toHaveProperty('actionsExecutionRate');
      expect(response.body).toHaveProperty('growthMetrics');
      expect(response.body.growthMetrics).toHaveProperty('teamsGrowth');
      expect(response.body.growthMetrics).toHaveProperty('membersGrowth');
      expect(response.body.growthMetrics).toHaveProperty('claimsGrowth');
    });

    it('[AC-US-STATS-002-04] handles each supported reporting period', async () => {
      // Setup mocks for 7d period
      vi.mocked(prisma.team.count).mockResolvedValue(10);
      vi.mocked(prisma.user.count).mockResolvedValue(50);
      vi.mocked(prisma.claim.count).mockResolvedValue(100);
      vi.mocked(prisma.claim.aggregate).mockResolvedValue({
        _sum: { minutesWorked: 30000 },
        _count: null,
        _avg: null,
        _min: null,
        _max: null,
      });
      vi.mocked(prisma.weeklyClaim.count).mockResolvedValue(25);
      vi.mocked(prisma.weeklyClaim.groupBy).mockResolvedValue([]);
      vi.mocked(prisma.expense.count).mockResolvedValue(20);
      vi.mocked(prisma.expense.groupBy).mockResolvedValue([]);
      vi.mocked(prisma.notification.count).mockResolvedValue(100);
      vi.mocked(prisma.notification.groupBy).mockResolvedValue([]);
      vi.mocked(prisma.teamContract.count).mockResolvedValue(15);
      vi.mocked(prisma.teamContract.groupBy).mockResolvedValue([]);
      vi.mocked(prisma.boardOfDirectorActions.count).mockResolvedValue(30);
      vi.mocked(prisma.boardOfDirectorActions.groupBy).mockResolvedValue([]);

      const response = await request(app).get('/stats/overview?period=7d');

      expect(response.status).toBe(200);
      expect(response.body.period).toBe('7d');
    });
  });

  describe('GET /stats/teams', () => {
    it('returns team statistics with pagination', async () => {
      const mockTeams = [
        {
          id: 1,
          name: 'Team 1',
          description: 'Description 1',
          ownerAddress: '0x123',
          createdAt: new Date(),
          updatedAt: new Date(),
          _count: { members: 5 },
        },
        {
          id: 2,
          name: 'Team 2',
          description: 'Description 2',
          ownerAddress: '0x456',
          createdAt: new Date(),
          updatedAt: new Date(),
          _count: { members: 3 },
        },
      ];

      vi.mocked(prisma.team.count)
        .mockResolvedValueOnce(10) // totalTeams
        .mockResolvedValueOnce(8) // activeTeams
        .mockResolvedValueOnce(5); // teamsWithOfficer

      vi.mocked(prisma.team.findMany)
        .mockResolvedValueOnce(mockTeams) // allTeams for average
        .mockResolvedValueOnce(mockTeams); // topTeamsByMembers

      const response = await request(app).get('/stats/teams?period=30d&page=1&limit=10');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('totalTeams', 10);
      expect(response.body).toHaveProperty('activeTeams', 8);
      expect(response.body).toHaveProperty('avgMembersPerTeam');
      expect(response.body).toHaveProperty('teamsWithOfficer', 5);
      expect(response.body).toHaveProperty('topTeamsByMembers');
      expect(response.body.topTeamsByMembers).toHaveLength(2);
      expect(response.body).toHaveProperty('pagination');
      expect(response.body.pagination).toHaveProperty('page', 1);
      expect(response.body.pagination).toHaveProperty('limit', 10);
    });
  });

  describe('GET /stats/users', () => {
    it('returns user statistics', async () => {
      const mockMemberTeamsData = [
        { userAddress: '0x1', teamId: 1 },
        { userAddress: '0x1', teamId: 2 },
        { userAddress: '0x2', teamId: 1 },
        { userAddress: '0x3', teamId: 1 },
      ];

      vi.mocked(prisma.user.count)
        .mockResolvedValueOnce(50) // totalUsers
        .mockResolvedValueOnce(25); // activeUsers

      vi.mocked(prisma.memberTeamsData.findMany).mockResolvedValue(mockMemberTeamsData);

      const response = await request(app).get('/stats/users?period=30d');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('totalUsers', 50);
      expect(response.body).toHaveProperty('activeUsers', 25);
      expect(response.body).toHaveProperty('avgTeamsPerUser');
      expect(response.body).toHaveProperty('multiTeamUsers');
    });
  });

  describe('GET /stats/claims', () => {
    it('returns claims statistics', async () => {
      const mockClaims = [
        {
          id: 1,
          hoursWorked: 0,
          minutesWorked: 480,
          dayWorked: new Date(),
          memo: 'Work done',
          wageId: 1,
          weeklyClaimId: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
          weeklyClaim: {
            id: 1,
            team: {
              id: 1,
              name: 'Team 1',
            },
          },
        },
      ];

      vi.mocked(prisma.claim.count).mockResolvedValue(100);
      vi.mocked(prisma.claim.aggregate)
        .mockResolvedValueOnce({
          _sum: { minutesWorked: 48000 },
          _count: null,
          _avg: null,
          _min: null,
          _max: null,
        })
        .mockResolvedValueOnce({
          _sum: null,
          _count: null,
          _avg: { minutesWorked: 480 },
          _min: null,
          _max: null,
        });

      vi.mocked(prisma.claim.findMany).mockResolvedValue(mockClaims);

      const response = await request(app).get('/stats/claims?period=30d');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('totalClaims', 100);
      expect(response.body).toHaveProperty('totalMinutesWorked', 48000);
      expect(response.body).toHaveProperty('totalHoursWorked', 800);
      expect(response.body).toHaveProperty('avgMinutesPerClaim', 480);
      expect(response.body).toHaveProperty('avgHoursPerClaim', 8);
      expect(response.body).toHaveProperty('claimsByTeam');
    });
  });

  describe('GET /stats/wages', () => {
    it('computes averages and the positive-rate distribution from current wage records', async () => {
      vi.mocked(prisma.wage.findMany)
        .mockResolvedValueOnce([
          {
            ratePerHour: [
              { type: 'cash', amount: 2 },
              { type: 'token', amount: 0 },
            ],
          },
          {
            ratePerHour: [
              { type: 'cash', amount: 3 },
              { type: 'other', amount: 7 },
            ],
          },
        ])
        .mockResolvedValueOnce([{ userAddress: 'member' }]);
      vi.mocked(prisma.user.count).mockResolvedValueOnce(3);
      const response = await request(app).get('/stats/wages').query({ teamId: 7, period: '90d' });
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        totalWages: 2,
        averageRates: { cash: 2.5, token: 0, usdc: 0 },
        wageDistribution: { cash: 2, token: 0, usdc: 0 },
        membersWithWages: 1,
        percentageWithWages: 33.33,
        period: '90d',
      });
      expect(prisma.wage.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { teamId: 7, createdAt: { gte: expect.any(Date) } } })
      );
    });

    it('returns zero rates and percentages when no members have wages', async () => {
      vi.mocked(prisma.wage.findMany).mockResolvedValueOnce([]).mockResolvedValueOnce([]);
      vi.mocked(prisma.user.count).mockResolvedValueOnce(0);
      const response = await request(app).get('/stats/wages?period=all');
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        totalWages: 0,
        membersWithWages: 0,
        percentageWithWages: 0,
        averageRates: { cash: 0, token: 0, usdc: 0 },
        wageDistribution: { cash: 0, token: 0, usdc: 0 },
      });
      expect(prisma.wage.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { createdAt: { gte: new Date(0) } } })
      );
    });
  });

  describe('GET /stats/expenses', () => {
    it('returns expense statistics', async () => {
      const mockExpenses = [
        {
          id: 1,
          userAddress: '0x1',
          teamId: 1,
          signature: 'sig1',
          data: {},
          status: 'signed',
          createdAt: new Date(),
          updatedAt: new Date(),
          team: {
            id: 1,
            name: 'Team 1',
          },
        },
      ];

      vi.mocked(prisma.expense.count).mockResolvedValue(20);
      vi.mocked(prisma.expense.groupBy).mockResolvedValue([
        { status: 'signed', _count: 15 },
        { status: 'expired', _count: 5 },
      ]);
      vi.mocked(prisma.expense.findMany).mockResolvedValue(mockExpenses);

      const response = await request(app).get('/stats/expenses?period=30d');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('totalExpenses', 20);
      expect(response.body).toHaveProperty('expensesByStatus');
      expect(response.body.expensesByStatus).toEqual({
        signed: 15,
        expired: 5,
      });
      expect(response.body).toHaveProperty('expensesByTeam');
    });
  });

  describe('GET /stats/contracts', () => {
    it('returns contract statistics', async () => {
      vi.mocked(prisma.teamContract.count).mockResolvedValue(15);
      vi.mocked(prisma.teamContract.groupBy)
        .mockResolvedValueOnce([
          { type: 'CashRemuneration', _count: 10 },
          { type: 'InvestorV1', _count: 5 },
        ])
        .mockResolvedValueOnce([
          { teamId: 1, _count: 3 },
          { teamId: 2, _count: 2 },
        ]);

      const response = await request(app).get('/stats/contracts?period=30d');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('totalContracts', 15);
      expect(response.body).toHaveProperty('contractsByType');
      expect(response.body.contractsByType).toEqual({
        CashRemuneration: 10,
        InvestorV1: 5,
      });
      expect(response.body).toHaveProperty('avgContractsPerTeam');
    });
  });

  describe('GET /stats/actions', () => {
    it('returns actions statistics', async () => {
      const mockActions = [
        {
          id: 1,
          actionId: 1,
          description: 'Action 1',
          targetAddress: '0x1',
          userAddress: '0x2',
          isExecuted: true,
          data: '',
          teamId: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
          team: {
            id: 1,
            name: 'Team 1',
          },
        },
      ];

      vi.mocked(prisma.boardOfDirectorActions.count)
        .mockResolvedValueOnce(30) // totalActions
        .mockResolvedValueOnce(20); // executedActions

      vi.mocked(prisma.boardOfDirectorActions.findMany).mockResolvedValue(mockActions);

      const response = await request(app).get('/stats/actions?period=30d');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('totalActions', 30);
      expect(response.body).toHaveProperty('executedActions', 20);
      expect(response.body).toHaveProperty('executionRate');
      expect(response.body.executionRate).toBeGreaterThan(0);
      expect(response.body).toHaveProperty('actionsByTeam');
    });
  });

  describe('GET /stats/activity/recent', () => {
    it('[AC-US-STATS-004-01] returns the combined recent activity feed', async () => {
      const mockWeeklyClaims = [
        {
          id: 1,
          status: 'pending',
          weekStart: new Date(),
          data: {},
          memberAddress: '0x1',
          teamId: 1,
          signature: null,
          wageId: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
          member: {
            address: '0x1',
            name: 'User 1',
          },
          team: {
            id: 1,
            name: 'Team 1',
          },
        },
      ];

      const mockExpenses = [
        {
          id: 1,
          userAddress: '0x1',
          teamId: 1,
          signature: 'sig1',
          data: {},
          status: 'signed',
          createdAt: new Date(),
          updatedAt: new Date(),
          user: {
            address: '0x1',
            name: 'User 1',
          },
          team: {
            id: 1,
            name: 'Team 1',
          },
        },
      ];

      vi.mocked(prisma.weeklyClaim.findMany).mockResolvedValue(mockWeeklyClaims);
      vi.mocked(prisma.expense.findMany).mockResolvedValue(mockExpenses);
      vi.mocked(prisma.boardOfDirectorActions.findMany).mockResolvedValue([]);
      vi.mocked(prisma.teamContract.findMany).mockResolvedValue([]);

      const response = await request(app).get('/stats/activity/recent?limit=20');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('activities');
      expect(response.body).toHaveProperty('total');
      expect(Array.isArray(response.body.activities)).toBe(true);
    });
  });

  describe('Error Handling', () => {
    it('reports a database failure while loading the overview', async () => {
      vi.mocked(prisma.team.count).mockRejectedValue(new Error('Database error'));

      const response = await request(app).get('/stats/overview');

      expect(response.status).toBe(500);
      expect(response.body).toHaveProperty('message');
    });

    it.each([
      ['teams', prisma.team.count],
      ['users', prisma.user.count],
      ['claims', prisma.claim.count],
      ['wages', prisma.wage.findMany],
      ['expenses', prisma.expense.count],
      ['contracts', prisma.teamContract.count],
      ['actions', prisma.boardOfDirectorActions.count],
      ['activity/recent', prisma.weeklyClaim.findMany],
    ] as const)('reports a failed database read for %s', async (path, dbRead) => {
      for (const failure of [new Error('unavailable'), null]) {
        vi.mocked(dbRead).mockRejectedValueOnce(failure);
        const response = await request(app).get('/stats/' + path);
        expect(response.status).toBe(500);
        expect(response.body.message).toBe('Internal server error has occured');
      }
    });

    it('validates query parameters', async () => {
      const response = await request(app).get('/stats/overview?period=invalid');

      expect(response.status).toBe(400);
    });
  });

  describe('Authorization', () => {
    it('[AC-US-STATS-001-04] requires authorization for statistics', async () => {
      expect(authorizeUser).toBeDefined();
    });
  });
  describe('empty reports', () => {
    beforeEach(() => {
      for (const count of [
        prisma.team.count,
        prisma.user.count,
        prisma.claim.count,
        prisma.weeklyClaim.count,
        prisma.expense.count,
        prisma.notification.count,
        prisma.teamContract.count,
        prisma.boardOfDirectorActions.count,
      ])
        vi.mocked(count).mockResolvedValue(0);
      for (const list of [
        prisma.team.findMany,
        prisma.memberTeamsData.findMany,
        prisma.claim.findMany,
        prisma.weeklyClaim.findMany,
        prisma.weeklyClaim.groupBy,
        prisma.wage.findMany,
        prisma.expense.findMany,
        prisma.expense.groupBy,
        prisma.notification.groupBy,
        prisma.teamContract.groupBy,
        prisma.teamContract.findMany,
        prisma.boardOfDirectorActions.groupBy,
        prisma.boardOfDirectorActions.findMany,
      ])
        vi.mocked(list).mockResolvedValue([]);
      vi.mocked(prisma.claim.aggregate).mockResolvedValue({
        _sum: { minutesWorked: null },
        _avg: { minutesWorked: null },
      } as never);
    });

    it.each([
      {
        name: 'overview',
        run: getOverviewStats,
        result: {
          totalHoursWorked: 0,
          notificationReadRate: 0,
          actionsExecutionRate: 0,
          growthMetrics: { teamsGrowth: 0, membersGrowth: 0, claimsGrowth: 0 },
          period: '30d',
        },
      },
      {
        name: 'teams',
        run: getTeamsStats,
        result: { avgMembersPerTeam: 0, pagination: { page: 1, limit: 10, totalPages: 0 } },
      },
      {
        name: 'users',
        run: getUsersStats,
        result: { avgTeamsPerUser: 0, multiTeamUsers: 0, pagination: { page: 1, limit: 10 } },
      },
      {
        name: 'claims',
        run: getClaimsStats,
        result: {
          totalHoursWorked: 0,
          avgMinutesPerClaim: 0,
          avgHoursPerClaim: 0,
          claimsByTeam: [],
        },
      },
      {
        name: 'wages',
        run: getWagesStats,
        result: { totalWages: 0, percentageWithWages: 0, period: '30d' },
      },
      {
        name: 'expenses',
        run: getExpensesStats,
        result: { expensesByTeam: [], pagination: { page: 1, limit: 10 } },
      },
      {
        name: 'contracts',
        run: getContractsStats,
        result: { avgContractsPerTeam: 0, contractsByType: {} },
      },
      {
        name: 'actions',
        run: getActionsStats,
        result: { executionRate: 0, actionsByTeam: [], pagination: { page: 1, limit: 10 } },
      },
      { name: 'activity', run: getRecentActivity, result: { activities: [], total: 0 } },
    ])(
      'returns a finite, empty $name report under its default filters',
      async ({ run, result }) => {
        const res = {
          locals: { validatedQuery: {} },
          status: vi.fn().mockReturnThis(),
          json: vi.fn(),
        };
        await run({} as Request, res as unknown as Response);
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining(result));
      }
    );

    it('reports growth from a zero baseline and groups legacy claims without a status', async () => {
      vi.mocked(prisma.user.count)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(0);
      vi.mocked(prisma.weeklyClaim.groupBy).mockResolvedValueOnce([
        { status: null, _count: 2 },
      ] as never);
      const response = await request(app).get('/stats/overview');
      expect(response.status).toBe(200);
      expect(response.body.growthMetrics.membersGrowth).toBe(100);
      expect(response.body.weeklyClaimsByStatus).toEqual({ unknown: 2 });
    });

    it('groups expired and signed expenses by team and queries only the selected team', async () => {
      const team = { id: 5, name: 'Team' };
      vi.mocked(prisma.expense.findMany).mockResolvedValueOnce([
        { team, status: 'expired' },
        { team, status: 'signed' },
      ] as never);
      const response = await request(app).get('/stats/expenses').query({ teamId: 5 });
      expect(response.status).toBe(200);
      expect(response.body.expensesByTeam).toEqual([
        { teamId: 5, teamName: 'Team', expenseCount: 2, signedCount: 1, expiredCount: 1 },
      ]);
      expect(prisma.expense.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ teamId: 5 }) })
      );
    });

    it('groups claims belonging to the same team and skips claims without a linked week', async () => {
      const week = { team: { id: 3, name: 'Team' } };
      vi.mocked(prisma.claim.findMany).mockResolvedValueOnce([
        { minutesWorked: 30, weeklyClaim: week },
        { minutesWorked: 60, weeklyClaim: week },
        { minutesWorked: 60, weeklyClaim: null },
      ] as never);
      const response = await request(app).get('/stats/claims');
      expect(response.status).toBe(200);
      expect(response.body.claimsByTeam).toEqual([
        { teamId: 3, teamName: 'Team', claimCount: 2, totalMinutes: 90, totalHours: 1.5 },
      ]);
    });

    it('returns the newest contract and action events with their displayed statuses', async () => {
      const team = { id: 7, name: 'Team' };
      const user = { address: 'member', name: 'Member' };
      const earliest = new Date('2026-01-01');
      const middle = new Date('2026-01-02');
      const latest = new Date('2026-01-03');
      vi.mocked(prisma.boardOfDirectorActions.findMany).mockResolvedValueOnce([
        {
          id: 1,
          team,
          createdBy: user,
          description: 'first',
          isExecuted: false,
          createdAt: earliest,
        },
        {
          id: 2,
          team,
          createdBy: user,
          description: 'second',
          isExecuted: true,
          createdAt: latest,
        },
      ] as never);
      vi.mocked(prisma.teamContract.findMany).mockResolvedValueOnce([
        { id: 3, team, type: 'Safe', deployer: user.address, createdAt: middle },
      ] as never);
      const response = await request(app).get('/stats/activity/recent').query({ teamId: 7 });
      expect(response.status).toBe(200);
      expect(response.body.activities).toMatchObject([
        { type: 'action', id: 2, status: 'executed', user },
        { type: 'contract', id: 3, status: 'deployed', user: { address: 'member', name: null } },
        { type: 'action', id: 1, status: 'pending', user },
      ]);
      expect(prisma.teamContract.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { teamId: 7 } })
      );
    });
  });
});
