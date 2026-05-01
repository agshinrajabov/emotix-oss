/**
 * T025: Credit Service tests
 * Covers: deductCredits, holdCredits, refundCredits, addCredits, getBalance
 */

// Mock dependencies before importing
jest.mock('../src/config/env', () => ({
  config: {
    jwt: { secret: 'test-secret', expiresIn: '30d' },
    redis: { url: 'redis://localhost:6379' },
  },
}));

// Build a reusable mock repo factory
function makeRepoMock(findOneResult: any = null, opts: {
  createQueryBuilderResult?: any;
  saveResult?: any;
  findOneSequence?: any[];
} = {}) {
  const findOneFn = opts.findOneSequence
    ? jest.fn().mockImplementation(() => {
        return Promise.resolve(opts.findOneSequence!.shift() ?? findOneResult);
      })
    : jest.fn().mockResolvedValue(findOneResult);

  return {
    findOne: findOneFn,
    save: jest.fn().mockResolvedValue(opts.saveResult ?? findOneResult ?? {}),
    create: jest.fn().mockImplementation((data: any) => ({ id: 'generated-id', ...data })),
    createQueryBuilder: jest.fn().mockReturnValue({
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue(opts.createQueryBuilderResult ?? { total: '0' }),
    }),
  };
}

const mockGetRepository = jest.fn();
const mockTransaction = jest.fn();

jest.mock('../src/config/database', () => ({
  AppDataSource: {
    getRepository: (...args: any[]) => mockGetRepository(...args),
    transaction: (...args: any[]) => mockTransaction(...args),
  },
}));

jest.mock('../src/websocket/WebSocketService', () => ({
  WebSocketService: {
    emitToUser: jest.fn(),
  },
}));

jest.mock('../src/services/SubscriptionService', () => ({
  SubscriptionService: {
    processedWebhookEvents: new Set(),
  },
}));

import { CreditService } from '../src/services/CreditService';

describe('CreditService', () => {
  const userId = 'user-123';

  function makeCredits(overrides: Partial<any> = {}) {
    return {
      id: 'credits-1',
      userId,
      balance: 100,
      subscriptionCredits: 80,
      dailyBonusRemaining: 5,
      dailyBonusLastReset: new Date(),
      rolloverCredits: 10,
      bonusCredits: 5,
      totalCreditsUsed: 50,
      currentPeriodUsage: 10,
      lowBalanceNotified: false,
      lastCreditUsage: null,
      planTier: 'starter',
      currentPeriodStart: new Date('2026-03-01'),
      currentPeriodEnd: new Date('2026-03-31'),
      ...overrides,
    };
  }

  // Setup manager mock used by transaction-based methods
  function makeManagerMock(findOneResult: any, opts: {
    findOneSequence?: any[];
  } = {}) {
    const repos: Record<string, any> = {};
    return {
      getRepository: jest.fn().mockImplementation((entity: any) => {
        const name = entity?.name || 'default';
        if (!repos[name]) {
          repos[name] = makeRepoMock(findOneResult, {
            findOneSequence: opts.findOneSequence,
          });
        }
        return repos[name];
      }),
    };
  }

  beforeEach(() => {
    jest.clearAllMocks();
    // Default: CreditConfig repo returns a config
    mockGetRepository.mockReturnValue(
      makeRepoMock({
        id: 'config-1',
        welcomeBonus: 15,
        dailyFreeCredits: 5,
        taskCreditCosts: { chatMessage: 0.2, simple: 1, complex: 2, research: 3 },
        monthlyCredits: { free: 30, starter: 150, pro: 500 },
      })
    );
  });

  // ─── getBalance ──────────────────────────────────

  describe('getBalance', () => {
    test('returns correct balance breakdown', async () => {
      const credits = makeCredits();
      // total = dailyBonusRemaining(5) + subscriptionCredits(80) + rolloverCredits(10) + bonusCredits(5) + topUp(0) = 100
      mockGetRepository.mockReturnValue(
        makeRepoMock(credits, { createQueryBuilderResult: { total: '0' } })
      );

      const balance = await CreditService.getBalance(userId);

      expect(balance.total).toBe(100);
      expect(balance.planTier).toBe('starter');
      expect(balance.daily.remaining).toBe(5);
      expect(balance.rollover).toBe(10);
      expect(balance.bonus).toBe(5);
    });

    test('flags low balance when below 20% of allocation', async () => {
      // total = 2 + 0 + 0 + 0 + 0 = 2, which is < 20% of starter allocation (150 * 0.2 = 30)
      const credits = makeCredits({
        dailyBonusRemaining: 2,
        subscriptionCredits: 0,
        rolloverCredits: 0,
        bonusCredits: 0,
        balance: 2,
      });
      mockGetRepository.mockReturnValue(
        makeRepoMock(credits, { createQueryBuilderResult: { total: '0' } })
      );

      const balance = await CreditService.getBalance(userId);

      expect(balance.isLowBalance).toBe(true);
    });
  });

  // ─── deductCredits ──────────────────────────────

  describe('deductCredits', () => {
    test('deducts credits when sufficient balance', async () => {
      const credits = makeCredits({ balance: 100 });

      mockTransaction.mockImplementation(async (cb: any) => {
        return cb(makeManagerMock(credits));
      });

      const result = await CreditService.deductCredits({
        userId,
        amount: 10,
        description: 'Test deduction',
      });

      expect(result).toBe(true);
      expect(mockTransaction).toHaveBeenCalled();
    });

    test('returns false when insufficient balance', async () => {
      const credits = makeCredits({ balance: 2 });

      mockTransaction.mockImplementation(async (cb: any) => {
        return cb(makeManagerMock(credits));
      });

      const result = await CreditService.deductCredits({
        userId,
        amount: 50,
        description: 'Too expensive',
      });

      expect(result).toBe(false);
    });

    test('returns false when no credits record found', async () => {
      mockTransaction.mockImplementation(async (cb: any) => {
        return cb(makeManagerMock(null));
      });

      const result = await CreditService.deductCredits({
        userId,
        amount: 10,
        description: 'No credits record',
      });

      expect(result).toBe(false);
    });
  });

  // ─── holdCredits ──────────────────────────────

  describe('holdCredits', () => {
    test('holds credits successfully when sufficient balance', async () => {
      const credits = makeCredits({ balance: 100 });

      mockTransaction.mockImplementation(async (cb: any) => {
        return cb(makeManagerMock(credits));
      });

      const result = await CreditService.holdCredits({
        userId,
        amount: 20,
        reason: 'Task execution',
      });

      expect(result.success).toBe(true);
      expect(result.transactionId).toBeDefined();
    });

    test('fails hold when insufficient balance', async () => {
      const credits = makeCredits({ balance: 5 });

      mockTransaction.mockImplementation(async (cb: any) => {
        return cb(makeManagerMock(credits));
      });

      const result = await CreditService.holdCredits({
        userId,
        amount: 50,
        reason: 'Too expensive task',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    test('fails hold when no credits record exists', async () => {
      mockTransaction.mockImplementation(async (cb: any) => {
        return cb(makeManagerMock(null));
      });

      const result = await CreditService.holdCredits({
        userId,
        amount: 10,
        reason: 'No record',
      });

      expect(result.success).toBe(false);
    });
  });

  // ─── refundCredits ──────────────────────────────

  describe('refundCredits', () => {
    test('refunds held credits back to balance', async () => {
      const originalTx = {
        id: 'tx-hold-1',
        userId,
        amount: -20,
        type: 'usage',
        description: '[Hold] Task execution',
        metadata: { source: 'credit_hold', holdStatus: 'held' },
        taskId: null,
        agentId: null,
        deliverableId: null,
      };
      const credits = makeCredits({ balance: 80 });

      mockTransaction.mockImplementation(async (cb: any) => {
        // getRepository returns repos where:
        // CreditTransaction.findOne returns the tx first
        // UserCredits.findOne returns the credits
        const txRepo = makeRepoMock(originalTx);
        const creditsRepo = makeRepoMock(credits);
        const manager = {
          getRepository: jest.fn().mockImplementation((entity: any) => {
            const name = entity?.name || '';
            if (name.includes('Transaction') || name === 'CreditTransaction') return txRepo;
            return creditsRepo;
          }),
        };
        return cb(manager);
      });

      // refundCredits returns void (doesn't throw) on success
      await CreditService.refundCredits('tx-hold-1', 'Task cancelled');

      expect(mockTransaction).toHaveBeenCalled();
    });

    test('returns silently when transaction not found', async () => {
      // refundCredits does `if (!transaction || !transaction.userId) return;`
      mockTransaction.mockImplementation(async (cb: any) => {
        return cb(makeManagerMock(null));
      });

      // Should not throw — just returns early
      await expect(
        CreditService.refundCredits('nonexistent-tx', 'Bad refund')
      ).resolves.toBeUndefined();
    });
  });

  // ─── addCredits ──────────────────────────────

  describe('addCredits', () => {
    test('adds subscription credits to balance', async () => {
      const credits = makeCredits({ balance: 50 });

      mockTransaction.mockImplementation(async (cb: any) => {
        return cb(makeManagerMock(credits));
      });

      await expect(
        CreditService.addCredits({
          userId,
          amount: 100,
          type: 'subscription_allocation',
          description: 'Monthly subscription allocation',
        })
      ).resolves.not.toThrow();

      expect(mockTransaction).toHaveBeenCalled();
    });

    test('adds bonus credits to balance', async () => {
      const credits = makeCredits({ balance: 50, bonusCredits: 5 });

      mockTransaction.mockImplementation(async (cb: any) => {
        return cb(makeManagerMock(credits));
      });

      await expect(
        CreditService.addCredits({
          userId,
          amount: 25,
          type: 'bonus',
          description: 'Welcome bonus',
        })
      ).resolves.not.toThrow();
    });
  });
});
