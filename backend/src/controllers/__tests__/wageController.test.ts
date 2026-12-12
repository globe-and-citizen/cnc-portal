import { Team, Wage } from '../../generated/prisma/client';
import express, { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import wageRoutes from '../../routes/wageRoute';
import { prisma } from '../../utils';

vi.mock('../../utils', async () => {
  const actual = await vi.importActual('../../utils');
  const prismaMock: Record<string, unknown> = {
    team: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
    },
    wage: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  };
  prismaMock.$transaction = vi.fn(async (cb: (tx: unknown) => unknown) => cb(prismaMock));
  return {
    ...actual,
    prisma: prismaMock,
  };
});
vi.mock('../../utils/viem.config');

// Mock the authorization middleware with proper hoisting
vi.mock('../../middleware/authMiddleware', () => ({
  authorizeUser: vi.fn((req: Request, res: Response, next: NextFunction) => {
    // Default behavior - can be overridden in tests
    req.address = '0x1234567890123456789012345678901234567890';
    next();
  }),
}));

// Import the mocked function after mocking
import { authorizeUser } from '../../middleware/authMiddleware';
const mockAuthorizeUser = vi.mocked(authorizeUser);

const app = express();
app.use(express.json());
// Mount the mocked authorizeUser so it sets req.address, matching production wiring.
app.use(mockAuthorizeUser);
app.use('/', wageRoutes);

const mockTeam = {
  id: 1,
  name: 'TeamName',
  ownerAddress: '0x1234567890123456789012345678901234567890',
  description: null,
  createdAt: new Date(),
  updatedAt: new Date(),
} as Team;

const mockWage = {
  id: 1,
  teamId: 1,
  userAddress: '0x1234567890123456789012345678901234567890',
  ratePerHour: [
    { type: 'cash', amount: 50 },
    { type: 'token', amount: 100 },
  ],
  overtimeRatePerHour: null,
  maximumOvertimeHoursPerWeek: null,
  maximumHoursPerWeek: 40,
  nextWageId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
} as unknown as Wage;

describe('Wage Controller', () => {
  it('[AC-US-PAYROLL-001-20] exposes no wage cancellation route', async () => {
    vi.clearAllMocks();
    const response = await request(app).delete('/1');
    expect(response.status).toBe(404);
    expect(prisma.wage.delete).not.toHaveBeenCalled();
    expect(prisma.wage.update).not.toHaveBeenCalled();
  });
  describe('PUT: /setWage', () => {
    beforeEach(() => {
      vi.clearAllMocks();
      // Reset to default behavior
      mockAuthorizeUser.mockImplementation((req: Request, res: Response, next: NextFunction) => {
        req.address = '0x1234567890123456789012345678901234567890';
        next();
      });
      // Default: requireTeamOwner middleware finds the team owned by the caller
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue({
        ...mockTeam,
        isArchived: false,
      });
    });

    it('reports a failed active wage lookup before creating a version', async () => {
      vi.mocked(prisma.wage.findFirst).mockRejectedValueOnce(new Error('unavailable'));
      const response = await request(app).put('/setWage').send({
        teamId: mockTeam.id,
        userAddress: mockWage.userAddress,
        maximumHoursPerWeek: mockWage.maximumHoursPerWeek,
        ratePerHour: mockWage.ratePerHour,
      });
      expect(response.status).toBe(500);
      expect(prisma.wage.create).not.toHaveBeenCalled();
    });

    it('returns 400 if required parameters are missing', async () => {
      const response = await request(app).put('/setWage').send({});

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('Invalid request body');
    });

    it('returns 400 if parameters are invalid', async () => {
      const response = await request(app)
        .put('/setWage')
        .send({
          teamId: 1,
          userAddress: '0x1234567890123456789012345678901234567890',
          ratePerHour: [
            { type: 'cash', amount: -50 },
            { type: 'token', amount: 100 },
          ],
          maximumHoursPerWeek: '0.5',
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('Invalid request body');
    });

    it('[AC-US-PAYROLL-001-21] rejects wage changes from a non-owner', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue({
        ...mockTeam,
        ownerAddress: '0x0000000000000000000000000000000000000000',
      });
      const response = await request(app)
        .put('/setWage')
        .send({
          teamId: 1,
          userAddress: '0x1234567890123456789012345678901234567890',
          ratePerHour: [
            { type: 'cash', amount: 50 },
            { type: 'token', amount: 100 },
          ],
          maximumHoursPerWeek: 40,
        });

      expect(response.status).toBe(403);
      expect(response.body.message).toBe('Unauthorized: Caller is not the owner of the team');
    });

    it('[AC-US-PAYROLL-001-02] creates a new wage if no previous wage exists', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.wage, 'findFirst').mockResolvedValue(null);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([]);
      vi.spyOn(prisma.wage, 'create').mockResolvedValue(mockWage);

      const response = await request(app)
        .put('/setWage')
        .send({
          teamId: 1,
          userAddress: '0x1234567890123456789012345678901234567890',
          ratePerHour: [
            { type: 'cash', amount: 50 },
            { type: 'token', amount: 100 },
          ],
          maximumHoursPerWeek: 40,
        });

      expect(response.status).toBe(201);
      expect(prisma.wage.create).toHaveBeenCalled();
    });

    it('[AC-US-PAYROLL-001-10] defaults the daily allowance to 8 hours', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.wage, 'findFirst').mockResolvedValue(null);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([]);
      const createSpy = vi.spyOn(prisma.wage, 'create').mockResolvedValue(mockWage);

      const response = await request(app)
        .put('/setWage')
        .send({
          teamId: 1,
          userAddress: '0x1234567890123456789012345678901234567890',
          ratePerHour: [{ type: 'cash', amount: 50 }],
          maximumHoursPerWeek: 40,
        });

      expect(response.status).toBe(201);
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ maximumHoursPerDay: 8 }),
        })
      );
    });

    it('persists the daily cap provided by the owner', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.wage, 'findFirst').mockResolvedValue(null);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([]);
      const createSpy = vi.spyOn(prisma.wage, 'create').mockResolvedValue(mockWage);

      const response = await request(app)
        .put('/setWage')
        .send({
          teamId: 1,
          userAddress: '0x1234567890123456789012345678901234567890',
          ratePerHour: [{ type: 'cash', amount: 50 }],
          maximumHoursPerWeek: 40,
          maximumHoursPerDay: 6,
        });

      expect(response.status).toBe(201);
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ maximumHoursPerDay: 6 }),
        })
      );
    });

    it('rejects a daily cap above 24 hours', async () => {
      const response = await request(app)
        .put('/setWage')
        .send({
          teamId: 1,
          userAddress: '0x1234567890123456789012345678901234567890',
          ratePerHour: [{ type: 'cash', amount: 50 }],
          maximumHoursPerWeek: 40,
          maximumHoursPerDay: 25,
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('Invalid request body');
    });

    it('stores DbNull when overtimeRatePerHour is explicitly null', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.wage, 'findFirst').mockResolvedValue(null);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([]);
      vi.spyOn(prisma.wage, 'create').mockResolvedValue(mockWage);

      const response = await request(app)
        .put('/setWage')
        .send({
          teamId: 1,
          userAddress: '0x1234567890123456789012345678901234567890',
          ratePerHour: [{ type: 'cash', amount: 50 }],
          overtimeRatePerHour: null,
          maximumHoursPerWeek: 40,
        });

      expect(response.status).toBe(201);
      expect(prisma.wage.create).toHaveBeenCalled();
    });

    it('persists overtime rates when provided', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.wage, 'findFirst').mockResolvedValue(null);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([]);
      vi.spyOn(prisma.wage, 'create').mockResolvedValue({
        ...mockWage,
        overtimeRatePerHour: [{ type: 'cash', amount: 75 }],
        maximumOvertimeHoursPerWeek: 8,
      } as Wage);

      const response = await request(app)
        .put('/setWage')
        .send({
          teamId: 1,
          userAddress: '0x1234567890123456789012345678901234567890',
          ratePerHour: [
            { type: 'cash', amount: 50 },
            { type: 'token', amount: 100 },
          ],
          overtimeRatePerHour: [{ type: 'cash', amount: 75 }],
          maximumOvertimeHoursPerWeek: 8,
          maximumHoursPerWeek: 40,
        });

      expect(response.status).toBe(201);
      expect(prisma.wage.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            overtimeRatePerHour: [{ type: 'cash', amount: 75 }],
            maximumOvertimeHoursPerWeek: 8,
          }),
        })
      );
      expect(response.body.maximumOvertimeHoursPerWeek).toBe(8);
    });

    it('returns 400 if overtime rates are provided without maximumOvertimeHoursPerWeek', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.wage, 'findFirst').mockResolvedValue(null);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([]);
      vi.spyOn(prisma.wage, 'create').mockResolvedValue(mockWage);
      const response = await request(app)
        .put('/setWage')
        .send({
          teamId: 1,
          userAddress: '0x1234567890123456789012345678901234567890',
          ratePerHour: [
            { type: 'cash', amount: 50 },
            { type: 'token', amount: 100 },
          ],
          overtimeRatePerHour: [{ type: 'cash', amount: 75 }],
          maximumHoursPerWeek: 40,
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe(
        'Invalid request body - maximumOvertimeHoursPerWeek: Maximum overtime hours per week is required when overtime rates are provided'
      );
    });

    it('returns the newly created wage when an active wage already exists', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.wage, 'findFirst').mockResolvedValue(mockWage);
      vi.spyOn(prisma.wage, 'create').mockResolvedValue({
        ...mockWage,
        id: 2,
        overtimeRatePerHour: [{ type: 'cash', amount: 80 }],
        maximumOvertimeHoursPerWeek: 12,
      } as Wage);

      const response = await request(app)
        .put('/setWage')
        .send({
          teamId: 1,
          userAddress: '0x1234567890123456789012345678901234567890',
          ratePerHour: [
            { type: 'cash', amount: 50 },
            { type: 'token', amount: 100 },
          ],
          overtimeRatePerHour: [{ type: 'cash', amount: 80 }],
          maximumOvertimeHoursPerWeek: 12,
          maximumHoursPerWeek: 40,
        });

      expect(response.status).toBe(201);
      expect(response.body.id).toBe(2);
      expect(response.body.maximumOvertimeHoursPerWeek).toBe(12);
    });

    it('returns 500 if all wages have a next wage', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.wage, 'findFirst').mockResolvedValue(null);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([mockWage]);
      vi.spyOn(prisma.wage, 'create').mockResolvedValue(mockWage);

      const response = await request(app)
        .put('/setWage')
        .send({
          teamId: 1,
          userAddress: '0x1234567890123456789012345678901234567890',
          ratePerHour: [
            { type: 'cash', amount: 50 },
            { type: 'token', amount: 100 },
          ],
          maximumHoursPerWeek: 40,
        });

      expect(response.status).toBe(500);
      expect(response.body.message).toContain('Internal server error has occured');
    });

    it('[AC-US-PAYROLL-001-14] chains a new wage to the previous wage if it exists', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.wage, 'findFirst').mockResolvedValue(mockWage);
      vi.spyOn(prisma.wage, 'create').mockResolvedValue(mockWage);

      const response = await request(app)
        .put('/setWage')
        .send({
          teamId: 1,
          userAddress: '0x1234567890123456789012345678901234567890',
          ratePerHour: [
            { type: 'cash', amount: 50 },
            { type: 'token', amount: 100 },
          ],
          maximumHoursPerWeek: 40,
        });

      expect(response.status).toBe(201);
      expect(prisma.wage.create).toHaveBeenCalled();
    });

    it('returns 500 on internal server error', async () => {
      vi.spyOn(prisma.team, 'findUnique').mockRejectedValue(new Error('Database error'));

      const response = await request(app)
        .put('/setWage')
        .send({
          teamId: 1,
          userAddress: '0x1234567890123456789012345678901234567890',
          ratePerHour: [
            { type: 'cash', amount: 50 },
            { type: 'token', amount: 100 },
          ],
          maximumHoursPerWeek: 40,
        });

      expect(response.status).toBe(500);
      expect(response.body.message).toContain('Internal server error');
    });

    it('returns 500 if there is a server error', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.wage, 'findFirst').mockRejectedValue('Server error');

      const response = await request(app).put('/setWage').send({
        teamId: 1,
        userAddress: '0x1234567890123456789012345678901234567890',
        ratePerHour: [],
        maximumHoursPerWeek: 40,
      });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('Invalid request body');
    });

    it('returns 400 if maximumHoursPerWeek alone exceeds 40', async () => {
      const response = await request(app)
        .put('/setWage')
        .send({
          teamId: 1,
          userAddress: '0x1234567890123456789012345678901234567890',
          ratePerHour: [{ type: 'cash', amount: 50 }],
          maximumHoursPerWeek: 41,
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain(
        'Maximum regular hours per week cannot exceed 40 hours'
      );
    });

    it('returns 400 if maximumOvertimeHoursPerWeek exceeds 20', async () => {
      const response = await request(app)
        .put('/setWage')
        .send({
          teamId: 1,
          userAddress: '0x1234567890123456789012345678901234567890',
          ratePerHour: [{ type: 'cash', amount: 50 }],
          overtimeRatePerHour: [{ type: 'cash', amount: 75 }],
          maximumHoursPerWeek: 40,
          maximumOvertimeHoursPerWeek: 21,
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain(
        'Maximum overtime hours per week cannot exceed 20 hours'
      );
    });

    it('[AC-US-PAYROLL-001-25] [AC-US-PAYROLL-002-08] blocks replacement while the current wage is disabled', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.wage, 'findFirst').mockResolvedValue({ ...mockWage, disabled: true } as Wage);

      const response = await request(app)
        .put('/setWage')
        .send({
          teamId: 1,
          userAddress: '0x1234567890123456789012345678901234567890',
          ratePerHour: [{ type: 'cash', amount: 50 }],
          maximumHoursPerWeek: 40,
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Cannot set wage: the current wage is disabled');
    });

    it('allows max limits of exactly 40 regular + 20 overtime', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.wage, 'findFirst').mockResolvedValue(null);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([]);
      vi.spyOn(prisma.wage, 'create').mockResolvedValue({
        ...mockWage,
        maximumHoursPerWeek: 40,
        maximumOvertimeHoursPerWeek: 20,
      } as Wage);

      const response = await request(app)
        .put('/setWage')
        .send({
          teamId: 1,
          userAddress: '0x1234567890123456789012345678901234567890',
          ratePerHour: [{ type: 'cash', amount: 50 }],
          overtimeRatePerHour: [{ type: 'cash', amount: 75 }],
          maximumHoursPerWeek: 40,
          maximumOvertimeHoursPerWeek: 20,
        });

      expect(response.status).toBe(201);
    });

    const validBody = {
      teamId: 1,
      userAddress: '0x1234567890123456789012345678901234567890',
      ratePerHour: [{ type: 'cash', amount: 60 }],
      maximumHoursPerWeek: 40,
    };

    it('[AC-US-PAYROLL-001-15] [AC-US-PAYROLL-001-22] creates an immediate off-chain wage version', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.wage, 'findFirst').mockResolvedValue(mockWage);
      const createSpy = vi
        .spyOn(prisma.wage, 'create')
        .mockResolvedValue({ ...mockWage, id: 2 } as Wage);
      const updateSpy = vi.spyOn(prisma.wage, 'update').mockResolvedValue(mockWage);

      const response = await request(app).put('/setWage').send(validBody);

      expect(response.status).toBe(201);
      expect(createSpy).toHaveBeenCalledWith({
        data: expect.not.objectContaining({ effectiveFrom: expect.anything() }),
      });
      expect(updateSpy).toHaveBeenCalledWith({
        where: { id: mockWage.id },
        data: { nextWageId: 2 },
      });
    });
  });

  describe('GET: /', () => {
    // Reset all mock functions before each test
    beforeEach(() => {
      vi.clearAllMocks();
      // Reset to default behavior

      mockAuthorizeUser.mockImplementation((req: Request, res: Response, next: NextFunction) => {
        req.address = '0x1234567890123456789012345678901234567890';
        next();
      });
    });

    it('returns a server error when the wage list cannot be read', async () => {
      vi.mocked(prisma.team.findFirst).mockResolvedValueOnce(mockTeam);
      vi.mocked(prisma.wage.findMany).mockRejectedValueOnce(new Error('unavailable'));
      expect((await request(app).get('/').query({ teamId: 1 })).status).toBe(500);
    });

    it('returns 400 if teamId is invalid', async () => {
      const response = await request(app).get('/').query({ teamId: 'abc' });
      expect(response.status).toBe(400);
      expect(response.body.message).toContain('Invalid query parameters');
    });

    it('returns 403 if user is not a team member', async () => {
      // Simulate the case where the user is not a member of the team
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(null); //  return false

      const response = await request(app).get('/').query({ teamId: 1 });

      expect(response.status).toBe(403);
      expect(response.body.message).toBe('Caller is not a member of the team');
    });

    it('[AC-US-PAYROLL-001-03] returns wages to a company member', async () => {
      // Simulate that the user is indeed a member of the team
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(mockTeam);

      // Simulate returning wages data
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([
        {
          ...mockWage,
          //@ts-expect-error: wage relationship
          previousWage: { id: 0 },
        },
      ]);

      const response = await request(app).get('/').query({ teamId: 1 });

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body[0]).toHaveProperty(
        'userAddress',
        '0x1234567890123456789012345678901234567890'
      );
    });

    it('returns 500 on internal server error', async () => {
      // Simulate a database error when checking team membership
      vi.spyOn(prisma.team, 'findFirst').mockRejectedValue(new Error('Database error'));

      const response = await request(app).get('/').query({ teamId: 1 });

      expect(response.status).toBe(500);
      expect(response.body.message).toContain('Internal server error');
    });

    it('[AC-US-PAYROLL-001-23] returns only current wage versions without schedule metadata', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([
        { ...mockWage, id: 2, nextWageId: null } as never,
      ]);

      const response = await request(app).get('/').query({ teamId: 1 });

      expect(response.status).toBe(200);
      expect(response.body[0]).toMatchObject({ id: 2 });
      expect(response.body[0]).not.toHaveProperty('scheduledWage');
      expect(response.body[0]).not.toHaveProperty('nextChangeEffectiveFrom');
      expect(prisma.wage.findMany).toHaveBeenCalledWith({
        where: { teamId: 1, nextWageId: null },
        orderBy: { id: 'asc' },
      });
    });

    it('[AC-US-PAYROLL-001-03] returns wages with null maximumOvertimeHoursPerWeek for legacy records', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([
        {
          ...mockWage,
          overtimeRatePerHour: [{ type: 'cash', amount: 75 }],
          maximumOvertimeHoursPerWeek: null,
          maximumHoursPerWeek: 40,
          //@ts-expect-error: wage relationship
          previousWage: null,
        },
      ]);

      const response = await request(app).get('/').query({ teamId: 1 });

      expect(response.status).toBe(200);
      expect(response.body[0].maximumOvertimeHoursPerWeek).toBeNull();
    });

    it('[AC-US-PAYROLL-001-03] returns wages with existing maximumOvertimeHoursPerWeek unchanged', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([
        {
          ...mockWage,
          overtimeRatePerHour: [{ type: 'cash', amount: 75 }],
          maximumOvertimeHoursPerWeek: 400,
          maximumHoursPerWeek: 40,
          //@ts-expect-error: wage relationship
          previousWage: null,
        },
      ]);

      const response = await request(app).get('/').query({ teamId: 1 });

      expect(response.status).toBe(200);
      expect(response.body[0].maximumOvertimeHoursPerWeek).toBe(400);
    });

    it('does not overwrite maximumOvertimeHoursPerWeek when it already has a value', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(mockTeam);
      vi.spyOn(prisma.wage, 'findMany').mockResolvedValue([
        {
          ...mockWage,
          overtimeRatePerHour: [{ type: 'cash', amount: 75 }],
          maximumOvertimeHoursPerWeek: 8,
          maximumHoursPerWeek: 40,
          //@ts-expect-error: wage relationship
          previousWage: null,
        },
      ]);

      const response = await request(app).get('/').query({ teamId: 1 });

      expect(response.status).toBe(200);
      expect(response.body[0].maximumOvertimeHoursPerWeek).toBe(8);
    });
  });

  describe('PUT: /:wageId', () => {
    beforeEach(() => {
      vi.clearAllMocks();
      mockAuthorizeUser.mockImplementation((req: Request, res: Response, next: NextFunction) => {
        req.address = '0x1234567890123456789012345678901234567890';
        next();
      });
      vi.spyOn(prisma.wage, 'findUnique').mockResolvedValue({ teamId: 1 } as never);
      vi.spyOn(prisma.team, 'findUnique').mockResolvedValue({ isArchived: false } as never);
    });

    it('returns 400 if wageId is not a valid integer', async () => {
      const response = await request(app).put('/abc').query({ action: 'disable' });
      expect(response.status).toBe(400);
    });

    it('returns 400 if action is invalid', async () => {
      const response = await request(app).put('/1').query({ action: 'invalid' });
      expect(response.status).toBe(400);
    });

    it('[AC-US-PAYROLL-002-10] rejects a status change when the wage does not exist', async () => {
      vi.spyOn(prisma.wage, 'findUnique').mockResolvedValue(null);
      vi.spyOn(prisma.wage, 'findFirst').mockResolvedValue(null);

      const response = await request(app).put('/1').query({ action: 'disable' });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Missing or invalid teamId at params.wageId');
    });

    it('[AC-US-PAYROLL-002-09] rejects a wage status change by a non-owner', async () => {
      vi.spyOn(prisma.wage, 'findUnique').mockResolvedValue({ teamId: 1 } as never);
      vi.mocked(prisma.wage.findFirst).mockReset();
      vi.mocked(prisma.wage.findFirst).mockResolvedValue({
        ...mockWage,
        team: { ownerAddress: '0x0000000000000000000000000000000000000000' },
      } as unknown as Wage);

      const response = await request(app).put('/1').query({ action: 'disable' });

      expect(response.status).toBe(403);
      expect(response.body.message).toBe('Caller is not the owner of the team');
    });

    it('[AC-US-PAYROLL-002-01] disables a wage', async () => {
      vi.mocked(prisma.wage.findFirst).mockReset();
      vi.mocked(prisma.wage.findFirst).mockResolvedValue({
        ...mockWage,
        team: { ownerAddress: mockTeam.ownerAddress },
      } as unknown as Wage);
      vi.spyOn(prisma.wage, 'update').mockResolvedValue({ ...mockWage, disabled: true } as Wage);

      const response = await request(app).put('/1').query({ action: 'disable' });

      expect(response.status).toBe(200);
      expect(response.body.disabled).toBe(true);
      expect(prisma.wage.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { disabled: true } })
      );
    });

    it('[AC-US-PAYROLL-002-02] enables a wage', async () => {
      vi.mocked(prisma.wage.findFirst).mockReset();
      vi.mocked(prisma.wage.findFirst).mockResolvedValue({
        ...mockWage,
        disabled: true,
        team: { ownerAddress: mockTeam.ownerAddress },
      } as unknown as Wage);
      vi.spyOn(prisma.wage, 'update').mockResolvedValue({ ...mockWage, disabled: false } as Wage);

      const response = await request(app).put('/1').query({ action: 'enable' });

      expect(response.status).toBe(200);
      expect(response.body.disabled).toBe(false);
      expect(prisma.wage.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { disabled: false } })
      );
    });

    it('[AC-US-PAYROLL-002-11] excludes historical versions from wage status changes', async () => {
      vi.mocked(prisma.wage.findUnique).mockResolvedValue({
        ...mockWage,
        teamId: 1,
        nextWageId: 2,
      } as never);
      vi.mocked(prisma.wage.findFirst).mockResolvedValue(null);
      const updateSpy = vi.spyOn(prisma.wage, 'update');
      const response = await request(app).put('/1').query({ action: 'disable' });
      expect(response.status).toBe(404);
      expect(response.body.message).toBe('Wage not found');
      expect(prisma.wage.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 1, nextWageId: null },
        })
      );
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('returns 500 on internal server error', async () => {
      vi.spyOn(prisma.wage, 'findFirst').mockRejectedValue(new Error('Database error'));

      const response = await request(app).put('/1').query({ action: 'disable' });

      expect(response.status).toBe(500);
      expect(response.body.message).toContain('Internal server error');
    });
  });
});
