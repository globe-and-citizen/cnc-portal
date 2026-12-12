import { Claim, Wage, WeeklyClaim } from '../../generated/prisma/client';
import dayjs from 'dayjs';
import express, { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import claimRoutes from '../../routes/claimRoute';
import { prisma } from '../../utils';

const DAILY_CLAIM_MEMO_MAX_LENGTH = 3_000;

vi.mock('../../utils', async () => {
  const actual = await vi.importActual('../../utils');
  return {
    ...actual,
    prisma: {
      team: {
        findFirst: vi.fn().mockResolvedValue({ id: 1 }),
        findUnique: vi.fn().mockResolvedValue({ isArchived: false }),
      },
      wage: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      weeklyClaim: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        upsert: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      claim: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
        count: vi.fn(),
      },
    },
  };
});
vi.mock('../../utils/viem.config');

// Keep the pure submit-window helpers real; only stub the DB-backed status lookup
// so addClaim's SUBMIT_RESTRICTION check resolves without a database.
vi.mock('../../utils/featureUtils', async () => {
  const actual = await vi.importActual('../../utils/featureUtils');
  return {
    ...actual,
    getEffectiveStatus: vi.fn().mockResolvedValue(null),
  };
});

// Mock the cash remuneration utility
vi.mock('../../utils/cashRemunerationUtil', () => ({
  isCashRemunerationOwner: vi.fn(),
}));

// Mock the wage resolution utility so addClaim's resolveCurrentWage call
// returns whatever we set up per-test via mockResolveWageForWeek.
const { mockResolveWageForWeek } = vi.hoisted(() => ({
  mockResolveWageForWeek: vi.fn(),
}));
vi.mock('../../utils/wageResolution', () => ({
  resolveCurrentWage: mockResolveWageForWeek,
}));

// Mock the storage service
const { mockGetPublicFileUrl, mockDeleteFile } = vi.hoisted(() => ({
  mockGetPublicFileUrl: vi.fn((key: string) => `https://storage.railway.app/test-bucket/${key}`),
  mockDeleteFile: vi.fn(),
}));

vi.mock('../../services/storageService', () => ({
  getPublicFileUrl: mockGetPublicFileUrl,
  deleteFile: mockDeleteFile,
  refreshPresignedUrl: vi.fn((key: string) => `https://storage.railway.app/test-bucket/${key}`),
  isStorageConfigured: vi.fn(() => true),
  uploadFile: vi.fn(),
  uploadProfileImage: vi.fn(),
  fileExists: vi.fn(),
  validateFile: vi.fn(),
  ALLOWED_IMAGE_MIMETYPES: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
  ALLOWED_DOCUMENT_MIMETYPES: [
    'application/pdf',
    'application/msword',
    'text/plain',
    'application/zip',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ],
  ALLOWED_MIMETYPES: [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf',
    'application/msword',
    'text/plain',
    'application/zip',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ],
  MAX_FILE_SIZE: 10 * 1024 * 1024,
  MAX_FILES_UPLOAD: 10,
  PRESIGNED_URL_EXPIRATION: 3600,
}));

const TEST_ADDRESS = '0x1234567890123456789012345678901234567890';

// Mock the authorization middleware with proper hoisting
vi.mock('../../middleware/authMiddleware', () => ({
  authorizeUser: vi.fn((req: Request & { address?: string }, res: Response, next: NextFunction) => {
    req.address = TEST_ADDRESS;
    next();
  }),
}));

// Import the mocked functions after mocking
import { isCashRemunerationOwner } from '../../utils/cashRemunerationUtil';
import { getEffectiveStatus } from '../../utils/featureUtils';

// Test constants

const OTHER_ADDRESS = '0x456';

// Mock factories for cleaner test data
const createMockWage = (overrides: Partial<Wage> = {}): Wage =>
  ({
    id: 1,
    teamId: 1,
    userAddress: TEST_ADDRESS,

    ratePerHour: JSON.stringify([{ type: 'cash', amount: 50 }]),
    maximumHoursPerWeek: 40,
    nextWageId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  }) as Wage;

const createMockWeeklyClaim = (overrides: Partial<WeeklyClaim> = {}): WeeklyClaim =>
  ({
    id: 1,
    teamId: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
    weekStart: new Date(),
    data: {},
    memberAddress: TEST_ADDRESS,
    signature: null,
    claims: [{ hoursWorked: 30, minutesWorked: 1800 }],
    wageId: 1,
    // addClaim always loads the week with its wage: once a week holds hours,
    // that wage is what prices and caps them.
    wage: createMockWage(),

    status: 'pending',
    ...overrides,
  }) as WeeklyClaim;

const createMockClaim = (overrides: Partial<Claim> = {}): Claim =>
  ({
    id: 123,
    hoursWorked: 0,
    minutesWorked: 300,

    memo: 'test memo',
    wageId: 1,
    status: 'pending',
    weeklyClaimId: 1,
    dayWorked: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    signature: null,
    tokenTx: null,
    ...overrides,
  }) as Claim;

const createMockClaimWithWage = (
  claimOverrides: Partial<Claim> = {},
  wageOverrides: Partial<Wage> = {}
) => [
  {
    id: 1,
    hoursWorked: 0,
    minutesWorked: 300,
    status: 'pending',
    createdAt: new Date(),
    updatedAt: new Date(),
    signature: null,
    wageId: 1,
    dayWorked: new Date(),
    memo: 'Test memo',
    tokenTx: null,
    weeklyClaimId: 1,
    wage: {
      teamId: 1,
      userAddress: TEST_ADDRESS,

      user: { address: TEST_ADDRESS, name: 'User1' },
      ...wageOverrides,
    },
    ...claimOverrides,
  } as Claim,
];

// Test utilities
const mockIsCashRemunerationOwner = vi.mocked(isCashRemunerationOwner);

const createTestApp = (address = TEST_ADDRESS) => {
  const testApp = express();
  testApp.use(express.json());
  testApp.use((req: Request & { address?: string }, res, next) => {
    req.address = address;
    next();
  });
  testApp.use('/', claimRoutes);
  return testApp;
};

const app = createTestApp();
app.use(express.json());
app.use('/', claimRoutes);

// Common test scenarios for parameterized tests
const invalidBodyScenarios = [
  { body: { teamId: 1, descpription: '' }, description: 'memo is missing' },
  { body: { teamId: 1, minutesWorked: 300, memo: ' ' }, description: 'memo is only spaces' },
  { body: {}, description: 'required fields are missing' },
  { body: { teamId: 1, minutesWorked: -5, memo: '' }, description: 'minutesWorked is invalid' },
];

describe('Claim Controller', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.team.findUnique).mockResolvedValue({ isArchived: false } as never);
    vi.mocked(prisma.claim.findUnique).mockResolvedValue({ wage: { teamId: 1 } } as never);
  });

  describe('POST: /', () => {
    // Parameterized tests for invalid body scenarios
    invalidBodyScenarios.forEach(({ body, description }) => {
      it(`returns 400 if ${description}`, async () => {
        const response = await request(app).post('/').send(body);
        expect(response.status).toBe(400);
        expect(response.body.message).toContain('Invalid request body');
      });
    });

    it.each([1, DAILY_CLAIM_MEMO_MAX_LENGTH])(
      'creates a claim with a trimmed %i-character memo',
      async (length) => {
        const memo = ` ${'m'.repeat(length)} `;
        const mockWage = createMockWage();
        mockResolveWageForWeek.mockResolvedValue(mockWage);
        vi.spyOn(prisma.weeklyClaim, 'findFirst').mockResolvedValue(
          createMockWeeklyClaim({ claims: [] })
        );
        const createSpy = vi.spyOn(prisma.claim, 'create').mockResolvedValue(createMockClaim());

        const response = await request(app).post('/').send({ teamId: 1, minutesWorked: 300, memo });

        expect(response.status).toBe(201);
        expect(createSpy).toHaveBeenCalledWith(
          expect.objectContaining({ data: expect.objectContaining({ memo: memo.trim() }) })
        );
      }
    );

    it('rejects a memo over the character limit', async () => {
      const response = await request(app)
        .post('/')
        .send({
          teamId: 1,
          minutesWorked: 300,
          memo: 'm'.repeat(DAILY_CLAIM_MEMO_MAX_LENGTH + 1),
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain(
        `Memo must not exceed ${DAILY_CLAIM_MEMO_MAX_LENGTH} characters`
      );
    });

    it('[AC-US-PAYROLL-005-18] returns 400 if the member has no applicable wage', async () => {
      mockResolveWageForWeek.mockResolvedValue(null);
      const response = await request(app)
        .post('/')
        .send({ teamId: 1, minutesWorked: 300, memo: 'memo' });
      expect(response.status).toBe(400);
      expect(response.body.message).toBe('No wage found for the user');
    });

    describe('[AC-US-PAYROLL-015-03] weekly goals required by the team', () => {
      const CLAIM_BODY = { teamId: 1, minutesWorked: 60, memo: 'memo' };

      const submitClaimForWeek = async ({
        requireWeeklyGoals,
        weeklyClaim,
      }: {
        requireWeeklyGoals: boolean;
        weeklyClaim: WeeklyClaim | null;
      }) => {
        vi.mocked(prisma.team.findUnique).mockResolvedValue({
          isArchived: false,
          requireWeeklyGoals,
        } as never);
        mockResolveWageForWeek.mockResolvedValue(createMockWage());
        vi.spyOn(prisma.weeklyClaim, 'findFirst').mockResolvedValue(weeklyClaim);
        const createSpy = vi.spyOn(prisma.claim, 'create').mockResolvedValue(createMockClaim());
        const response = await request(app).post('/').send(CLAIM_BODY);
        return { response, createSpy };
      };

      it.each([
        ['no week yet', null],
        ['a week without goals', createMockWeeklyClaim({ claims: [], weeklyGoals: null })],
        ['a week with blank goals', createMockWeeklyClaim({ claims: [], weeklyGoals: '  ' })],
      ])('rejects a claim for %s', async (_case, weeklyClaim) => {
        const { response, createSpy } = await submitClaimForWeek({
          requireWeeklyGoals: true,
          weeklyClaim,
        });

        expect(response.status).toBe(400);
        expect(response.body.message).toBe(
          'Submit your weekly goals for this week before submitting a claim.'
        );
        expect(createSpy).not.toHaveBeenCalled();
      });

      it('reports a signed week as locked before asking for its goals', async () => {
        const { response, createSpy } = await submitClaimForWeek({
          requireWeeklyGoals: true,
          weeklyClaim: createMockWeeklyClaim({ claims: [], weeklyGoals: null, status: 'signed' }),
        });

        expect(response.status).toBe(409);
        expect(response.body.message).toBe('Week already signed. Submission not allowed.');
        expect(createSpy).not.toHaveBeenCalled();
      });

      it('accepts a claim once the week has goals', async () => {
        const { response } = await submitClaimForWeek({
          requireWeeklyGoals: true,
          weeklyClaim: createMockWeeklyClaim({ claims: [], weeklyGoals: 'Ship the guard' }),
        });

        expect(response.status).toBe(201);
      });

      it('accepts a claim without goals when the team does not require them', async () => {
        const { response } = await submitClaimForWeek({
          requireWeeklyGoals: false,
          weeklyClaim: createMockWeeklyClaim({ claims: [], weeklyGoals: null }),
        });

        expect(response.status).toBe(201);
      });
    });

    it('[AC-US-PAYROLL-001-16] prices a week that already holds hours with their own wage', async () => {
      // The owner raised the cap mid-week. Hours are already priced against the
      // old wage, so the week keeps it: repricing would mean a second
      // WeeklyClaim for the same week, hour counters restarting from zero.
      const testDate = dayjs.utc().startOf('day').toDate();
      const submittedWeek = createMockWeeklyClaim({
        wageId: 1,
        wage: createMockWage({ id: 1, maximumHoursPerDay: 6 }),
      } as Partial<WeeklyClaim>);
      (submittedWeek as any).claims = [
        { id: 1, dayWorked: testDate, hoursWorked: 5, minutesWorked: 300 },
      ];

      vi.spyOn(prisma.weeklyClaim, 'findFirst').mockResolvedValue(submittedWeek);
      mockResolveWageForWeek.mockResolvedValue(createMockWage({ id: 2, maximumHoursPerDay: 12 }));

      const response = await request(app).post('/').send({
        teamId: 1,
        minutesWorked: 120, // 5h + 2h is under the new 12h cap, over the old 6h one
        memo: 'memo',
        dayWorked: testDate.toISOString(),
      });

      expect(response.status).toBe(409);
      expect(response.body.message).toContain('Daily allowance: 6h');
      expect(mockResolveWageForWeek).not.toHaveBeenCalled();
    });

    it('[AC-US-PAYROLL-005-11] keeps the first submitted wage weekly cap after a mid-week wage change', async () => {
      const workedDay = dayjs.utc().subtract(1, 'day').startOf('day').toDate();
      const submittedWeek = createMockWeeklyClaim({
        wageId: 1,
        wage: createMockWage({ id: 1, maximumHoursPerWeek: 40 }),
      } as Partial<WeeklyClaim>);
      (submittedWeek as any).claims = [
        { id: 1, dayWorked: workedDay, hoursWorked: 39, minutesWorked: 2340 },
      ];

      vi.spyOn(prisma.weeklyClaim, 'findFirst').mockResolvedValue(submittedWeek);
      mockResolveWageForWeek.mockResolvedValue(createMockWage({ id: 2, maximumHoursPerWeek: 60 }));

      const response = await request(app)
        .post('/')
        .send({
          teamId: 1,
          minutesWorked: 120,
          memo: 'memo',
          dayWorked: dayjs.utc().startOf('day').toISOString(),
        });

      expect(response.status).toBe(409);
      expect(response.body.message).toContain('weekly hours limit would be exceeded');
      expect(mockResolveWageForWeek).not.toHaveBeenCalled();
    });

    it('[AC-US-PAYROLL-001-17] moves a goals-only week onto the wage in force when hours arrive', async () => {
      // Goals commit nothing: the member had not submitted their hours when the
      // wage changed, so the first hours are priced at the new wage and the
      // week's row follows them instead of pointing at the superseded one.
      const testDate = dayjs.utc().startOf('day').toDate();
      const goalsOnlyWeek = createMockWeeklyClaim({
        id: 7,
        wageId: 1,
        wage: createMockWage({ id: 1, maximumHoursPerDay: 6 }),
        weeklyGoals: 'ship the thing',
      } as Partial<WeeklyClaim>);
      (goalsOnlyWeek as any).claims = [];

      vi.spyOn(prisma.weeklyClaim, 'findFirst').mockResolvedValue(goalsOnlyWeek);
      const updateSpy = vi
        .spyOn(prisma.weeklyClaim, 'update')
        .mockResolvedValue(createMockWeeklyClaim({ id: 7, wageId: 2 }));
      vi.spyOn(prisma.claim, 'create').mockResolvedValue(createMockClaim());
      mockResolveWageForWeek.mockResolvedValue(createMockWage({ id: 2, maximumHoursPerDay: 12 }));

      const response = await request(app).post('/').send({
        teamId: 1,
        minutesWorked: 600, // 10h: over the old 6h cap, within the new 12h one
        memo: 'memo',
        dayWorked: testDate.toISOString(),
      });

      expect(response.status).toBe(201);
      expect(prisma.weeklyClaim.create).not.toHaveBeenCalled();
      expect(updateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 7 }, data: { wageId: 2 } })
      );
    });

    it('[AC-US-PAYROLL-005-23] rejects an over-cap claim without creating stored claim data', async () => {
      const testDate = dayjs.utc().startOf('day').toDate();
      const modifiedWeeklyClaims = createMockWeeklyClaim({
        wage: createMockWage({ maximumHoursPerDay: 6 }),
      } as Partial<WeeklyClaim>);
      (modifiedWeeklyClaims as any).claims = [
        { id: 1, dayWorked: testDate, hoursWorked: 5, minutesWorked: 300 },
      ];

      vi.spyOn(prisma.weeklyClaim, 'findFirst').mockResolvedValue(modifiedWeeklyClaims);

      const response = await request(app).post('/').send({
        teamId: 1,
        minutesWorked: 120, // 300 + 120 = 420 minutes > 360 minutes (6h daily cap)
        memo: 'memo',
        dayWorked: testDate.toISOString(),
      });

      expect(response.status).toBe(409);
      expect(response.body.message).toContain('daily hours limit would be exceeded');
      expect(response.body.message).toContain('Daily allowance: 6h');
      expect(response.body.message).toContain('Remaining to submit: 1h');
      expect(prisma.claim.create).not.toHaveBeenCalled();
      expect(prisma.weeklyClaim.create).not.toHaveBeenCalled();
    });

    it('[AC-US-PAYROLL-005-12] falls back to the 8h default when the wage has no daily cap', async () => {
      const testDate = dayjs.utc().startOf('day').toDate();
      const modifiedWeeklyClaims = createMockWeeklyClaim();
      (modifiedWeeklyClaims as any).claims = [
        { id: 1, dayWorked: testDate, hoursWorked: 7, minutesWorked: 420 },
      ];

      vi.spyOn(prisma.weeklyClaim, 'findFirst').mockResolvedValue(modifiedWeeklyClaims);

      const response = await request(app).post('/').send({
        teamId: 1,
        minutesWorked: 120, // 420 + 120 = 540 minutes > 480 minutes (8h default)
        memo: 'memo',
        dayWorked: testDate.toISOString(),
      });

      expect(response.status).toBe(409);
      expect(response.body.message).toContain('Daily allowance: 8h');
    });

    it('allows a claim that stays within the daily cap', async () => {
      const testDate = dayjs.utc().startOf('day').toDate();
      const modifiedWeeklyClaims = createMockWeeklyClaim({
        wage: createMockWage({ maximumHoursPerDay: 8 }),
      } as Partial<WeeklyClaim>);
      (modifiedWeeklyClaims as any).claims = [
        { id: 1, dayWorked: testDate, hoursWorked: 4, minutesWorked: 240 },
      ];

      vi.spyOn(prisma.weeklyClaim, 'findFirst').mockResolvedValue(modifiedWeeklyClaims);
      vi.spyOn(prisma.claim, 'create').mockResolvedValue(createMockClaim());

      const response = await request(app).post('/').send({
        teamId: 1,
        minutesWorked: 240, // 240 + 240 = 480 minutes = exactly the 8h cap
        memo: 'memo',
        dayWorked: testDate.toISOString(),
      });

      expect(response.status).toBe(201);
    });

    it('[AC-US-PAYROLL-005-14] returns 400 when SUBMIT_RESTRICTION is active and dayWorked is outside the allowed window', async () => {
      vi.mocked(getEffectiveStatus).mockResolvedValueOnce('enabled');
      mockResolveWageForWeek.mockResolvedValue(createMockWage());

      const outOfWindow = dayjs.utc().subtract(10, 'day').startOf('day').toISOString();
      const response = await request(app)
        .post('/')
        .send({ teamId: 1, minutesWorked: 300, memo: 'memo', dayWorked: outOfWindow });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('current week');
    });

    it('allows submission outside the window when SUBMIT_RESTRICTION is disabled', async () => {
      vi.mocked(getEffectiveStatus).mockResolvedValueOnce('disabled');
      mockResolveWageForWeek.mockResolvedValue(createMockWage());
      vi.spyOn(prisma.weeklyClaim, 'findFirst').mockResolvedValue(null);
      vi.spyOn(prisma.weeklyClaim, 'upsert').mockResolvedValue(createMockWeeklyClaim());
      vi.spyOn(prisma.claim, 'create').mockResolvedValue(createMockClaim());

      const outOfWindow = dayjs.utc().subtract(10, 'day').startOf('day').toISOString();
      const response = await request(app)
        .post('/')
        .send({ teamId: 1, minutesWorked: 300, memo: 'memo', dayWorked: outOfWindow });

      expect(response.status).toBe(201);
    });

    it('[AC-US-PAYROLL-005-02] returns 201 when creating a new weekly claim', async () => {
      const mockWage = createMockWage();
      const mockWeeklyClaims = createMockWeeklyClaim();
      const mockClaim = createMockClaim();

      mockResolveWageForWeek.mockResolvedValue(mockWage);
      vi.spyOn(prisma.weeklyClaim, 'findFirst').mockResolvedValue(null);
      vi.spyOn(prisma.weeklyClaim, 'upsert').mockResolvedValue(mockWeeklyClaims);
      vi.spyOn(prisma.claim, 'create').mockResolvedValue(mockClaim);

      const response = await request(app)
        .post('/')
        .send({ teamId: 1, minutesWorked: 300, memo: 'test memo' });

      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        id: mockClaim.id,
        hoursWorked: mockClaim.hoursWorked,
        minutesWorked: mockClaim.minutesWorked,
        memo: mockClaim.memo,
        wageId: mockClaim.wageId,
        weeklyClaimId: mockClaim.weeklyClaimId,
      });
      expect(prisma.weeklyClaim.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            teamId_memberAddress_weekStart: expect.objectContaining({
              teamId: 1,
              memberAddress: TEST_ADDRESS,
            }),
          },
          create: expect.objectContaining({ wageId: mockWage.id, status: 'pending' }),
          update: {},
        })
      );
    });

    it('creates new claims with legacy hoursWorked set to 0', async () => {
      const mockWage = createMockWage();
      const mockWeeklyClaims = createMockWeeklyClaim();
      const mockClaim = createMockClaim();

      mockResolveWageForWeek.mockResolvedValue(mockWage);
      vi.spyOn(prisma.weeklyClaim, 'findFirst').mockResolvedValue(mockWeeklyClaims);
      const createSpy = vi.spyOn(prisma.claim, 'create').mockResolvedValue(mockClaim);

      const response = await request(app)
        .post('/')
        .send({ teamId: 1, minutesWorked: 300, memo: 'test memo' });

      expect(response.status).toBe(201);
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            hoursWorked: 0,
            minutesWorked: 300,
          }),
        })
      );
    });

    it('[AC-US-PAYROLL-005-19] returns 409 if the claim is already signed', async () => {
      const mockWage = createMockWage();
      const mockWeeklyClaims = createMockWeeklyClaim({ status: 'signed', signature: '0xabc' });
      mockResolveWageForWeek.mockResolvedValue(mockWage);
      vi.spyOn(prisma.weeklyClaim, 'findFirst').mockResolvedValue(mockWeeklyClaims);
      const response = await request(app)
        .post('/')
        .send({ teamId: 1, minutesWorked: 300, memo: 'test memo' });
      expect(response.status).toBe(409);
      expect(response.body.message).toBe('Week already signed. Submission not allowed.');
    });

    it('[AC-US-PAYROLL-005-21] returns 409 if the claim is already disabled', async () => {
      const mockWage = createMockWage();
      const mockWeeklyClaims = createMockWeeklyClaim({ status: 'disabled' });
      mockResolveWageForWeek.mockResolvedValue(mockWage);
      vi.spyOn(prisma.weeklyClaim, 'findFirst').mockResolvedValue(mockWeeklyClaims);
      const response = await request(app)
        .post('/')
        .send({ teamId: 1, minutesWorked: 300, memo: 'test memo' });
      expect(response.status).toBe(409);
      expect(response.body.message).toBe('Week is disabled. Submission not allowed.');
    });

    it('[AC-US-PAYROLL-005-20] returns 409 if the claim is already withdrawn', async () => {
      const mockWage = createMockWage();
      const mockWeeklyClaims = createMockWeeklyClaim({ status: 'withdrawn' });
      mockResolveWageForWeek.mockResolvedValue(mockWage);
      vi.spyOn(prisma.weeklyClaim, 'findFirst').mockResolvedValue(mockWeeklyClaims);
      const response = await request(app)
        .post('/')
        .send({ teamId: 1, minutesWorked: 300, memo: 'test memo' });
      expect(response.status).toBe(409);
      expect(response.body.message).toBe('Week already withdrawn. Submission not allowed.');
    });

    it('[AC-US-PAYROLL-005-02] returns 201 when adding claim to existing weekly claim', async () => {
      const mockWage = createMockWage();
      const mockWeeklyClaims = createMockWeeklyClaim();
      const mockClaim = createMockClaim();

      mockResolveWageForWeek.mockResolvedValue(mockWage);
      vi.spyOn(prisma.weeklyClaim, 'findFirst').mockResolvedValue(mockWeeklyClaims);
      vi.spyOn(prisma.claim, 'create').mockResolvedValue(mockClaim);

      const response = await request(app)
        .post('/')
        .send({ teamId: 1, minutesWorked: 300, memo: 'test memo' });

      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        hoursWorked: mockClaim.hoursWorked,
        minutesWorked: mockClaim.minutesWorked,
        memo: mockClaim.memo,
        wageId: mockClaim.wageId,
        weeklyClaimId: mockClaim.weeklyClaimId,
      });
    });

    it('reports a wage-resolution failure while adding a claim', async () => {
      // An untouched week, so the wage is resolved — and that is what fails.
      vi.spyOn(prisma.weeklyClaim, 'findFirst').mockResolvedValue(null);
      mockResolveWageForWeek.mockRejectedValue(new Error('DB error'));

      const response = await request(app)
        .post('/')
        .send({ teamId: 1, minutesWorked: 300, memo: 'memo' });

      expect(response.status).toBe(500);
      expect(response.body.message).toBe('Internal server error has occured');
    });

    it('[AC-US-PAYROLL-005-17] rejects caller-supplied member identity before claim lookup or creation', async () => {
      const lookupSpy = vi.spyOn(prisma.weeklyClaim, 'findFirst');
      const createSpy = vi.spyOn(prisma.claim, 'create');
      const response = await request(app).post('/').send({
        teamId: 1,
        minutesWorked: 60,
        memo: 'Other member',
        memberAddress: '0x1111111111111111111111111111111111111111',
      });
      expect(response.status).toBe(400);
      expect(lookupSpy).not.toHaveBeenCalled();
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('[AC-US-PAYROLL-005-03] persists the submitted work day at UTC midnight', async () => {
      vi.mocked(getEffectiveStatus).mockResolvedValueOnce('disabled');
      vi.mocked(prisma.weeklyClaim.findFirst).mockResolvedValue(null);
      mockResolveWageForWeek.mockResolvedValue(createMockWage());
      vi.mocked(prisma.weeklyClaim.upsert).mockResolvedValue(createMockWeeklyClaim({ claims: [] }));
      const createSpy = vi.spyOn(prisma.claim, 'create').mockResolvedValue(createMockClaim());
      const response = await request(app).post('/').send({
        teamId: 1,
        minutesWorked: 60,
        memo: 'UTC day',
        dayWorked: '2026-09-22T23:59:00.000Z',
      });
      expect(response.status).toBe(201);
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ dayWorked: new Date('2026-09-22T00:00:00.000Z') }),
        })
      );
    });

    it('[AC-US-PAYROLL-005-16] accepts the four-day boundary and rejects five days without saving', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-09-26T12:00:00.000Z'));
      try {
        vi.mocked(getEffectiveStatus).mockResolvedValue('enabled');
        vi.mocked(prisma.weeklyClaim.findFirst).mockResolvedValue(
          createMockWeeklyClaim({ claims: [] })
        );
        mockResolveWageForWeek.mockResolvedValue(createMockWage());
        const createSpy = vi.spyOn(prisma.claim, 'create').mockResolvedValue(createMockClaim());
        const accepted = await request(app).post('/').send({
          teamId: 1,
          minutesWorked: 60,
          memo: 'Four days',
          dayWorked: '2026-09-22T00:00:00.000Z',
        });
        expect(accepted.status).toBe(201);
        createSpy.mockClear();
        const rejected = await request(app).post('/').send({
          teamId: 1,
          minutesWorked: 60,
          memo: 'Five days',
          dayWorked: '2026-09-21T00:00:00.000Z',
        });
        expect(rejected.status).toBe(400);
        expect(rejected.body.message).toContain('current week');
        expect(createSpy).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
        vi.mocked(getEffectiveStatus).mockResolvedValue(null);
      }
    });

    /**
     * Covers:
     * - [AC-US-PAYROLL-002-05]
     * - [AC-US-PAYROLL-005-22]
     */
    it('rejects new claims against a paused wage without creating claim data', async () => {
      vi.mocked(prisma.weeklyClaim.findFirst).mockResolvedValue(null);
      mockResolveWageForWeek.mockResolvedValue(createMockWage({ disabled: true }));
      const createSpy = vi.spyOn(prisma.claim, 'create');
      const weeklySpy = vi.spyOn(prisma.weeklyClaim, 'upsert');
      const response = await request(app)
        .post('/')
        .send({ teamId: 1, minutesWorked: 60, memo: 'Paused' });
      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Cannot add claim: the wage is disabled');
      expect(createSpy).not.toHaveBeenCalled();
      expect(weeklySpy).not.toHaveBeenCalled();
    });

    // File attachment tests for addClaim
    describe('File Attachments', () => {
      it('creates claim with file attachments', async () => {
        const mockWage = createMockWage();
        const mockWeeklyClaim = createMockWeeklyClaim();
        const mockClaim = createMockClaim({
          fileAttachments: [
            {
              fileType: 'application/pdf',
              fileSize: 1024,
              fileKey: 'claims/1/test-key',
              fileUrl: 'https://storage.railway.app/claims/1/test-key?signed',
            },
          ],
        });

        mockResolveWageForWeek.mockResolvedValue(mockWage);
        vi.spyOn(prisma.weeklyClaim, 'findFirst').mockResolvedValue(mockWeeklyClaim);
        const createSpy = vi.spyOn(prisma.claim, 'create').mockResolvedValue(mockClaim);

        const response = await request(app)
          .post('/')
          .send({
            teamId: '1',
            minutesWorked: '300',
            memo: 'test memo',
            attachments: [
              {
                fileKey: 'claims/1/test-key',
                fileUrl: 'https://storage.railway.app/claims/1/test-key?signed',
                fileType: 'application/pdf',
                fileSize: 1024,
              },
            ],
          });

        expect(response.status).toBe(201);
        expect(createSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              fileAttachments: expect.arrayContaining([
                expect.objectContaining({
                  fileKey: 'claims/1/test-key',
                }),
              ]),
            }),
          })
        );
      });
    });
  });

  describe('GET: /', () => {
    beforeEach(() => {
      vi.clearAllMocks();
      // requireTeamMember passes when prisma.team.findFirst returns a team
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue({ id: 1 } as any);
    });

    it('returns 400 if teamId is invalid', async () => {
      const response = await request(app).get('/').query({ teamId: 'abc' });
      expect(response.status).toBe(400);
      expect(response.body.message).toContain('Invalid query parameters');
    });

    it('returns 403 if caller is not a member of the team', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockResolvedValue(null);
      const response = await request(app).get('/').query({ teamId: 1 });
      expect(response.status).toBe(403);
      expect(response.body.message).toBe('Caller is not a member of the team');
    });

    const successScenarios = [
      {
        description: 'list claims filtered by memberAddress',
        query: { teamId: 1, memberAddress: TEST_ADDRESS },
      },
      {
        description: 'list claims for a team',
        query: { teamId: 1 },
      },
      {
        description: 'list claims based on status filter',
        query: { teamId: 1, status: 'pending' },
      },
    ];

    successScenarios.forEach(({ description, query }) => {
      it(`${description}`, async () => {
        const mockClaimWithWage = createMockClaimWithWage();

        vi.spyOn(prisma.claim, 'findMany').mockResolvedValue(mockClaimWithWage as any);

        const response = await request(app).get('/').query(query);

        expect(response.status).toBe(200);
        expect(response.body).toBeInstanceOf(Array);
        expect(response.body[0]).toHaveProperty('id');
      });
    });

    it.each([new Error('unavailable'), null])(
      'reports a failed claim list lookup',
      async (failure) => {
        vi.mocked(prisma.claim.findMany).mockRejectedValueOnce(failure);
        const response = await request(app).get('/').query({ teamId: 1 });
        expect(response.status).toBe(500);
        expect(response.body.message).toBe('Internal server error has occured');
      }
    );

    it('reports a company-membership lookup failure while listing claims', async () => {
      vi.spyOn(prisma.team, 'findFirst').mockRejectedValue(new Error('Test error'));
      const response = await request(app).get('/').query({ teamId: 1 });
      expect(response.status).toBe(500);
      expect(response.body.message).toBe('Internal server error has occured');
    });
  });

  describe('PUT: /:claimId', () => {
    beforeEach(() => {
      vi.clearAllMocks();
      mockIsCashRemunerationOwner.mockResolvedValue(false);
    });

    // Helper function to setup mock claim with authorization
    const setupMockClaim = (userAddress = TEST_ADDRESS, teamOwnerAddress = TEST_ADDRESS) => {
      return vi.spyOn(prisma.claim, 'findFirst').mockResolvedValue({
        id: 1,
        wage: {
          userAddress,
          team: { ownerAddress: teamOwnerAddress },
        },
        weeklyClaim: {
          status: 'pending',
        },
      } as any);
    };

    describe('[AC-US-PAYROLL-015-04] weekly goals required by the team', () => {
      const editClaimOfWeek = async (weeklyGoals: string | null) => {
        vi.mocked(prisma.team.findUnique).mockResolvedValue({ requireWeeklyGoals: true } as never);
        vi.spyOn(prisma.claim, 'findFirst').mockResolvedValue({
          id: 1,
          wage: { userAddress: TEST_ADDRESS, teamId: 1 },
          weeklyClaim: { status: 'pending', weeklyGoals, claims: [] },
        } as never);
        const updateSpy = vi.spyOn(prisma.claim, 'update').mockResolvedValue({ id: 1 } as never);
        const response = await request(app).put('/1').send({ memo: 'Edited memo' });
        return { response, updateSpy };
      };

      it.each([null, '   '])(
        'rejects editing a claim of a week whose goals are %j',
        async (weeklyGoals) => {
          const { response, updateSpy } = await editClaimOfWeek(weeklyGoals);

          expect(response.status).toBe(400);
          expect(response.body.message).toBe(
            'Submit your weekly goals for this week before editing a claim.'
          );
          expect(updateSpy).not.toHaveBeenCalled();
        }
      );

      it('accepts the edit once the week has goals', async () => {
        const { response } = await editClaimOfWeek('Ship the guard');

        expect(response.status).toBe(200);
      });
    });

    it.each([1, DAILY_CLAIM_MEMO_MAX_LENGTH])(
      '[AC-US-PAYROLL-006-05] accepts a trimmed %i-character edit memo',
      async (length) => {
        const memo = ` ${'m'.repeat(length)} `;
        setupMockClaim();
        const updateSpy = vi.spyOn(prisma.claim, 'update').mockResolvedValue({ id: 1 } as any);

        const response = await request(app).put('/1').send({ memo });

        expect(response.status).toBe(200);
        expect(updateSpy).toHaveBeenCalledWith(
          expect.objectContaining({ data: expect.objectContaining({ memo: memo.trim() }) })
        );
      }
    );

    it.each([
      ['empty', 'Memo cannot be empty', ''],
      ['whitespace-only', 'Memo cannot be empty', '   '],
      [
        'overlong',
        `Memo must not exceed ${DAILY_CLAIM_MEMO_MAX_LENGTH} characters`,
        'm'.repeat(DAILY_CLAIM_MEMO_MAX_LENGTH + 1),
      ],
    ])('rejects a %s memo on update', async (_description, message, memo) => {
      const response = await request(app).put('/1').send({ memo });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain(message);
    });

    // Helper function for authorization tests
    const testAuthorization = async (
      action: string,

      authType: 'cashOwnerOrTeamOwner' | 'claimOwner',
      shouldSucceed = true
    ) => {
      if (authType === 'cashOwnerOrTeamOwner') {
        mockIsCashRemunerationOwner.mockResolvedValue(shouldSucceed);

        setupMockClaim('pending', shouldSucceed ? TEST_ADDRESS : OTHER_ADDRESS);
      } else {
        setupMockClaim('signed', shouldSucceed ? TEST_ADDRESS : OTHER_ADDRESS);
      }
    };

    it('returns 404 if claim is not found', async () => {
      vi.spyOn(prisma.claim, 'findFirst').mockResolvedValue(null);
      const response = await request(app)
        .put('/1')
        .query({})
        .send({ minutesWorked: 300, memo: 'Updated memo' });
      expect(response.status).toBe(404);
      expect(response.body.message).toBe('Claim not found');
    });

    // Parameterized tests for authorization failures
    [
      {
        action: 'sign',
        authType: 'cashOwnerOrTeamOwner' as const,
        description: 'is not cash Remuneration owner or team owner',
      },
      {
        action: 'withdraw',
        authType: 'claimOwner' as const,
        description: 'is not the owner of the claim for withdraw action',
      },
    ].forEach(({ action, authType, description }) => {
      it(`returns 403 if caller ${description}`, async () => {
        await testAuthorization(action, authType, false);

        const requestBuilder = request(app).put('/1').query({ action });
        if (action === 'sign') requestBuilder.send({ signature: '0xabc' });

        const response = await requestBuilder;

        expect(response.status).toBe(403);
        expect(response.body.message).toBe('Caller is not the owner of the claim');
      });
    });

    it('[AC-US-PAYROLL-006-07] returns 409 if updating claim exceeds maximum weekly hours', async () => {
      const mockClaim = {
        id: 1,
        wage: { userAddress: TEST_ADDRESS, maximumHoursPerWeek: 40 },
        weeklyClaim: {
          status: 'pending',
          claims: [
            { id: 2, hoursWorked: 30, minutesWorked: 1800 },
            { id: 3, hoursWorked: 8, minutesWorked: 480 },
          ],
        },
        fileAttachments: null,
      };
      vi.spyOn(prisma.claim, 'findFirst').mockResolvedValue(mockClaim as any);

      const response = await request(app).put('/1').send({
        minutesWorked: 300,
        memo: 'Updated memo',
      });
      expect(response.status).toBe(409);
      expect(response.body.message).toContain(
        'Unable to update this claim: your weekly hours limit would be exceeded.'
      );
      expect(response.body.message).toContain('Weekly allowance: 40h regular + 0h overtime = 40h.');
      expect(response.body.message).toContain('Already submitted: 38h.');
      expect(response.body.message).toContain('Remaining to submit: 2h.');
      expect(response.body.message).toContain(
        'Unable to update this claim: your weekly hours limit would be exceeded. Weekly allowance: 40h regular + 0h overtime = 40h. Already submitted: 38h. Remaining to submit: 2h.'
      );
    });

    it('[AC-US-PAYROLL-006-08] returns 409 if updating claim exceeds the daily cap', async () => {
      const testDate = dayjs.utc().startOf('day').toDate();
      const mockClaim = {
        id: 1,
        dayWorked: testDate,
        wage: { userAddress: TEST_ADDRESS, maximumHoursPerWeek: 40, maximumHoursPerDay: 8 },
        weeklyClaim: {
          status: 'pending',
          claims: [
            { id: 1, dayWorked: testDate, hoursWorked: 2, minutesWorked: 120 },
            { id: 2, dayWorked: testDate, hoursWorked: 6, minutesWorked: 360 },
          ],
        },
        fileAttachments: null,
      };
      vi.spyOn(prisma.claim, 'findFirst').mockResolvedValue(mockClaim as any);

      const response = await request(app).put('/1').send({
        minutesWorked: 180, // 360 (other claim same day) + 180 > 480 minutes (8h)
        memo: 'Updated memo',
      });

      expect(response.status).toBe(409);
      expect(response.body.message).toContain('daily hours limit would be exceeded');
      expect(response.body.message).toContain('Already submitted for that day: 6h');
    });

    it('[AC-US-PAYROLL-006-02] persists an edit with valid claim values', async () => {
      const mockClaim = {
        id: 1,
        wage: { userAddress: TEST_ADDRESS },
        weeklyClaim: { status: 'pending' },
        fileAttachments: null,
      };

      vi.spyOn(prisma.claim, 'findFirst').mockResolvedValue(mockClaim as any);
      vi.spyOn(prisma.claim, 'update').mockResolvedValue({
        id: 1,
        hoursWorked: 0,
        minutesWorked: 360,
        memo: 'Updated memo',
      } as any);

      const response = await request(app).put('/1').send({
        minutesWorked: 360,
        memo: 'Updated memo',
      });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        id: 1,
        hoursWorked: 0,
        minutesWorked: 360,
        memo: 'Updated memo',
      });
    });

    it('updates only provided fields', async () => {
      const mockClaim = {
        id: 1,
        wage: { userAddress: TEST_ADDRESS },
        weeklyClaim: { status: 'pending' },
        fileAttachments: null,
      };

      vi.spyOn(prisma.claim, 'findFirst').mockResolvedValue(mockClaim as any);
      const updateSpy = vi.spyOn(prisma.claim, 'update').mockResolvedValue({
        id: 1,
        hoursWorked: 0,
        minutesWorked: 360,
        memo: 'Original memo',
      } as any);

      const response = await request(app).put('/1').send({ minutesWorked: 360 });

      expect(response.status).toBe(200);
      expect(updateSpy).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { minutesWorked: 360, fileAttachments: [] },
      });
    });

    it('reports a persistence failure while updating a claim', async () => {
      const mockClaim = {
        id: 1,
        wage: { userAddress: TEST_ADDRESS },
        weeklyClaim: { status: 'pending' },
        fileAttachments: null,
      };

      vi.spyOn(prisma.claim, 'findFirst').mockResolvedValue(mockClaim as any);
      vi.spyOn(prisma.claim, 'update').mockRejectedValue(new Error('DB error'));

      const response = await request(app)
        .put('/1')
        .send({ minutesWorked: 360, memo: 'Updated memo' });

      expect(response.status).toBe(500);
      expect(response.body.message).toBe('Internal server error has occured');
    });

    it('handles null weeklyClaim status', async () => {
      const mockClaim = {
        id: 1,
        wage: { userAddress: TEST_ADDRESS },
        weeklyClaim: null,
        fileAttachments: null,
      };

      vi.spyOn(prisma.claim, 'findFirst').mockResolvedValue(mockClaim as any);

      const response = await request(app)
        .put('/1')
        .send({ minutesWorked: 360, memo: 'Updated memo' });

      expect(response.status).toBe(403);
      expect(response.body.message).toBe("Can't edit: Claim is not pending");
    });

    it('[AC-US-PAYROLL-006-10] should return 403 if a disabled weekly claim is edited', async () => {
      const mockClaim = {
        id: 1,
        wage: { userAddress: TEST_ADDRESS },
        weeklyClaim: { status: 'disabled' },
        fileAttachments: null,
      };
      const updateSpy = vi.spyOn(prisma.claim, 'update');
      vi.spyOn(prisma.claim, 'findFirst').mockResolvedValue(mockClaim as any);

      const response = await request(app).put('/1').send({ memo: 'Frozen claim' });

      expect(response.status).toBe(403);
      expect(response.body.message).toBe("Can't edit: Claim is not pending");
      expect(updateSpy).not.toHaveBeenCalled();
    });

    // File attachment tests
    describe('File Attachments', () => {
      it('deletes and adds files in the same request', async () => {
        const existingAttachments = [
          {
            fileType: 'application/pdf',
            fileSize: 1024,
            fileKey: 'claims/1/file1-key',
            fileUrl: 'https://storage.railway.app/claims/1/file1-key?signed',
          },
          {
            fileType: 'image/jpeg',
            fileSize: 2048,
            fileKey: 'claims/1/file2-key',
            fileUrl: 'https://storage.railway.app/claims/1/file2-key?signed',
          },
        ];

        const mockClaim = {
          id: 1,
          wage: { userAddress: TEST_ADDRESS },
          weeklyClaim: { status: 'pending', claims: [], teamId: 1 },
          fileAttachments: existingAttachments,
        };

        vi.spyOn(prisma.claim, 'findFirst').mockResolvedValue(mockClaim as any);
        const updateSpy = vi.spyOn(prisma.claim, 'update').mockResolvedValue({
          id: 1,
          fileAttachments: [
            existingAttachments[1], // file2 remains
            {
              fileType: 'image/png',
              fileSize: 3072,
              fileKey: 'claims/1/newfile-key',
              fileUrl: 'https://storage.railway.app/claims/1/newfile-key?signed',
            },
          ],
        } as any);

        // Delete index 0 and add a new file
        const response = await request(app)
          .put('/1')
          .send({
            memo: 'Updated memo',
            deletedFileIndexes: [0],
            attachments: [
              {
                fileKey: 'claims/1/newfile-key',
                fileUrl: 'https://storage.railway.app/claims/1/newfile-key?signed',
                fileType: 'image/png',
                fileSize: 3072,
              },
            ],
          });

        expect(response.status).toBe(200);
        expect(updateSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: 1 },
            data: expect.objectContaining({
              fileAttachments: expect.arrayContaining([
                expect.objectContaining({ fileKey: 'claims/1/file2-key' }),
                expect.objectContaining({ fileKey: 'claims/1/newfile-key' }),
              ]),
            }),
          })
        );
      });

      it('applies several attachment deletions by their original indexes', async () => {
        const attachments = Array.from({ length: 4 }, (_, i) => ({
          fileKey: 'key-' + i,
          fileUrl: 'https://example.invalid/' + i,
          fileType: 'image/png',
          fileSize: 42,
        }));
        const claim = {
          id: 1,
          wage: { userAddress: TEST_ADDRESS },
          weeklyClaim: { status: 'pending', claims: [], teamId: 1 },
          fileAttachments: attachments,
        };
        vi.mocked(prisma.claim.findFirst).mockResolvedValueOnce(claim as never);
        vi.mocked(prisma.claim.update).mockResolvedValueOnce(claim as never);
        const response = await request(app)
          .put('/1')
          .send({ deletedFileIndexes: [0, 2] });
        expect(response.status).toBe(200);
        expect(prisma.claim.update).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({ fileAttachments: [attachments[1], attachments[3]] }),
          })
        );
      });

      it('rejects an edit that would exceed ten attachments', async () => {
        const file = {
          fileKey: 'sample',
          fileUrl: 'https://example.invalid/file',
          fileType: 'image/png',
          fileSize: 12,
        };
        vi.mocked(prisma.claim.findFirst).mockResolvedValueOnce({
          id: 1,
          wage: { userAddress: TEST_ADDRESS },
          weeklyClaim: { status: 'pending', claims: [], teamId: 1 },
          fileAttachments: Array(10).fill(file),
        } as never);
        const response = await request(app)
          .put('/1')
          .send({ attachments: [file] });
        expect(response.status).toBe(400);
        expect(response.body.message).toContain('Maximum 10 files allowed');
        expect(prisma.claim.update).not.toHaveBeenCalled();
      });

      it('ignores out-of-bounds file indexes', async () => {
        const existingAttachments = [
          {
            fileType: 'application/pdf',
            fileSize: 1024,
            fileKey: 'claims/1/abc123.pdf',
            fileUrl: 'https://storage.railway.app/test-bucket/claims/1/abc123.pdf',
          },
        ];

        const mockClaim = {
          id: 1,
          wage: { userAddress: TEST_ADDRESS },
          weeklyClaim: { status: 'pending', claims: [] },
          fileAttachments: existingAttachments,
        };

        vi.spyOn(prisma.claim, 'findFirst').mockResolvedValue(mockClaim as any);
        const updateSpy = vi.spyOn(prisma.claim, 'update').mockResolvedValue({
          id: 1,
          fileAttachments: existingAttachments,
        } as any);

        // Try to delete index 99 which doesn't exist (but is valid per schema)
        const response = await request(app)
          .put('/1')
          .send({
            deletedFileIndexes: [99],
            memo: 'Updated memo',
          });

        expect(response.status).toBe(200);
        // File should remain unchanged as indexes are out of bounds
        expect(updateSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: 1 },
            data: expect.objectContaining({
              fileAttachments: existingAttachments,
            }),
          })
        );
      });
    });
  });

  describe('Payroll edit boundaries', () => {
    it('[AC-US-PAYROLL-006-09] rejects editing another member claim without writing', async () => {
      vi.mocked(prisma.claim.findFirst).mockResolvedValue({
        id: 1,
        wage: { userAddress: OTHER_ADDRESS, disabled: false },
        weeklyClaim: { status: 'pending' },
        fileAttachments: null,
      } as never);
      const updateSpy = vi.spyOn(prisma.claim, 'update');
      const response = await request(app)
        .put('/1')
        .send({ minutesWorked: 60, memo: 'Unauthorized' });
      expect(response.status).toBe(403);
      expect(response.body.message).toBe('Caller is not the owner of the claim');
      expect(updateSpy).not.toHaveBeenCalled();
    });

    /**
     * Covers:
     * - [AC-US-PAYROLL-002-06]
     * - [AC-US-PAYROLL-006-11]
     */
    it('rejects editing a pending claim whose wage is paused', async () => {
      vi.mocked(prisma.claim.findFirst).mockResolvedValue({
        id: 1,
        wage: { userAddress: TEST_ADDRESS, disabled: true },
        weeklyClaim: { status: 'pending' },
        fileAttachments: null,
      } as never);
      const updateSpy = vi.spyOn(prisma.claim, 'update');
      const response = await request(app).put('/1').send({ minutesWorked: 60, memo: 'Paused' });
      expect(response.status).toBe(403);
      expect(response.body.message).toBe('Cannot update claim: the wage is disabled');
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('[AC-US-PAYROLL-006-12] returns the rejection reason and preserves the original claim', async () => {
      const storedClaim = {
        id: 1,
        minutesWorked: 60,
        memo: 'Original',
        wage: { userAddress: TEST_ADDRESS, disabled: false, maximumHoursPerWeek: 1 },
        weeklyClaim: { status: 'pending', claims: [] },
        fileAttachments: null,
      };
      vi.mocked(prisma.claim.findFirst).mockResolvedValue(storedClaim as never);
      const updateSpy = vi.spyOn(prisma.claim, 'update');
      const response = await request(app).put('/1').send({ minutesWorked: 120, memo: 'Rejected' });
      expect(response.status).toBe(409);
      expect(response.body.message).toContain('weekly hours limit would be exceeded');
      expect(updateSpy).not.toHaveBeenCalled();
      expect(storedClaim).toMatchObject({ minutesWorked: 60, memo: 'Original' });
    });
  });

  describe('DELETE: /:claimId', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    const setupMockClaim = (
      status = 'pending',
      userAddress = TEST_ADDRESS,
      hasOtherClaims = false
    ) => {
      return vi.spyOn(prisma.claim, 'findFirst').mockResolvedValue({
        id: 1,
        wage: { userAddress: userAddress },
        weeklyClaim: {
          id: 1,
          status,
          claims: hasOtherClaims ? [{ id: 1 }, { id: 2 }] : [{ id: 1 }],
        },
      } as any);
    };

    it('returns 404 if claim is not found', async () => {
      vi.spyOn(prisma.claim, 'findFirst').mockResolvedValue(null);

      const response = await request(app).delete('/1');

      expect(response.status).toBe(404);
      expect(response.body.message).toBe('Claim not found');
    });

    it('returns 403 if claim status is not pending', async () => {
      setupMockClaim('signed', TEST_ADDRESS);

      const response = await request(app).delete('/1');

      expect(response.status).toBe(403);
      expect(response.body.message).toBe("Can't delete: Claim is not pending");
    });

    it('[AC-US-PAYROLL-007-04] returns 403 when another member tries to delete the claim', async () => {
      setupMockClaim('pending', OTHER_ADDRESS);

      const response = await request(app).delete('/1');

      expect(response.status).toBe(403);
      expect(response.body.message).toBe('Caller is not the owner of the claim');
    });

    // Covers: AC-US-PAYROLL-007-03
    it('[AC-US-PAYROLL-007-03] deletes claim and weekly claim when no other claims exist', async () => {
      setupMockClaim('pending', TEST_ADDRESS, false);
      const mockClaimDelete = vi.spyOn(prisma.claim, 'delete').mockResolvedValue({} as any);
      const mockWeeklyClaimDelete = vi
        .spyOn(prisma.weeklyClaim, 'delete')
        .mockResolvedValue({} as any);

      const response = await request(app).delete('/1');

      expect(response.status).toBe(200);
      expect(response.body.message).toBe('Claim deleted successfully');
      expect(mockClaimDelete).toHaveBeenCalledWith({ where: { id: 1 } });
      expect(mockWeeklyClaimDelete).toHaveBeenCalledWith({ where: { id: 1 } });
    });

    // Covers: AC-US-PAYROLL-007-03
    it('[AC-US-PAYROLL-007-03] keeps the weekly claim when it is the last claim but goals are set', async () => {
      // A goals-only week: deleting the last daily claim must not wipe the memo.
      vi.spyOn(prisma.claim, 'findFirst').mockResolvedValue({
        id: 1,
        wage: { userAddress: TEST_ADDRESS },
        weeklyClaim: {
          id: 1,
          status: 'pending',
          weeklyGoals: '# Ship the editor',
          claims: [{ id: 1 }],
        },
      } as any);
      const mockClaimDelete = vi.spyOn(prisma.claim, 'delete').mockResolvedValue({} as any);
      const mockWeeklyClaimDelete = vi.spyOn(prisma.weeklyClaim, 'delete');

      const response = await request(app).delete('/1');

      expect(response.status).toBe(200);
      expect(response.body.message).toBe('Claim deleted successfully');
      expect(mockClaimDelete).toHaveBeenCalledWith({ where: { id: 1 } });
      expect(mockWeeklyClaimDelete).not.toHaveBeenCalled();
    });

    it('only deletes claim when other claims exist in weekly claim', async () => {
      setupMockClaim('pending', TEST_ADDRESS, true);
      const mockClaimDelete = vi.spyOn(prisma.claim, 'delete').mockResolvedValue({} as any);
      const mockWeeklyClaimDelete = vi.spyOn(prisma.weeklyClaim, 'delete');

      const response = await request(app).delete('/1');

      expect(response.status).toBe(200);
      expect(response.body.message).toBe('Claim deleted successfully');
      expect(mockClaimDelete).toHaveBeenCalledWith({ where: { id: 1 } });
      expect(mockWeeklyClaimDelete).not.toHaveBeenCalled();
    });

    it('[AC-US-PAYROLL-007-05] rejects deleting a disabled weekly claim without changing stored data', async () => {
      setupMockClaim('disabled');
      const deleteSpy = vi.spyOn(prisma.claim, 'delete');

      const response = await request(app).delete('/1');

      expect(response.status).toBe(403);
      expect(response.body.message).toBe("Can't delete: Claim is not pending");
      expect(deleteSpy).not.toHaveBeenCalled();
    });

    /**
     * Covers:
     * - [AC-US-PAYROLL-002-07]
     * - [AC-US-PAYROLL-007-06]
     */
    it('rejects deleting a pending claim whose wage is paused', async () => {
      vi.mocked(prisma.claim.findFirst).mockResolvedValue({
        id: 1,
        wage: { userAddress: TEST_ADDRESS, disabled: true },
        weeklyClaim: { id: 1, status: 'pending', claims: [{ id: 1 }] },
      } as never);
      const deleteSpy = vi.spyOn(prisma.claim, 'delete');
      const weeklyDeleteSpy = vi.spyOn(prisma.weeklyClaim, 'delete');
      const response = await request(app).delete('/1');
      expect(response.status).toBe(403);
      expect(response.body.message).toBe('Cannot delete claim: the wage is disabled');
      expect(deleteSpy).not.toHaveBeenCalled();
      expect(weeklyDeleteSpy).not.toHaveBeenCalled();
    });

    it('[AC-US-PAYROLL-007-08] leaves a claim untouched when deletion lookup fails', async () => {
      const deleteSpy = vi.spyOn(prisma.claim, 'delete');
      vi.spyOn(prisma.claim, 'findFirst').mockRejectedValue(new Error('DB error'));

      const response = await request(app).delete('/1');

      expect(response.status).toBe(500);
      expect(response.body.message).toBe('Internal server error has occured');
      expect(deleteSpy).not.toHaveBeenCalled();
    });
  });
});
