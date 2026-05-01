import { AppDataSource } from '../config/database';
import { getStripe } from '../utils/stripe';
import { logger } from '../config/logger';
import { PromoCode } from '../models/PromoCode';
import { PromoRedemption } from '../models/PromoRedemption';
import { ILike } from 'typeorm';

// ==========================================================================
// TYPES
// ==========================================================================

interface ListPromoCodesParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  channel?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

interface ListPromoCodesResult {
  data: PromoCode[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface CreatePromoCodeDto {
  code: string;
  discountType: 'percentage' | 'fixed_amount' | 'trial_extension';
  discountValue: number;
  discountDuration: 'once' | 'repeating' | 'forever';
  durationInMonths?: number | null;
  expiresAt?: string | null;
  maxRedemptions?: number | null;
  maxPerUser?: number;
  channel: string;
  applicablePlans?: string[];
  notes?: string | null;
}

interface ValidateCodeResult {
  valid: boolean;
  promoCode?: PromoCode;
  error?: string;
}

interface RecordRedemptionParams {
  promoCodeId: string;
  userId: string;
  planTier: string;
  billingPeriod: string;
  originalPrice: number;
  discountAmount: number;
  finalPrice: number;
  stripeSubscriptionId?: string;
  stripeCheckoutSessionId?: string;
}

interface AnalyticsParams {
  startDate?: string;
  endDate?: string;
  codeId?: string;
}

interface AnalyticsResult {
  summary: {
    totalRedemptions: number;
    totalDiscountGiven: number;
    topChannel: string;
    activeCodesCount: number;
    conversionRate: number;
  };
  byChannel: { channel: string; redemptions: number; discountGiven: number }[];
  byDay: { date: string; redemptions: number; discountGiven: number }[];
  byCode: { code: string; redemptions: number; discountGiven: number; channel: string }[];
}

// ==========================================================================
// SERVICE
// ==========================================================================

export class PromoCodeService {
  // --------------------------------------------------------------------------
  // CRUD
  // --------------------------------------------------------------------------

  /**
   * List promo codes with pagination, search, filtering, and sorting.
   */
  static async listPromoCodes(params: ListPromoCodesParams): Promise<ListPromoCodesResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 20;
    const sortBy = params.sortBy ?? 'createdAt';
    const sortOrder = (params.sortOrder ?? 'desc').toUpperCase() as 'ASC' | 'DESC';

    const repo = AppDataSource.getRepository(PromoCode);
    const qb = repo.createQueryBuilder('pc');

    if (params.search) {
      qb.andWhere('(pc.code ILIKE :search OR pc.notes ILIKE :search)', {
        search: `%${params.search}%`,
      });
    }

    if (params.status) {
      qb.andWhere('pc.status = :status', { status: params.status });
    }

    if (params.channel) {
      qb.andWhere('pc.channel = :channel', { channel: params.channel });
    }

    qb.orderBy(`pc.${sortBy}`, sortOrder);
    qb.skip((page - 1) * limit).take(limit);

    const [data, total] = await qb.getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Get a single promo code by ID, including its redemptions.
   */
  static async getPromoCode(id: string): Promise<PromoCode & { redemptions: PromoRedemption[] }> {
    const repo = AppDataSource.getRepository(PromoCode);
    const promoCode = await repo.findOne({ where: { id } });

    if (!promoCode) {
      const error: any = new Error('Promo code not found');
      error.statusCode = 404;
      throw error;
    }

    const redemptionRepo = AppDataSource.getRepository(PromoRedemption);
    const redemptions = await redemptionRepo.find({
      where: { promoCodeId: id },
      order: { redeemedAt: 'DESC' },
      relations: ['user'],
    });

    return { ...promoCode, redemptions };
  }

  /**
   * Create a new promo code. Syncs with Stripe (coupon + promotion code).
   * If Stripe sync fails, the code is saved with syncStatus 'pending'.
   */
  static async createPromoCode(dto: CreatePromoCodeDto): Promise<PromoCode> {
    const repo = AppDataSource.getRepository(PromoCode);

    // Check for existing code (case-insensitive)
    const existing = await repo.findOne({
      where: { code: ILike(dto.code) },
    });
    if (existing) {
      const error: any = new Error(`Promo code "${dto.code.toUpperCase()}" already exists`);
      error.statusCode = 409;
      throw error;
    }

    const code = dto.code.toUpperCase();

    // Attempt Stripe sync
    let stripeCouponId: string | null = null;
    let stripePromotionCodeId: string | null = null;
    let syncStatus: 'synced' | 'pending' | 'failed' = 'pending';

    try {
      const stripe = getStripe();

      // Build coupon params
      const couponParams: Record<string, any> = {
        duration: dto.discountDuration,
        name: `${code} - ${dto.discountValue}${dto.discountType === 'percentage' ? '%' : '$'} off${dto.discountDuration === 'repeating' && dto.durationInMonths ? ` for ${dto.durationInMonths} months` : ''}`,
      };

      if (dto.discountType === 'percentage') {
        couponParams.percent_off = dto.discountValue;
      } else if (dto.discountType === 'fixed_amount') {
        couponParams.amount_off = Math.round(dto.discountValue * 100); // Convert to cents
        couponParams.currency = 'usd';
      }

      if (dto.discountDuration === 'repeating' && dto.durationInMonths) {
        couponParams.duration_in_months = dto.durationInMonths;
      }

      const coupon = await stripe.coupons.create(couponParams);
      stripeCouponId = coupon.id;

      // Build promotion code params (Stripe API 2025-10-29.clover format)
      const promoParams: any = {
        promotion: { type: 'coupon', coupon: coupon.id },
        code,
      };

      if (dto.maxRedemptions != null) {
        promoParams.max_redemptions = dto.maxRedemptions;
      }

      if (dto.expiresAt) {
        promoParams.expires_at = Math.floor(new Date(dto.expiresAt).getTime() / 1000);
      }

      const stripePromo = await stripe.promotionCodes.create(promoParams as any);
      stripePromotionCodeId = stripePromo.id;
      syncStatus = 'synced';

      logger.info('Stripe promo code created', { code, stripeCouponId, stripePromotionCodeId });
    } catch (stripeError) {
      syncStatus = 'pending';
      logger.error('Failed to create Stripe promo code, saving with pending sync', {
        code,
        error: stripeError instanceof Error ? stripeError.message : String(stripeError),
      });
    }

    // Save to DB
    const promoCode = repo.create({
      code,
      discountType: dto.discountType,
      discountValue: dto.discountValue,
      discountDuration: dto.discountDuration,
      durationInMonths: dto.durationInMonths ?? null,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      maxRedemptions: dto.maxRedemptions ?? null,
      maxPerUser: dto.maxPerUser ?? 1,
      channel: dto.channel,
      applicablePlans: dto.applicablePlans ?? ['starter', 'pro'],
      notes: dto.notes ?? null,
      stripeCouponId,
      stripePromotionCodeId,
      syncStatus,
      status: 'active',
      totalRedemptions: 0,
      totalDiscountGiven: 0,
    });

    const saved = await repo.save(promoCode);
    logger.info('Promo code created', { id: saved.id, code: saved.code, channel: saved.channel });
    return saved;
  }

  /**
   * Update an existing promo code. Syncs mutable fields with Stripe.
   */
  static async updatePromoCode(id: string, dto: Partial<CreatePromoCodeDto>): Promise<PromoCode> {
    const repo = AppDataSource.getRepository(PromoCode);
    const promoCode = await repo.findOne({ where: { id } });

    if (!promoCode) {
      const error: any = new Error('Promo code not found');
      error.statusCode = 404;
      throw error;
    }

    // Update local fields
    if (dto.expiresAt !== undefined) {
      promoCode.expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    }
    if (dto.maxRedemptions !== undefined) {
      promoCode.maxRedemptions = dto.maxRedemptions ?? null;
    }
    if (dto.maxPerUser !== undefined) {
      promoCode.maxPerUser = dto.maxPerUser ?? 1;
    }
    if (dto.channel !== undefined) {
      promoCode.channel = dto.channel;
    }
    if (dto.applicablePlans !== undefined) {
      promoCode.applicablePlans = dto.applicablePlans ?? ['starter', 'pro'];
    }
    if (dto.notes !== undefined) {
      promoCode.notes = dto.notes ?? null;
    }

    // Sync with Stripe if promotion code exists
    if (promoCode.stripePromotionCodeId) {
      try {
        const stripe = getStripe();
        // Stripe promotion codes only support toggling active and updating metadata
        // max_redemptions and expiry can only be set at creation time
        await stripe.promotionCodes.update(promoCode.stripePromotionCodeId, {
          active: promoCode.status === 'active',
        });
        promoCode.syncStatus = 'synced';
      } catch (stripeError) {
        promoCode.syncStatus = 'pending';
        logger.error('Failed to update Stripe promo code', {
          id,
          error: stripeError instanceof Error ? stripeError.message : String(stripeError),
        });
      }
    }

    const saved = await repo.save(promoCode);
    logger.info('Promo code updated', { id: saved.id, code: saved.code });
    return saved;
  }

  /**
   * Toggle a promo code's status between active and disabled.
   * Expired codes cannot be reactivated.
   */
  static async toggleStatus(id: string, status: 'active' | 'disabled'): Promise<PromoCode> {
    const repo = AppDataSource.getRepository(PromoCode);
    const promoCode = await repo.findOne({ where: { id } });

    if (!promoCode) {
      const error: any = new Error('Promo code not found');
      error.statusCode = 404;
      throw error;
    }

    if (promoCode.status === 'expired') {
      const error: any = new Error('Cannot reactivate an expired code');
      error.statusCode = 400;
      throw error;
    }

    promoCode.status = status;

    // Sync with Stripe
    if (promoCode.stripePromotionCodeId) {
      try {
        const stripe = getStripe();
        await stripe.promotionCodes.update(promoCode.stripePromotionCodeId, {
          active: status === 'active',
        });
        promoCode.syncStatus = 'synced';
      } catch (stripeError) {
        promoCode.syncStatus = 'pending';
        logger.error('Failed to toggle Stripe promo code status', {
          id,
          status,
          error: stripeError instanceof Error ? stripeError.message : String(stripeError),
        });
      }
    }

    const saved = await repo.save(promoCode);
    logger.info('Promo code status toggled', { id: saved.id, code: saved.code, status });
    return saved;
  }

  /**
   * Delete a promo code. Only allowed if it has zero redemptions.
   * Deactivates the Stripe promotion code before deletion.
   */
  static async deletePromoCode(id: string): Promise<{ success: boolean }> {
    const repo = AppDataSource.getRepository(PromoCode);
    const promoCode = await repo.findOne({ where: { id } });

    if (!promoCode) {
      const error: any = new Error('Promo code not found');
      error.statusCode = 404;
      throw error;
    }

    if (promoCode.totalRedemptions > 0) {
      const error: any = new Error('Cannot delete a promo code with redemptions. Deactivate it instead.');
      error.statusCode = 400;
      throw error;
    }

    // Deactivate on Stripe before deleting locally
    if (promoCode.stripePromotionCodeId) {
      try {
        const stripe = getStripe();
        await stripe.promotionCodes.update(promoCode.stripePromotionCodeId, {
          active: false,
        });
      } catch (stripeError) {
        logger.error('Failed to deactivate Stripe promo code before deletion', {
          id,
          error: stripeError instanceof Error ? stripeError.message : String(stripeError),
        });
      }
    }

    await repo.remove(promoCode);
    logger.info('Promo code deleted', { id, code: promoCode.code });
    return { success: true };
  }

  // --------------------------------------------------------------------------
  // VALIDATION (T006)
  // --------------------------------------------------------------------------

  /**
   * Validate a promo code for a specific user and plan.
   * Returns validation result with the promo code if valid, or an error message.
   */
  static async validateCode(code: string, userId: string, planTier: string): Promise<ValidateCodeResult> {
    const repo = AppDataSource.getRepository(PromoCode);
    const upperCode = code.toUpperCase();

    // 1. Find by code
    const promoCode = await repo.findOne({ where: { code: upperCode } });
    if (!promoCode) {
      return { valid: false, error: 'This code is not valid' };
    }

    // 2. Status: disabled
    if (promoCode.status === 'disabled') {
      return { valid: false, error: 'This code is no longer available' };
    }

    // 3. Status: expired
    if (promoCode.status === 'expired') {
      return { valid: false, error: 'This code has expired' };
    }

    // 4. Check if expiresAt is in the past
    if (promoCode.expiresAt && new Date(promoCode.expiresAt) < new Date()) {
      promoCode.status = 'expired';
      await repo.save(promoCode);
      return { valid: false, error: 'This code has expired' };
    }

    // 5. Max global redemptions reached
    if (promoCode.maxRedemptions !== null && promoCode.totalRedemptions >= promoCode.maxRedemptions) {
      return { valid: false, error: 'This code is no longer available' };
    }

    // 6. Per-user limit
    const redemptionRepo = AppDataSource.getRepository(PromoRedemption);
    const userRedemptions = await redemptionRepo.count({
      where: { promoCodeId: promoCode.id, userId },
    });
    if (userRedemptions >= promoCode.maxPerUser) {
      return { valid: false, error: 'You have already used this code' };
    }

    // 7. Plan applicability
    if (promoCode.applicablePlans && promoCode.applicablePlans.length > 0) {
      if (!promoCode.applicablePlans.includes(planTier)) {
        return { valid: false, error: 'This code is not valid for the selected plan' };
      }
    }

    // 8. All checks passed
    return { valid: true, promoCode };
  }

  // --------------------------------------------------------------------------
  // REDEMPTION RECORDING (T007)
  // --------------------------------------------------------------------------

  /**
   * Record a promo code redemption. Uses a transaction with pessimistic locking
   * on the PromoCode row to prevent race conditions on aggregate counters.
   */
  static async recordRedemption(params: RecordRedemptionParams): Promise<PromoRedemption> {
    return await AppDataSource.transaction(async (manager) => {
      // Lock the promo code row to prevent concurrent counter updates
      const promoCode = await manager
        .getRepository(PromoCode)
        .createQueryBuilder('pc')
        .setLock('pessimistic_write')
        .where('pc.id = :id', { id: params.promoCodeId })
        .getOne();

      if (!promoCode) {
        const error: any = new Error('Promo code not found');
        error.statusCode = 404;
        throw error;
      }

      // Create the redemption record
      const redemption = manager.getRepository(PromoRedemption).create({
        promoCodeId: params.promoCodeId,
        userId: params.userId,
        planTier: params.planTier,
        billingPeriod: params.billingPeriod,
        originalPrice: params.originalPrice,
        discountAmount: params.discountAmount,
        finalPrice: params.finalPrice,
        stripeSubscriptionId: params.stripeSubscriptionId ?? null,
        stripeCheckoutSessionId: params.stripeCheckoutSessionId ?? null,
      });

      const savedRedemption = await manager.getRepository(PromoRedemption).save(redemption);

      // Increment aggregate counters
      promoCode.totalRedemptions += 1;
      promoCode.totalDiscountGiven = Number(promoCode.totalDiscountGiven) + params.discountAmount;
      await manager.getRepository(PromoCode).save(promoCode);

      logger.info('Promo code redeemed', {
        promoCodeId: params.promoCodeId,
        code: promoCode.code,
        userId: params.userId,
        discountAmount: params.discountAmount,
        totalRedemptions: promoCode.totalRedemptions,
      });

      return savedRedemption;
    });
  }

  // --------------------------------------------------------------------------
  // ANALYTICS
  // --------------------------------------------------------------------------

  /**
   * Get promo code analytics with summary, channel breakdown, daily trends, and per-code stats.
   */
  static async getAnalytics(params: AnalyticsParams): Promise<AnalyticsResult> {
    const redemptionRepo = AppDataSource.getRepository(PromoRedemption);
    const promoRepo = AppDataSource.getRepository(PromoCode);

    // Default date range: last 30 days
    const endDate = params.endDate ? new Date(params.endDate) : new Date();
    const startDate = params.startDate
      ? new Date(params.startDate)
      : new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);

    // Base query builder for redemptions in range
    const baseQb = () => {
      const qb = redemptionRepo
        .createQueryBuilder('r')
        .innerJoin('r.promoCode', 'pc')
        .where('r.redeemedAt >= :startDate', { startDate })
        .andWhere('r.redeemedAt <= :endDate', { endDate });

      if (params.codeId) {
        qb.andWhere('r.promoCodeId = :codeId', { codeId: params.codeId });
      }

      return qb;
    };

    // Summary
    const summaryRaw = await baseQb()
      .select('COUNT(r.id)', 'totalRedemptions')
      .addSelect('COALESCE(SUM(r."discountAmount"), 0)', 'totalDiscountGiven')
      .getRawOne();

    const activeCodesCount = await promoRepo.count({ where: { status: 'active' } });

    // Top channel by redemptions
    const topChannelRaw = await baseQb()
      .select('pc.channel', 'channel')
      .addSelect('COUNT(r.id)', 'cnt')
      .groupBy('pc.channel')
      .orderBy('cnt', 'DESC')
      .limit(1)
      .getRawOne();

    // Conversion rate: total redemptions / total active codes (simple metric)
    const totalRedemptions = parseInt(summaryRaw?.totalRedemptions ?? '0', 10);
    const conversionRate = activeCodesCount > 0
      ? Math.round((totalRedemptions / activeCodesCount) * 100) / 100
      : 0;

    // By channel
    const byChannelRaw = await baseQb()
      .select('pc.channel', 'channel')
      .addSelect('COUNT(r.id)', 'redemptions')
      .addSelect('COALESCE(SUM(r."discountAmount"), 0)', 'discountGiven')
      .groupBy('pc.channel')
      .orderBy('redemptions', 'DESC')
      .getRawMany();

    // By day
    const byDayRaw = await baseQb()
      .select(`TO_CHAR(r."redeemedAt", 'YYYY-MM-DD')`, 'date')
      .addSelect('COUNT(r.id)', 'redemptions')
      .addSelect(`COALESCE(SUM(r."discountAmount"), 0)`, 'discountGiven')
      .groupBy(`TO_CHAR(r."redeemedAt", 'YYYY-MM-DD')`)
      .orderBy('date', 'ASC')
      .getRawMany();

    // By code
    const byCodeRaw = await baseQb()
      .select('pc.code', 'code')
      .addSelect('pc.channel', 'channel')
      .addSelect('COUNT(r.id)', 'redemptions')
      .addSelect('COALESCE(SUM(r."discountAmount"), 0)', 'discountGiven')
      .groupBy('pc.code')
      .addGroupBy('pc.channel')
      .orderBy('redemptions', 'DESC')
      .getRawMany();

    return {
      summary: {
        totalRedemptions,
        totalDiscountGiven: parseFloat(summaryRaw?.totalDiscountGiven ?? '0'),
        topChannel: topChannelRaw?.channel ?? 'N/A',
        activeCodesCount,
        conversionRate,
      },
      byChannel: byChannelRaw.map((r: any) => ({
        channel: r.channel,
        redemptions: parseInt(r.redemptions, 10),
        discountGiven: parseFloat(r.discountGiven),
      })),
      byDay: byDayRaw.map((r: any) => ({
        date: r.date,
        redemptions: parseInt(r.redemptions, 10),
        discountGiven: parseFloat(r.discountGiven),
      })),
      byCode: byCodeRaw.map((r: any) => ({
        code: r.code,
        redemptions: parseInt(r.redemptions, 10),
        discountGiven: parseFloat(r.discountGiven),
        channel: r.channel,
      })),
    };
  }

  /**
   * Export promo codes as a CSV string for download.
   */
  static async exportCsv(params: AnalyticsParams): Promise<string> {
    const repo = AppDataSource.getRepository(PromoCode);
    const qb = repo.createQueryBuilder('pc');

    if (params.startDate) {
      qb.andWhere('pc.createdAt >= :startDate', { startDate: new Date(params.startDate) });
    }
    if (params.endDate) {
      qb.andWhere('pc.createdAt <= :endDate', { endDate: new Date(params.endDate) });
    }
    if (params.codeId) {
      qb.andWhere('pc.id = :codeId', { codeId: params.codeId });
    }

    qb.orderBy('pc.createdAt', 'DESC');
    const codes = await qb.getMany();

    const header = 'Code,Channel,Discount Type,Discount Value,Duration,Total Redemptions,Total Discount Given,Status,Created,Expires';
    const rows = codes.map((pc) => {
      const durationLabel = pc.discountDuration === 'repeating'
        ? `repeating (${pc.durationInMonths ?? '?'} months)`
        : pc.discountDuration;

      return [
        pc.code,
        `"${pc.channel}"`,
        pc.discountType,
        pc.discountValue,
        durationLabel,
        pc.totalRedemptions,
        pc.totalDiscountGiven,
        pc.status,
        pc.createdAt.toISOString().split('T')[0],
        pc.expiresAt ? pc.expiresAt.toISOString().split('T')[0] : 'Never',
      ].join(',');
    });

    return [header, ...rows].join('\n');
  }

  // --------------------------------------------------------------------------
  // SYNC PENDING (fix codes that have coupons but no promotion codes)
  // --------------------------------------------------------------------------

  static async syncPending(): Promise<void> {
    const repo = AppDataSource.getRepository(PromoCode);
    const pending = await repo.find({
      where: [
        { syncStatus: 'pending' as any },
        { syncStatus: 'failed' as any },
      ],
    });

    if (pending.length === 0) return;

    const stripe = getStripe();

    for (const pc of pending) {
      try {
        // If we have a coupon but no promotion code, create the promotion code
        if (pc.stripeCouponId && !pc.stripePromotionCodeId) {
          const promoParams: any = {
            promotion: { type: 'coupon', coupon: pc.stripeCouponId },
            code: pc.code,
          };

          if (pc.maxRedemptions != null) {
            promoParams.max_redemptions = pc.maxRedemptions;
          }

          if (pc.expiresAt) {
            promoParams.expires_at = Math.floor(new Date(pc.expiresAt).getTime() / 1000);
          }

          const stripePromo = await stripe.promotionCodes.create(promoParams as any);
          pc.stripePromotionCodeId = stripePromo.id;
          pc.syncStatus = 'synced';
          await repo.save(pc);
          logger.info(`Promo sync: fixed ${pc.code}`, { stripePromotionCodeId: stripePromo.id });
        }
      } catch (err) {
        logger.error(`Promo sync: failed to fix ${pc.code}`, {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  // --------------------------------------------------------------------------
  // SEED DEFAULTS (T013)
  // --------------------------------------------------------------------------

  /**
   * Seed default promo codes if they do not already exist.
   * Creates PRODUCTHUNT, TELEGRAM50, and EARLYBIRD codes.
   */
  static async seedDefaults(): Promise<void> {
    const now = new Date();

    const defaults: CreatePromoCodeDto[] = [
      {
        code: 'PRODUCTHUNT',
        discountType: 'percentage',
        discountValue: 50,
        discountDuration: 'repeating',
        durationInMonths: 3,
        expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        maxRedemptions: null,
        maxPerUser: 1,
        channel: 'Product Hunt',
        applicablePlans: ['starter', 'pro'],
        notes: 'Product Hunt launch promo - 50% off for 3 months',
      },
      {
        code: 'TELEGRAM50',
        discountType: 'percentage',
        discountValue: 50,
        discountDuration: 'repeating',
        durationInMonths: 1,
        expiresAt: null,
        maxRedemptions: 200,
        maxPerUser: 1,
        channel: 'Telegram',
        applicablePlans: ['starter', 'pro'],
        notes: 'Telegram community promo - 50% off for 1 month',
      },
      {
        code: 'EARLYBIRD',
        discountType: 'percentage',
        discountValue: 30,
        discountDuration: 'forever',
        durationInMonths: null,
        expiresAt: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString(),
        maxRedemptions: 50,
        maxPerUser: 1,
        channel: 'Early Access',
        applicablePlans: ['starter', 'pro'],
        notes: 'Early access promo - 30% off forever',
      },
    ];

    const repo = AppDataSource.getRepository(PromoCode);

    for (const dto of defaults) {
      const existing = await repo.findOne({ where: { code: dto.code } });

      if (existing) {
        logger.info(`Promo seed: skipped ${dto.code} (already exists)`, { id: existing.id });
        continue;
      }

      try {
        const created = await PromoCodeService.createPromoCode(dto);
        logger.info(`Promo seed: created ${dto.code}`, {
          id: created.id,
          channel: created.channel,
          discountType: created.discountType,
          discountValue: created.discountValue,
        });
      } catch (seedError) {
        logger.error(`Promo seed: failed to create ${dto.code}`, {
          error: seedError instanceof Error ? seedError.message : String(seedError),
        });
      }
    }
  }
}
