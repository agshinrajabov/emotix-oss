import { logger } from '../config/logger';
import { AppDataSource } from '../config/database';
import { MoreThan, LessThanOrEqual } from 'typeorm';
import { UserCredits } from '../models/UserCredits';
import { CreditTransaction, CreditTransactionType } from '../models/CreditTransaction';
import { CreditConfig, CreditPackage, TaskCreditCosts } from '../models/CreditConfig';
import { CreditTopUp } from '../models/CreditTopUp';
import { Subscription } from '../models/Subscription';
import { User } from '../models/User';
import { emitToUser } from '../websocket/WebSocketService';
import { GlobalSettings } from '../models/GlobalSettings';

// ==========================================================================
// TYPES
// ==========================================================================

interface DeductCreditsParams {
  userId: string;
  amount: number;
  description: string;
  taskId?: string;
  agentId?: string;
  deliverableId?: string;
  metadata?: Record<string, unknown>;
}

interface AddCreditsParams {
  userId: string;
  amount: number;
  type: CreditTransactionType;
  description: string;
  metadata?: Record<string, unknown>;
  stripePaymentIntentId?: string;
  packageId?: string;
  amountPaidUsd?: number;
}

export interface CreditBalance {
  total: number;
  subscription: number;
  daily: { remaining: number; limit: number; resetsAt: string };
  monthly: { remaining: number; allocated: number };
  rollover: number;
  bonus: number;
  topUp: number;
  planTier: string;
  isLowBalance: boolean;
  periodStart: string | null;
  periodEnd: string | null;
}

export type MessageComplexity = 'simple' | 'complex' | 'research';

export class InsufficientCreditsError extends Error {
  cost: number;
  currentBalance: number;
  constructor(cost: number, currentBalance: number) {
    super(`Insufficient credits: need ${cost}, have ${currentBalance}`);
    this.name = 'InsufficientCreditsError';
    this.cost = cost;
    this.currentBalance = currentBalance;
  }
}

// ==========================================================================
// CREDIT SERVICE
// ==========================================================================

export class CreditService {
  private static configCache: CreditConfig | null = null;
  private static configCacheTime: number = 0;
  private static readonly CONFIG_CACHE_TTL = 30 * 1000;

  // Message credit costs
  static readonly MESSAGE_COSTS: Record<MessageComplexity, number> = {
    simple: 1,
    complex: 2,
    research: 3,
  };

  // Daily bonus per plan
  static readonly DAILY_BONUS: Record<string, number> = {
    free: 3,
    starter: 5,
    pro: 0,
  };

  // Welcome bonus default
  static readonly DEFAULT_WELCOME_BONUS = 15;

  /**
   * Get welcome bonus amount from CreditConfig (falls back to GlobalSettings, then default)
   */
  static async getWelcomeBonus(): Promise<number> {
    try {
      const config = await this.getConfig();
      if (config.welcomeBonus != null) return config.welcomeBonus;
      // Fallback to GlobalSettings for backwards compatibility
      const settingsRepo = AppDataSource.getRepository(GlobalSettings);
      const settings = await settingsRepo.findOne({ where: {} });
      return settings?.creditPricing?.welcomeBonus ?? this.DEFAULT_WELCOME_BONUS;
    } catch {
      return this.DEFAULT_WELCOME_BONUS;
    }
  }

  // Monthly allocation per plan
  static readonly PLAN_CREDITS: Record<string, number> = {
    free: 30,
    starter: 150,
    pro: 500,
  };

  // ==========================================================================
  // CONFIG MANAGEMENT
  // ==========================================================================

  static async getConfig(): Promise<CreditConfig> {
    const now = Date.now();
    if (this.configCache && (now - this.configCacheTime) < this.CONFIG_CACHE_TTL) {
      return this.configCache;
    }

    const configRepo = AppDataSource.getRepository(CreditConfig);
    let config = await configRepo.findOne({ where: {} });

    if (!config) {
      config = configRepo.create({});
      await configRepo.save(config);
      logger.info('Created default credit configuration');
    }

    config.baseCostPerCredit = Number(config.baseCostPerCredit);
    config.marginMultiplier = Number(config.marginMultiplier);

    this.configCache = config;
    this.configCacheTime = now;
    return config;
  }

  static async updateConfig(updates: Partial<CreditConfig>, updatedBy?: string): Promise<CreditConfig> {
    const configRepo = AppDataSource.getRepository(CreditConfig);
    let config = await configRepo.findOne({ where: {} });
    if (!config) {
      config = configRepo.create({});
    }
    Object.assign(config, updates, { lastUpdatedBy: updatedBy });
    await configRepo.save(config);
    this.configCache = null;
    logger.info('Credit configuration updated', { updatedBy });
    return config;
  }

  static clearConfigCache(): void {
    this.configCache = null;
    this.configCacheTime = 0;
  }

  // ==========================================================================
  // BALANCE MANAGEMENT (Single pool — no workspace)
  // ==========================================================================

  /**
   * Get or create user credits record (single pool per user)
   */
  static async getOrCreateUserCredits(userId: string): Promise<UserCredits> {
    const creditsRepo = AppDataSource.getRepository(UserCredits);

    let credits = await creditsRepo.findOne({ where: { userId } });

    if (!credits) {
      const subscriptionRepo = AppDataSource.getRepository(Subscription);
      const subscription = await subscriptionRepo.findOne({
        where: { user: { id: userId } },
      });

      const planTier = (subscription?.planTier as 'free' | 'starter' | 'pro') || 'free';
      const initialCredits = this.PLAN_CREDITS[planTier] || 0;

      const welcomeBonus = planTier === 'free' ? await this.getWelcomeBonus() : 0;
      const totalInitial = initialCredits + welcomeBonus;

      credits = creditsRepo.create({
        userId,
        balance: totalInitial,
        subscriptionCredits: initialCredits,
        bonusCredits: welcomeBonus,
        planTier,
        dailyBonusRemaining: this.DAILY_BONUS[planTier] || 0,
        dailyBonusLastReset: new Date(),
        currentPeriodStart: new Date(),
        currentPeriodEnd: this.getNextPeriodEnd(),
      });

      await creditsRepo.save(credits);

      if (initialCredits > 0) {
        await this.logTransaction({
          userId,
          type: 'subscription_allocation',
          amount: initialCredits,
          balanceAfter: totalInitial,
          description: `Initial ${planTier} subscription credits`,
          metadata: { planTier },
        });
      }

      if (welcomeBonus > 0) {
        await this.logTransaction({
          userId,
          type: 'bonus',
          amount: welcomeBonus,
          balanceAfter: totalInitial,
          description: 'Welcome bonus — thank you for joining Emotix!',
          metadata: { source: 'welcome_bonus' },
        });
      }

      logger.info('Created user credits record', { userId, initialCredits, welcomeBonus, totalInitial, planTier });
    }

    return credits;
  }

  /**
   * Get credit balance (single pool + top-ups)
   */
  static async getBalance(userId: string): Promise<CreditBalance> {
    const credits = await this.getOrCreateUserCredits(userId);

    // Lazy resets
    this.lazyResetDailyBonus(credits);
    await this.lazyRenewMonthlyCredits(credits);

    // Get top-up balance
    const topUpRepo = AppDataSource.getRepository(CreditTopUp);
    const topUpResult = await topUpRepo
      .createQueryBuilder('t')
      .select('COALESCE(SUM(t.remainingAmount), 0)', 'total')
      .where('t.userId = :userId', { userId })
      .andWhere('t.expired = false')
      .andWhere('t.expiryDate > NOW()')
      .getRawOne();

    const topUpBalance = parseInt(topUpResult?.total || '0', 10);
    const config = await this.getConfig();
    const planTier = credits.planTier || 'free';
    const monthlyAllocation = this.PLAN_CREDITS[planTier] || 0;
    const dailyLimit = this.DAILY_BONUS[planTier] || 0;

    // Calculate total
    const total = credits.dailyBonusRemaining
      + credits.subscriptionCredits
      + credits.rolloverCredits
      + credits.bonusCredits
      + topUpBalance;

    // Next midnight UTC
    const now = new Date();
    const nextMidnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));

    return {
      total,
      subscription: credits.subscriptionCredits,
      daily: {
        remaining: credits.dailyBonusRemaining,
        limit: dailyLimit,
        resetsAt: nextMidnight.toISOString(),
      },
      monthly: {
        remaining: credits.subscriptionCredits,
        allocated: monthlyAllocation,
      },
      rollover: credits.rolloverCredits,
      bonus: credits.bonusCredits,
      topUp: topUpBalance,
      planTier,
      isLowBalance: total < Math.ceil(monthlyAllocation * 0.2),
      periodStart: credits.currentPeriodStart?.toISOString() || null,
      periodEnd: credits.currentPeriodEnd?.toISOString() || null,
    };
  }

  /**
   * Check if user has enough credits
   */
  static async hasEnoughCredits(userId: string, amount: number): Promise<boolean> {
    const balance = await this.getBalance(userId);
    return balance.total >= amount;
  }

  // ==========================================================================
  // MESSAGE-LEVEL CREDIT DEDUCTION (NEW)
  // ==========================================================================

  /**
   * Deduct credits for a session message.
   * Consumption order: daily → monthly → rollover → bonus → top-up (FIFO)
   */
  static async deductMessageCredits(userId: string, complexity: MessageComplexity): Promise<{ cost: number; balanceAfter: number }> {
    const cost = this.MESSAGE_COSTS[complexity];

    const result = await AppDataSource.transaction(async (manager) => {
      const creditsRepo = manager.getRepository(UserCredits);
      const topUpRepo = manager.getRepository(CreditTopUp);

      // Lock user credits row
      const credits = await creditsRepo.findOne({
        where: { userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!credits) {
        // Create outside transaction, then retry
        await this.getOrCreateUserCredits(userId);
        throw new InsufficientCreditsError(cost, 0);
      }

      // Lazy resets
      this.lazyResetDailyBonus(credits);
      await this.lazyRenewMonthlyCredits(credits);

      // Get available top-up credits
      const topUps = await topUpRepo.find({
        where: { userId, expired: false, expiryDate: MoreThan(new Date()) },
        order: { purchaseDate: 'ASC' },
      });
      const topUpTotal = topUps.reduce((sum, t) => sum + t.remainingAmount, 0);

      // Total available
      const totalAvailable = credits.dailyBonusRemaining
        + credits.subscriptionCredits
        + credits.rolloverCredits
        + credits.bonusCredits
        + topUpTotal;

      if (totalAvailable < cost) {
        throw new InsufficientCreditsError(cost, totalAvailable);
      }

      // Deduct in order
      let remaining = cost;

      // 1. Daily bonus
      if (remaining > 0 && credits.dailyBonusRemaining > 0) {
        const fromDaily = Math.min(remaining, credits.dailyBonusRemaining);
        credits.dailyBonusRemaining -= fromDaily;
        remaining -= fromDaily;
      }

      // 2. Monthly subscription
      if (remaining > 0 && credits.subscriptionCredits > 0) {
        const fromMonthly = Math.min(remaining, credits.subscriptionCredits);
        credits.subscriptionCredits -= fromMonthly;
        remaining -= fromMonthly;
      }

      // 3. Rollover
      if (remaining > 0 && credits.rolloverCredits > 0) {
        const fromRollover = Math.min(remaining, credits.rolloverCredits);
        credits.rolloverCredits -= fromRollover;
        remaining -= fromRollover;
      }

      // 4. Bonus
      if (remaining > 0 && credits.bonusCredits > 0) {
        const fromBonus = Math.min(remaining, credits.bonusCredits);
        credits.bonusCredits -= fromBonus;
        remaining -= fromBonus;
      }

      // 5. Top-up (FIFO — oldest first)
      if (remaining > 0) {
        for (const topUp of topUps) {
          if (remaining <= 0) break;
          const fromTopUp = Math.min(remaining, topUp.remainingAmount);
          topUp.remainingAmount -= fromTopUp;
          remaining -= fromTopUp;
          if (topUp.remainingAmount === 0) {
            topUp.expired = true;
          }
          await topUpRepo.save(topUp);
        }
      }

      // Update balance and usage
      credits.balance = credits.dailyBonusRemaining
        + credits.subscriptionCredits
        + credits.rolloverCredits
        + credits.bonusCredits
        + topUps.reduce((sum, t) => sum + (t.expired ? 0 : t.remainingAmount), 0);

      credits.totalCreditsUsed += cost;
      credits.currentPeriodUsage += cost;
      credits.lastCreditUsage = new Date();

      if (credits.balance < credits.lowBalanceThreshold && !credits.lowBalanceNotified) {
        credits.lowBalanceNotified = true;
      }

      await creditsRepo.save(credits);

      // Log transaction
      const txnRepo = manager.getRepository(CreditTransaction);
      const txn = txnRepo.create({
        userId,
        type: 'usage' as CreditTransactionType,
        amount: -cost,
        balanceAfter: credits.balance,
        description: `Session message (${complexity})`,
        metadata: {
          messageComplexity: complexity,
          source: 'message_deduction',
        } as any,
      });
      await txnRepo.save(txn);

      return { cost, balanceAfter: credits.balance, dailyRemaining: credits.dailyBonusRemaining, dailyLimit: this.DAILY_BONUS[credits.planTier] || 0 };
    });

    // Emit WebSocket update (after transaction commits)
    try {
      emitToUser(userId, 'credit_balance_updated', {
        userId,
        balance: result.balanceAfter,
        daily: { remaining: result.dailyRemaining, limit: result.dailyLimit },
        change: -result.cost,
        type: 'usage',
        description: `Session message (${complexity})`,
      });
    } catch (err) {
      logger.warn('Failed to emit credit update via WebSocket', { userId, error: err });
    }

    // Low balance warning push
    try {
      const creditsRepo = AppDataSource.getRepository(UserCredits);
      const credits = await creditsRepo.findOne({ where: { userId } });
      if (credits) {
        const monthlyAllocation = this.PLAN_CREDITS[credits.planTier] || 30;
        const threshold = Math.ceil(monthlyAllocation * 0.2);
        if (result.balanceAfter <= threshold && !credits.lowBalanceNotified) {
          credits.lowBalanceNotified = true;
          await creditsRepo.save(credits);
          emitToUser(userId, 'credit_low_balance', {
            userId,
            balance: result.balanceAfter,
            threshold,
            planTier: credits.planTier,
          });
        }
      }
    } catch (err) {
      logger.warn('Failed to check low balance', { userId, error: err });
    }

    return { cost: result.cost, balanceAfter: result.balanceAfter };
  }

  // ==========================================================================
  // LEGACY CREDIT DEDUCTIONS (updated for single pool)
  // ==========================================================================

  /**
   * Deduct credits for an operation (integer amounts, single pool)
   */
  static async deductCredits(params: DeductCreditsParams): Promise<boolean> {
    const { userId, amount, description, taskId, agentId, deliverableId, metadata } = params;

    const success = await AppDataSource.transaction(async (manager) => {
      const creditsRepo = manager.getRepository(UserCredits);

      const credits = await creditsRepo.findOne({
        where: { userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!credits || credits.balance < amount) {
        return false;
      }

      credits.balance -= Math.ceil(amount);
      credits.totalCreditsUsed += Math.ceil(amount);
      credits.currentPeriodUsage += Math.ceil(amount);
      credits.lastCreditUsage = new Date();

      if (credits.balance < credits.lowBalanceThreshold && !credits.lowBalanceNotified) {
        credits.lowBalanceNotified = true;
      }

      await creditsRepo.save(credits);

      const txnRepo = manager.getRepository(CreditTransaction);
      const txn = txnRepo.create({
        userId,
        type: 'usage' as CreditTransactionType,
        amount: -Math.ceil(amount),
        balanceAfter: credits.balance,
        description,
        taskId,
        agentId,
        deliverableId,
        metadata: metadata as CreditTransaction['metadata'],
      });
      await txnRepo.save(txn);

      return true;
    });

    if (success) {
      const balance = await this.getBalance(userId);
      try {
        emitToUser(userId, 'credit_balance_updated', {
          userId,
          balance: balance.total,
          daily: balance.daily,
          type: 'usage',
          change: -Math.ceil(amount),
        });
      } catch (err) {
        logger.warn('Failed to emit credit update', { userId });
      }
    }

    return success;
  }

  /**
   * Deduct credits for an AI API call (kept for backwards compat, converts to integer)
   */
  static async deductForApiCall(params: {
    userId: string;
    model: string;
    inputTokens: number;
    outputTokens: number;
    taskId?: string;
    agentId?: string;
    taskTitle?: string;
    toolName?: string;
    webSearchCost?: number;
  }): Promise<boolean> {
    // In the new system, per-API-call deductions are disabled.
    // Credits are deducted per-message in SessionService.
    // This is a no-op to prevent double deduction.
    logger.debug('deductForApiCall called — no-op in new credit system', {
      userId: params.userId,
      model: params.model,
    });
    return true;
  }

  /**
   * Calculate credits for tokens (kept for analytics/admin display)
   */
  static async tokensToCredits(model: string, inputTokens: number, outputTokens: number): Promise<number> {
    const config = await this.getConfig();

    const apiPricing: Record<string, { input: number; output: number }> = {
      'gemini-2.5-pro': { input: 1.25, output: 10.00 },
      'gemini-2.0-flash': { input: 0.10, output: 0.40 },
      'gpt-4o': { input: 2.50, output: 10.00 },
      'gpt-4o-mini': { input: 0.15, output: 0.60 },
      'deepseek-chat': { input: 0.27, output: 1.10 },
      'deepseek-reasoner': { input: 0.55, output: 2.19 },
    };

    const pricing = apiPricing[model] || apiPricing['gemini-2.0-flash'];
    const inputCost = (inputTokens / 1_000_000) * pricing.input;
    const outputCost = (outputTokens / 1_000_000) * pricing.output;
    const totalApiCost = inputCost + outputCost;
    return (totalApiCost / config.baseCostPerCredit) * config.marginMultiplier;
  }

  // ==========================================================================
  // CREDIT HOLDS, RELEASES & REFUNDS
  // ==========================================================================

  static async holdCredits(params: {
    userId: string;
    amount: number;
    reason: string;
    taskId?: string;
    agentId?: string;
  }): Promise<{ success: boolean; transactionId?: string; error?: string }> {
    const { userId, amount, reason, taskId, agentId } = params;

    return await AppDataSource.transaction(async (manager) => {
      const creditsRepo = manager.getRepository(UserCredits);
      const credits = await creditsRepo.findOne({
        where: { userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!credits || credits.balance < Math.ceil(amount)) {
        return { success: false, error: 'Insufficient credits' };
      }

      credits.balance -= Math.ceil(amount);
      await creditsRepo.save(credits);

      const transactionRepo = manager.getRepository(CreditTransaction);
      const transaction = transactionRepo.create({
        userId,
        type: 'usage',
        amount: -Math.ceil(amount),
        balanceAfter: credits.balance,
        description: `[Hold] ${reason}`,
        taskId: taskId || null,
        agentId: agentId || null,
        metadata: { source: 'credit_hold', holdStatus: 'held', reason } as any,
      });
      await transactionRepo.save(transaction);

      return { success: true, transactionId: transaction.id };
    });
  }

  static async releaseCredits(transactionId: string): Promise<void> {
    const transactionRepo = AppDataSource.getRepository(CreditTransaction);
    const transaction = await transactionRepo.findOne({ where: { id: transactionId } });
    if (!transaction) return;

    transaction.metadata = {
      ...transaction.metadata,
      holdStatus: 'completed',
      releasedAt: new Date().toISOString(),
    } as any;
    transaction.description = transaction.description.replace('[Hold]', '[Completed]');
    await transactionRepo.save(transaction);
  }

  static async refundCredits(transactionId: string, reason: string): Promise<void> {
    await AppDataSource.transaction(async (manager) => {
      const transactionRepo = manager.getRepository(CreditTransaction);
      const transaction = await transactionRepo.findOne({ where: { id: transactionId } });

      if (!transaction || !transaction.userId) return;

      const refundAmount = Math.abs(Number(transaction.amount));
      const creditsRepo = manager.getRepository(UserCredits);
      const credits = await creditsRepo.findOne({
        where: { userId: transaction.userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!credits) return;

      credits.balance += refundAmount;
      await creditsRepo.save(credits);

      transaction.metadata = {
        ...transaction.metadata,
        holdStatus: 'refunded',
        refundReason: reason,
        refundedAt: new Date().toISOString(),
      } as any;
      transaction.description = transaction.description.replace('[Hold]', '[Refunded]');
      await transactionRepo.save(transaction);

      const refundTransaction = transactionRepo.create({
        userId: transaction.userId,
        type: 'refund',
        amount: refundAmount,
        balanceAfter: credits.balance,
        description: `Refund: ${reason}`,
        taskId: transaction.taskId,
        agentId: transaction.agentId,
        deliverableId: transaction.deliverableId,
        metadata: { source: 'credit_refund', originalTransactionId: transactionId, reason } as any,
      });
      await transactionRepo.save(refundTransaction);
    });
  }

  // ==========================================================================
  // CREDIT ADDITIONS
  // ==========================================================================

  static async addCredits(params: AddCreditsParams): Promise<void> {
    const { userId, amount, type, description, metadata, stripePaymentIntentId, packageId, amountPaidUsd } = params;

    await AppDataSource.transaction(async (manager) => {
      const creditsRepo = manager.getRepository(UserCredits);
      const credits = await creditsRepo.findOne({
        where: { userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!credits) {
        // Fallback: create outside transaction if not exists, then retry
        await this.getOrCreateUserCredits(userId);
        const freshCredits = await creditsRepo.findOne({
          where: { userId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!freshCredits) throw new Error(`Failed to create credits for user ${userId}`);
        return this.addCreditsInTransaction(manager, freshCredits, params);
      }

      return this.addCreditsInTransaction(manager, credits, params);
    });

    logger.info('Credits added', { userId, amount, type });

    try {
      const balance = await this.getBalance(userId);
      emitToUser(userId, 'credit_balance_updated', {
        userId,
        balance: balance.total,
        daily: balance.daily,
        type,
        change: amount,
      });
    } catch (err) {
      logger.warn('Failed to emit credit update', { userId });
    }
  }

  private static async addCreditsInTransaction(
    manager: import('typeorm').EntityManager,
    credits: UserCredits,
    params: AddCreditsParams,
  ): Promise<void> {
    const { userId, amount, type, description, metadata, stripePaymentIntentId, packageId, amountPaidUsd } = params;
    const creditsRepo = manager.getRepository(UserCredits);

    switch (type) {
      case 'subscription_allocation':
        credits.subscriptionCredits += amount;
        break;
      case 'rollover':
        credits.rolloverCredits += amount;
        break;
      case 'bonus':
      case 'adjustment':
        credits.bonusCredits += amount;
        break;
      default:
        break;
    }

    credits.balance += amount;
    credits.lastCreditAddition = new Date();

    const dynamicThreshold = Math.ceil((this.PLAN_CREDITS[credits.planTier] || 30) * 0.2);
    if (credits.balance > dynamicThreshold) {
      credits.lowBalanceNotified = false;
    }

    await creditsRepo.save(credits);

    const txnRepo = manager.getRepository(CreditTransaction);
    const txn = txnRepo.create({
      userId,
      type,
      amount,
      balanceAfter: credits.balance,
      description,
      stripePaymentIntentId,
      packageId,
      amountPaidUsd,
      metadata: metadata as CreditTransaction['metadata'],
    });
    await txnRepo.save(txn);
  }

  /**
   * Allocate subscription credits (called on subscription renewal)
   */
  static async allocateSubscriptionCredits(userId: string, planTier: string): Promise<void> {
    const allocation = this.PLAN_CREDITS[planTier] || 0;
    if (allocation === 0) return;

    const config = await this.getConfig();

    await AppDataSource.transaction(async (manager) => {
      const creditsRepo = manager.getRepository(UserCredits);
      const credits = await creditsRepo.findOne({
        where: { userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!credits) return;

      // Expire old rollover credits before adding new ones (monthly plans: 1-month window)
      if (credits.rolloverCredits > 0) {
        const expiredRollover = credits.rolloverCredits;
        credits.rolloverCredits = 0;
        credits.balance -= expiredRollover;

        const txnRepo = manager.getRepository(CreditTransaction);
        await txnRepo.save(txnRepo.create({
          userId,
          type: 'rollover_expiry' as any,
          amount: -expiredRollover,
          balanceAfter: credits.balance,
          description: `Expired ${expiredRollover} rollover credits from previous period`,
        }));
        logger.info('Expired old rollover credits on renewal', { userId, expiredRollover });
      }

      // Handle rollover: carry unused subscription credits to rollover pool
      if (config.rolloverConfig.enabled && planTier !== 'free') {
        const maxRollover = Math.floor((allocation * config.rolloverConfig.maxRolloverPercent) / 100);
        const remainingSubscription = credits.subscriptionCredits;
        const rolloverAmount = Math.min(remainingSubscription, maxRollover);

        if (rolloverAmount > 0) {
          credits.rolloverCredits += rolloverAmount;
          credits.balance += rolloverAmount;
          credits.lastCreditAddition = new Date();

          const txnRepo = manager.getRepository(CreditTransaction);
          await txnRepo.save(txnRepo.create({
            userId,
            type: 'rollover' as any,
            amount: rolloverAmount,
            balanceAfter: credits.balance,
            description: `Rolled over ${rolloverAmount} credits from previous period`,
            metadata: { maxRollover, originalRemaining: remainingSubscription } as any,
          }));
        }
      }

      // Reset for new period
      credits.subscriptionCredits = 0;
      credits.currentPeriodUsage = 0;
      credits.currentPeriodStart = new Date();
      credits.currentPeriodEnd = this.getNextPeriodEnd();
      credits.planTier = planTier as 'free' | 'starter' | 'pro';

      // Add new allocation
      credits.subscriptionCredits += allocation;
      credits.balance += allocation;
      credits.lastCreditAddition = new Date();

      await creditsRepo.save(credits);

      const txnRepo = manager.getRepository(CreditTransaction);
      await txnRepo.save(txnRepo.create({
        userId,
        type: 'subscription_allocation' as any,
        amount: allocation,
        balanceAfter: credits.balance,
        description: `Monthly ${planTier} subscription credits`,
        metadata: { planTier, billingPeriod: 'monthly' } as any,
      }));
    });
  }

  // ==========================================================================
  // TOP-UP MANAGEMENT
  // ==========================================================================

  /**
   * Expire all top-ups past their expiry date
   */
  static async expireTopUps(): Promise<number> {
    const topUpRepo = AppDataSource.getRepository(CreditTopUp);
    const expiredTopUps = await topUpRepo.find({
      where: { expired: false, expiryDate: LessThanOrEqual(new Date()) },
    });

    let totalExpired = 0;
    for (const topUp of expiredTopUps) {
      if (topUp.remainingAmount > 0) {
        totalExpired += topUp.remainingAmount;

        await this.logTransaction({
          userId: topUp.userId,
          type: 'expiry',
          amount: -topUp.remainingAmount,
          balanceAfter: 0, // Will be recalculated
          description: `Top-up expired (${topUp.remainingAmount} credits)`,
          metadata: { topUpId: topUp.id, purchaseDate: topUp.purchaseDate.toISOString() },
        });
      }

      topUp.expired = true;
      topUp.remainingAmount = 0;
      await topUpRepo.save(topUp);
    }

    if (totalExpired > 0) {
      logger.info('Expired top-up credits', { count: expiredTopUps.length, totalCredits: totalExpired });
    }

    return totalExpired;
  }

  // ==========================================================================
  // CREDIT PURCHASES (legacy package-based — kept for compat)
  // ==========================================================================

  static async purchaseCredits(params: {
    userId: string;
    packageId: string;
    stripePaymentIntentId: string;
  }): Promise<{ success: boolean; credits?: number; error?: string }> {
    const { userId, packageId, stripePaymentIntentId } = params;

    const transactionRepo = AppDataSource.getRepository(CreditTransaction);
    const existingTransaction = await transactionRepo.findOne({
      where: { stripePaymentIntentId, type: 'purchase' as CreditTransactionType },
    });
    if (existingTransaction) {
      return { success: true, credits: Number(existingTransaction.amount) };
    }

    const config = await this.getConfig();
    const packageConfig = config.creditPackages.find((p) => p.id === packageId);

    if (!packageConfig || !packageConfig.active) {
      return { success: false, error: 'Invalid or inactive package' };
    }

    const totalCredits = packageConfig.credits;

    await this.addCredits({
      userId,
      amount: totalCredits,
      type: 'purchase',
      description: `Purchased ${packageConfig.name} package (${totalCredits} credits)`,
      stripePaymentIntentId,
      packageId,
      amountPaidUsd: packageConfig.priceUsd,
    });

    return { success: true, credits: totalCredits };
  }

  static async getAvailablePackages(userId: string): Promise<CreditPackage[]> {
    const config = await this.getConfig();
    return config.creditPackages.filter((p) => p.active);
  }

  // ==========================================================================
  // TASK CREDIT ESTIMATES
  // ==========================================================================

  static async estimateTaskCredits(taskType: string, userId: string): Promise<{
    taskType: string;
    estimatedCredits: number;
    currentBalance: number;
    hasEnoughCredits: boolean;
  }> {
    const config = await this.getConfig();
    const costs = config.taskCreditCosts as unknown as Record<string, number>;
    const balance = await this.getBalance(userId);

    // Supplementary costs for task types not in the DB config
    const supplementaryCosts: Record<string, number> = {
      chat_message: 1,
      market_validation: 5,
      validate_market: 5,
      comprehensive_report: 3,
    };

    // Card type → credit cost mapping for deliverable regeneration
    // These map card_type names (from deliverable registry) to their costs,
    // using DB config values where available, with sensible defaults
    const cardTypeCosts: Record<string, number> = {
      persona_profile: (costs.persona as number) || 4,
      journey_map: (costs.journeyMap as number) || 5,
      wireframe: (costs.wireframe as number) || 6,
      competitor_landscape: (costs.competitorAnalysis as number) || 8,
      comparison_matrix: 3,
      strategy_insight: 2,
      swot_analysis: 3,
      flowchart: (costs.flowchart as number) || 4,
      erd_diagram: 3,
      data_chart: 2,
      market_data: 3,
      business_model_canvas: 4,
      validation_report: (costs.marketValidation as number) || 5,
      monetization_analysis: 3,
      comprehensive_report: (costs.comprehensiveReport as number) || 3,
    };

    // Config costs take priority, then card type costs, then supplementary, then default of 2
    const estimatedCredits = costs[taskType] ?? cardTypeCosts[taskType] ?? supplementaryCosts[taskType] ?? 2;

    return {
      taskType,
      estimatedCredits,
      currentBalance: balance.total,
      hasEnoughCredits: balance.total >= estimatedCredits,
    };
  }

  static async estimateWorkflowCredits(
    agents: { role: string; id?: string }[],
    userId: string,
  ): Promise<{
    totalEstimatedCredits: number;
    agentBreakdown: { role: string; estimatedCredits: number }[];
    currentBalance: number;
    hasEnoughCredits: boolean;
    warningMessage?: string;
  }> {
    const balance = await this.getBalance(userId);
    // Each message costs 1-3 credits. Estimate 2 per agent on average.
    const agentBreakdown = agents.map(agent => ({
      role: agent.role,
      estimatedCredits: 2,
    }));
    const totalEstimatedCredits = agents.length * 2;

    return {
      totalEstimatedCredits,
      agentBreakdown,
      currentBalance: balance.total,
      hasEnoughCredits: balance.total >= totalEstimatedCredits,
      warningMessage: balance.total < totalEstimatedCredits
        ? `You need approximately ${totalEstimatedCredits - balance.total} more credits.`
        : undefined,
    };
  }

  // ==========================================================================
  // AUTOPILOT
  // ==========================================================================

  static async canAutopilotRun(userId: string): Promise<{ canRun: boolean; reason?: string }> {
    const config = await this.getConfig();
    const balance = await this.getBalance(userId);

    if (!config.creditSystemEnabled || !config.enforceCreditsForTasks) {
      return { canRun: true };
    }

    const minBalance = config.autopilotCredits.minBalanceToRun;
    if (balance.total < minBalance) {
      return {
        canRun: false,
        reason: `Insufficient credits. Need at least ${minBalance} credits. Current: ${balance.total}`,
      };
    }

    return { canRun: true };
  }

  static async deductAutopilotCycle(userId: string): Promise<boolean> {
    const config = await this.getConfig();
    if (!config.creditSystemEnabled || !config.enforceCreditsForTasks) {
      return true;
    }

    return this.deductCredits({
      userId,
      amount: config.autopilotCredits.creditsPerCycle,
      description: 'AI Autopilot cycle',
      metadata: { source: 'autopilot' },
    });
  }

  // ==========================================================================
  // TRANSACTION LOGGING & HISTORY
  // ==========================================================================

  static async logTransaction(params: {
    userId: string;
    type: CreditTransactionType;
    amount: number;
    balanceAfter: number;
    description: string;
    taskId?: string;
    agentId?: string;
    deliverableId?: string;
    stripePaymentIntentId?: string;
    packageId?: string;
    amountPaidUsd?: number;
    metadata?: CreditTransaction['metadata'];
  }): Promise<void> {
    const transactionRepo = AppDataSource.getRepository(CreditTransaction);
    const transaction = transactionRepo.create({
      userId: params.userId,
      type: params.type,
      amount: params.amount,
      balanceAfter: params.balanceAfter,
      description: params.description,
      taskId: params.taskId || null,
      agentId: params.agentId || null,
      deliverableId: params.deliverableId || null,
      stripePaymentIntentId: params.stripePaymentIntentId || null,
      packageId: params.packageId || null,
      amountPaidUsd: params.amountPaidUsd || null,
      metadata: params.metadata || null,
    });
    await transactionRepo.save(transaction);
  }

  static async getTransactionHistory(
    userId: string,
    options?: { limit?: number; offset?: number; type?: CreditTransactionType }
  ): Promise<{ transactions: CreditTransaction[]; total: number }> {
    const transactionRepo = AppDataSource.getRepository(CreditTransaction);

    const query = transactionRepo
      .createQueryBuilder('t')
      .where('t.userId = :userId', { userId });

    if (options?.type) {
      query.andWhere('t.type = :type', { type: options.type });
    }

    const total = await query.getCount();

    query
      .orderBy('t.createdAt', 'DESC')
      .take(options?.limit || 50)
      .skip(options?.offset || 0);

    const transactions = await query.getMany();
    return { transactions, total };
  }

  // ==========================================================================
  // ANALYTICS
  // ==========================================================================

  static async getUsageAnalytics(days: number = 30): Promise<{
    totalCreditsUsed: number;
    totalCreditsPurchased: number;
    averagePerDay: number;
    topUsers: { userId: string; email: string; creditsUsed: number }[];
    usageByType: Record<string, number>;
  }> {
    const transactionRepo = AppDataSource.getRepository(CreditTransaction);
    const userRepo = AppDataSource.getRepository(User);

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const usageResult = await transactionRepo.createQueryBuilder('t')
      .where('t.createdAt >= :startDate', { startDate })
      .select('SUM(CASE WHEN t.type = :usageType THEN ABS(t.amount) ELSE 0 END)', 'totalUsed')
      .addSelect('SUM(CASE WHEN t.type IN (:...purchaseTypes) THEN t.amount ELSE 0 END)', 'totalPurchased')
      .setParameters({ usageType: 'usage', purchaseTypes: ['purchase', 'auto_refill'] })
      .getRawOne();

    const topUsersResult = await transactionRepo.createQueryBuilder('t')
      .where('t.createdAt >= :startDate', { startDate })
      .andWhere('t.type = :usageType', { usageType: 'usage' })
      .select('t.userId', 'userId')
      .addSelect('SUM(ABS(t.amount))', 'creditsUsed')
      .groupBy('t.userId')
      .orderBy('"creditsUsed"', 'DESC')
      .limit(10)
      .getRawMany();

    const topUsers = await Promise.all(
      topUsersResult.map(async (r: { userId: string; creditsUsed: string }) => {
        const user = await userRepo.findOne({ where: { id: r.userId } });
        return {
          userId: r.userId,
          email: user?.email || 'Unknown',
          creditsUsed: parseFloat(r.creditsUsed),
        };
      })
    );

    const usageByTypeResult = await transactionRepo.createQueryBuilder('t')
      .where('t.createdAt >= :startDate', { startDate })
      .andWhere('t.type = :usageType', { usageType: 'usage' })
      .select("t.metadata->>'toolName'", 'toolName')
      .addSelect('SUM(ABS(t.amount))', 'credits')
      .groupBy("t.metadata->>'toolName'")
      .getRawMany();

    const usageByType: Record<string, number> = {};
    usageByTypeResult.forEach((r: { toolName: string | null; credits: string }) => {
      if (r.toolName) usageByType[r.toolName] = parseFloat(r.credits);
    });

    const totalUsed = parseFloat(usageResult?.totalUsed || '0');

    return {
      totalCreditsUsed: totalUsed,
      totalCreditsPurchased: parseFloat(usageResult?.totalPurchased || '0'),
      averagePerDay: totalUsed / days,
      topUsers,
      usageByType,
    };
  }

  // ==========================================================================
  // HELPERS
  // ==========================================================================

  private static getNextPeriodEnd(): Date {
    const date = new Date();
    date.setMonth(date.getMonth() + 1);
    return date;
  }

  /**
   * Lazy renew monthly credits if period has expired.
   * Works for all tiers (free included) without needing a cron or Stripe webhook.
   */
  private static async lazyRenewMonthlyCredits(credits: UserCredits): Promise<void> {
    if (!credits.currentPeriodEnd) return;
    const now = new Date();
    if (now < credits.currentPeriodEnd) return;

    const planTier = credits.planTier || 'free';
    const allocation = this.PLAN_CREDITS[planTier] || 0;
    if (allocation === 0) return;

    const creditsRepo = AppDataSource.getRepository(UserCredits);

    // Reset subscription credits for new period
    credits.subscriptionCredits = allocation;
    credits.currentPeriodUsage = 0;
    credits.currentPeriodStart = new Date();
    credits.currentPeriodEnd = this.getNextPeriodEnd();
    credits.balance = credits.dailyBonusRemaining
      + credits.subscriptionCredits
      + credits.rolloverCredits
      + credits.bonusCredits;

    await creditsRepo.save(credits);

    await this.logTransaction({
      userId: credits.userId,
      type: 'subscription_allocation',
      amount: allocation,
      balanceAfter: credits.balance,
      description: `Monthly ${planTier} credits renewed`,
      metadata: { planTier, billingPeriod: 'monthly' },
    });

    logger.info('Lazy monthly credit renewal', { userId: credits.userId, planTier, allocation });
  }

  /**
   * Lazy reset daily bonus if date is stale
   */
  private static lazyResetDailyBonus(credits: UserCredits): void {
    const now = new Date();
    const todayMidnightUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    const lastReset = credits.dailyBonusLastReset;
    if (!lastReset || lastReset < todayMidnightUTC) {
      const dailyBonus = this.DAILY_BONUS[credits.planTier] || 0;
      credits.dailyBonusRemaining = dailyBonus;
      credits.dailyBonusLastReset = todayMidnightUTC;
    }
  }

  /**
   * Reset daily bonus credits for all Free/Starter users.
   * Called by the credit scheduler Bull cron job at midnight UTC.
   */
  static async resetAllDailyBonuses(): Promise<number> {
    const creditsRepo = AppDataSource.getRepository(UserCredits);
    const users = await creditsRepo.find({
      where: [
        { planTier: 'free' as const },
        { planTier: 'starter' as const },
      ],
    });

    let resetCount = 0;
    const now = new Date();
    const todayMidnightUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    // Process in batches of 100
    for (let i = 0; i < users.length; i += 100) {
      const batch = users.slice(i, i + 100);
      for (const credits of batch) {
        const dailyAllocation = this.DAILY_BONUS[credits.planTier] || 0;
        credits.dailyBonusRemaining = dailyAllocation;
        credits.dailyBonusLastReset = todayMidnightUTC;
        // Recalculate balance
        const topUpRepo = AppDataSource.getRepository(CreditTopUp);
        const topUpBalance = await topUpRepo
          .createQueryBuilder('t')
          .select('COALESCE(SUM(t.remainingAmount), 0)', 'total')
          .where('t.userId = :userId AND t.expired = false', { userId: credits.userId })
          .getRawOne();
        credits.balance = credits.dailyBonusRemaining
          + credits.subscriptionCredits
          + credits.rolloverCredits
          + credits.bonusCredits
          + parseInt(topUpBalance?.total || '0', 10);
      }
      await creditsRepo.save(batch);
      resetCount += batch.length;
    }

    return resetCount;
  }

  /**
   * Expire rollover credits that have exceeded their validity window.
   * Monthly plans: rollover valid for 1 billing cycle (30 days).
   * Called by the credit scheduler Bull cron job at 2 AM UTC.
   */
  static async expireRolloverCredits(): Promise<number> {
    const creditsRepo = AppDataSource.getRepository(UserCredits);
    const usersWithRollover = await creditsRepo.find({
      where: { rolloverCredits: MoreThan(0) },
    });

    let expiredCount = 0;
    for (const credits of usersWithRollover) {
      // For monthly plans: rollover expires after 30 days from period start
      if (credits.currentPeriodStart) {
        const daysSincePeriodStart = (Date.now() - credits.currentPeriodStart.getTime()) / (1000 * 60 * 60 * 24);
        if (daysSincePeriodStart >= 30) {
          const expiredAmount = credits.rolloverCredits;
          credits.rolloverCredits = 0;
          credits.balance -= expiredAmount;
          await creditsRepo.save(credits);

          await this.logTransaction({
            userId: credits.userId,
            type: 'rollover_expiry',
            amount: -expiredAmount,
            balanceAfter: credits.balance,
            description: `Expired ${expiredAmount} rollover credits (exceeded 30-day window)`,
          });

          expiredCount++;
        }
      }
    }

    return expiredCount;
  }
}
