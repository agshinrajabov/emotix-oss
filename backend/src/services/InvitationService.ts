import crypto from 'crypto';
import bcrypt from 'bcrypt';
import { AppDataSource } from '../config/database';
import { Invitation, InvitationStatus } from '../models/Invitation';
import { User } from '../models/User';
import { AdminAuditLog } from '../models/AdminAuditLog';
import { CreditService } from './CreditService';
import { emailService } from './EmailService';
import { logger } from '../config/logger';

const INVITE_EXPIRY_DAYS = 7;
const CODE_EXPIRY_MINUTES = 10;
const MAX_VERIFICATION_ATTEMPTS = 5;
const MAX_INVITE_RESENDS = 5;
const MAX_CODE_RESENDS = 5;

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function generateRawToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

function generateCode(): string {
  return crypto.randomInt(100000, 999999).toString();
}

interface CreateInvitationParams {
  email: string;
  initialCredits: number;
  companyName?: string | null;
  personalNote?: string | null;
  adminId: string;
  ip?: string;
  userAgent?: string;
}

interface BulkInvitationResult {
  sent: string[];
  skipped: { email: string; reason: string }[];
}

interface InvitationFilters {
  status?: InvitationStatus;
  search?: string;
  page?: number;
  limit?: number;
}

export class InvitationService {
  // ==========================================================================
  // CREATE
  // ==========================================================================

  static async createInvitation(params: CreateInvitationParams): Promise<Invitation> {
    const { email, initialCredits, companyName, personalNote, adminId, ip, userAgent } = params;
    const invitationRepo = AppDataSource.getRepository(Invitation);
    const userRepo = AppDataSource.getRepository(User);

    // Check if user already exists
    const existingUser = await userRepo.findOne({ where: { email: email.toLowerCase() } });
    if (existingUser) {
      throw new Error('A user with this email already exists');
    }

    // Check for pending invitation to same email
    const existingInvite = await invitationRepo.findOne({
      where: { email: email.toLowerCase(), status: 'pending' },
    });
    if (existingInvite) {
      throw new Error('A pending invitation already exists for this email');
    }

    // Generate token
    const rawToken = generateRawToken();
    const tokenHash = hashToken(rawToken);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + INVITE_EXPIRY_DAYS);

    const invitation = invitationRepo.create({
      email: email.toLowerCase(),
      companyName: companyName || null,
      personalNote: personalNote || null,
      initialCredits,
      token: tokenHash,
      expiresAt,
      status: 'pending',
      invitedById: adminId,
    });

    await invitationRepo.save(invitation);

    // Send email
    const acceptUrl = `${process.env.FRONTEND_URL}/invite/accept?token=${rawToken}`;
    await emailService.sendInvitationEmail({
      email: invitation.email,
      acceptUrl,
      companyName: invitation.companyName,
      personalNote: invitation.personalNote,
      credits: Number(invitation.initialCredits),
      expiresInDays: INVITE_EXPIRY_DAYS,
    });

    // Audit log
    await this.logAudit(adminId, 'invitation_sent', invitation.id, 'invitation', invitation.email, ip, userAgent, {
      credits: initialCredits,
      companyName,
    });

    logger.info('Invitation created', { id: invitation.id, email: invitation.email, adminId });
    return invitation;
  }

  static async createBulkInvitations(params: {
    emails: string[];
    initialCredits: number;
    companyName?: string | null;
    personalNote?: string | null;
    adminId: string;
    ip?: string;
    userAgent?: string;
  }): Promise<BulkInvitationResult> {
    const result: BulkInvitationResult = { sent: [], skipped: [] };

    for (const rawEmail of params.emails) {
      const email = rawEmail.trim().toLowerCase();
      if (!email || !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email)) {
        result.skipped.push({ email: rawEmail, reason: 'Invalid email format' });
        continue;
      }

      try {
        await this.createInvitation({
          email,
          initialCredits: params.initialCredits,
          companyName: params.companyName,
          personalNote: params.personalNote,
          adminId: params.adminId,
          ip: params.ip,
          userAgent: params.userAgent,
        });
        result.sent.push(email);
      } catch (error) {
        result.skipped.push({
          email,
          reason: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    // Audit log for bulk action
    if (result.sent.length > 0) {
      await this.logAudit(params.adminId, 'invitation_bulk_sent', null, 'invitation', null, params.ip, params.userAgent, {
        sentCount: result.sent.length,
        skippedCount: result.skipped.length,
      });
    }

    return result;
  }

  // ==========================================================================
  // TOKEN VALIDATION
  // ==========================================================================

  static async validateToken(rawToken: string): Promise<Invitation> {
    const tokenHash = hashToken(rawToken);
    const invitationRepo = AppDataSource.getRepository(Invitation);

    const invitation = await invitationRepo.findOne({
      where: { token: tokenHash },
      relations: ['invitedBy'],
    });

    if (!invitation) {
      throw new Error('Invalid invitation token');
    }

    if (invitation.status === 'revoked') {
      throw new Error('This invitation has been revoked');
    }

    if (invitation.status !== 'pending') {
      throw new Error('This invitation has already been used');
    }

    if (new Date() > invitation.expiresAt) {
      // Auto-expire
      invitation.status = 'expired';
      await invitationRepo.save(invitation);
      throw new Error('This invitation has expired');
    }

    return invitation;
  }

  // ==========================================================================
  // ACCEPT
  // ==========================================================================

  static async acceptInvitation(params: {
    rawToken: string;
    name: string;
    password: string;
  }): Promise<{ user: User; invitation: Invitation }> {
    const { rawToken, name, password } = params;

    const invitation = await this.validateToken(rawToken);
    const userRepo = AppDataSource.getRepository(User);
    const invitationRepo = AppDataSource.getRepository(Invitation);

    // Check if user with this email already exists (race condition guard)
    const existingUser = await userRepo.findOne({ where: { email: invitation.email } });
    if (existingUser) {
      throw new Error('An account with this email already exists');
    }

    // Create user
    const hashedPassword = await bcrypt.hash(password, 12);
    const user = userRepo.create({
      email: invitation.email,
      name,
      password: hashedPassword,
      emailVerified: false,
      isActive: true,
      termsAccepted: true,
      termsAcceptedAt: new Date(),
    });
    await userRepo.save(user);

    // Assign credits
    await CreditService.addCredits({
      userId: user.id,
      amount: Number(invitation.initialCredits),
      type: 'bonus',
      description: `Invitation welcome credits${invitation.companyName ? ` (${invitation.companyName})` : ''}`,
      metadata: { source: 'invitation', invitationId: invitation.id },
    });

    // Generate verification code
    const rawCode = generateCode();
    const codeHash = hashToken(rawCode);
    const codeExpiry = new Date();
    codeExpiry.setMinutes(codeExpiry.getMinutes() + CODE_EXPIRY_MINUTES);

    // Update invitation
    invitation.status = 'accepted';
    invitation.acceptedById = user.id;
    invitation.acceptedAt = new Date();
    invitation.verificationCode = codeHash;
    invitation.verificationCodeExpiresAt = codeExpiry;
    await invitationRepo.save(invitation);

    // Send verification code email
    await emailService.sendVerificationCodeEmail(user.email, rawCode, user.name);

    logger.info('Invitation accepted', { invitationId: invitation.id, userId: user.id });
    return { user, invitation };
  }

  // ==========================================================================
  // VERIFY CODE
  // ==========================================================================

  static async verifyCode(params: {
    invitationId: string;
    code: string;
  }): Promise<Invitation> {
    const { invitationId, code } = params;
    const invitationRepo = AppDataSource.getRepository(Invitation);
    const userRepo = AppDataSource.getRepository(User);

    const invitation = await invitationRepo.findOne({ where: { id: invitationId } });
    if (!invitation) {
      throw new Error('Invitation not found');
    }

    if (invitation.status !== 'accepted') {
      throw new Error('Invalid invitation state for verification');
    }

    if (invitation.verificationAttempts >= MAX_VERIFICATION_ATTEMPTS) {
      throw new Error('Too many verification attempts. Please request a new code.');
    }

    if (!invitation.verificationCode || !invitation.verificationCodeExpiresAt) {
      throw new Error('No verification code set. Please request a new code.');
    }

    if (new Date() > invitation.verificationCodeExpiresAt) {
      throw new Error('Verification code has expired. Please request a new code.');
    }

    // Increment attempts
    invitation.verificationAttempts += 1;

    const codeHash = hashToken(code);
    if (codeHash !== invitation.verificationCode) {
      await invitationRepo.save(invitation);
      const remaining = MAX_VERIFICATION_ATTEMPTS - invitation.verificationAttempts;
      throw new Error(`Invalid verification code. ${remaining} attempts remaining.`);
    }

    // Success: mark verified
    invitation.status = 'verified';
    invitation.verifiedAt = new Date();
    invitation.verificationCode = null;
    invitation.verificationCodeExpiresAt = null;
    await invitationRepo.save(invitation);

    // Mark user email as verified
    if (invitation.acceptedById) {
      const user = await userRepo.findOne({ where: { id: invitation.acceptedById } });
      if (user) {
        user.emailVerified = true;
        await userRepo.save(user);

        // Send welcome email
        await emailService.sendWelcomeEmail(user.email, user.name);
      }
    }

    logger.info('Invitation verified', { invitationId: invitation.id });
    return invitation;
  }

  // ==========================================================================
  // RESEND
  // ==========================================================================

  static async resendInvitation(id: string, adminId: string, ip?: string, userAgent?: string): Promise<Invitation> {
    const invitationRepo = AppDataSource.getRepository(Invitation);

    const invitation = await invitationRepo.findOne({ where: { id } });
    if (!invitation) throw new Error('Invitation not found');
    if (invitation.status !== 'pending') throw new Error('Can only resend pending invitations');
    if (invitation.inviteResendCount >= MAX_INVITE_RESENDS) throw new Error('Maximum resend limit reached');

    // Generate new token
    const rawToken = generateRawToken();
    invitation.token = hashToken(rawToken);
    invitation.expiresAt = new Date();
    invitation.expiresAt.setDate(invitation.expiresAt.getDate() + INVITE_EXPIRY_DAYS);
    invitation.inviteResendCount += 1;
    invitation.lastInviteResendAt = new Date();
    await invitationRepo.save(invitation);

    // Send email
    const acceptUrl = `${process.env.FRONTEND_URL}/invite/accept?token=${rawToken}`;
    await emailService.sendInvitationEmail({
      email: invitation.email,
      acceptUrl,
      companyName: invitation.companyName,
      personalNote: invitation.personalNote,
      credits: Number(invitation.initialCredits),
      expiresInDays: INVITE_EXPIRY_DAYS,
    });

    await this.logAudit(adminId, 'invitation_resent', id, 'invitation', invitation.email, ip, userAgent);

    logger.info('Invitation resent', { id, adminId });
    return invitation;
  }

  static async resendVerificationCode(id: string, adminId?: string, ip?: string, userAgent?: string): Promise<Invitation> {
    const invitationRepo = AppDataSource.getRepository(Invitation);

    const invitation = await invitationRepo.findOne({ where: { id } });
    if (!invitation) throw new Error('Invitation not found');
    if (invitation.status !== 'accepted') throw new Error('Can only resend code for accepted invitations');
    if (invitation.codeResendCount >= MAX_CODE_RESENDS) throw new Error('Maximum code resend limit reached');

    // Generate new code
    const rawCode = generateCode();
    const codeExpiry = new Date();
    codeExpiry.setMinutes(codeExpiry.getMinutes() + CODE_EXPIRY_MINUTES);

    invitation.verificationCode = hashToken(rawCode);
    invitation.verificationCodeExpiresAt = codeExpiry;
    invitation.verificationAttempts = 0;
    invitation.codeResendCount += 1;
    invitation.lastCodeResendAt = new Date();
    await invitationRepo.save(invitation);

    // Get user name for email
    if (invitation.acceptedById) {
      const userRepo = AppDataSource.getRepository(User);
      const user = await userRepo.findOne({ where: { id: invitation.acceptedById } });
      if (user) {
        await emailService.sendVerificationCodeEmail(user.email, rawCode, user.name);
      }
    }

    if (adminId) {
      await this.logAudit(adminId, 'verification_code_resent', id, 'invitation', invitation.email, ip, userAgent);
    }

    logger.info('Verification code resent', { id });
    return invitation;
  }

  // ==========================================================================
  // REVOKE
  // ==========================================================================

  static async revokeInvitation(id: string, adminId: string, ip?: string, userAgent?: string): Promise<Invitation> {
    const invitationRepo = AppDataSource.getRepository(Invitation);

    const invitation = await invitationRepo.findOne({ where: { id } });
    if (!invitation) throw new Error('Invitation not found');
    if (invitation.status !== 'pending') throw new Error('Can only revoke pending invitations');

    invitation.status = 'revoked';
    invitation.revokedAt = new Date();
    await invitationRepo.save(invitation);

    await this.logAudit(adminId, 'invitation_revoked', id, 'invitation', invitation.email, ip, userAgent);

    logger.info('Invitation revoked', { id, adminId });
    return invitation;
  }

  // ==========================================================================
  // QUERIES
  // ==========================================================================

  static async getInvitations(filters: InvitationFilters): Promise<{
    data: Invitation[];
    total: number;
    page: number;
    limit: number;
  }> {
    const invitationRepo = AppDataSource.getRepository(Invitation);
    const page = filters.page || 1;
    const limit = filters.limit || 20;

    const qb = invitationRepo
      .createQueryBuilder('i')
      .leftJoinAndSelect('i.invitedBy', 'invitedBy')
      .leftJoinAndSelect('i.acceptedBy', 'acceptedBy');

    if (filters.status) {
      qb.andWhere('i.status = :status', { status: filters.status });
    }

    if (filters.search) {
      qb.andWhere('(i.email ILIKE :search OR i.company_name ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    const total = await qb.getCount();
    const data = await qb
      .orderBy('i.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { data, total, page, limit };
  }

  static async getInvitationDetails(id: string): Promise<Invitation> {
    const invitationRepo = AppDataSource.getRepository(Invitation);

    const invitation = await invitationRepo.findOne({
      where: { id },
      relations: ['invitedBy', 'acceptedBy'],
    });

    if (!invitation) throw new Error('Invitation not found');
    return invitation;
  }

  static async getInvitationStats(): Promise<Record<string, number>> {
    const invitationRepo = AppDataSource.getRepository(Invitation);

    const stats = await invitationRepo
      .createQueryBuilder('i')
      .select('i.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('i.status')
      .getRawMany();

    const result: Record<string, number> = {
      total: 0,
      pending: 0,
      accepted: 0,
      verified: 0,
      expired: 0,
      revoked: 0,
    };

    for (const row of stats) {
      result[row.status] = parseInt(row.count);
      result.total += parseInt(row.count);
    }

    return result;
  }

  // ==========================================================================
  // EXPIRY CRON
  // ==========================================================================

  static async expireStaleInvitations(): Promise<number> {
    const invitationRepo = AppDataSource.getRepository(Invitation);

    const result = await invitationRepo
      .createQueryBuilder()
      .update(Invitation)
      .set({ status: 'expired' })
      .where('status = :status', { status: 'pending' })
      .andWhere('expires_at < :now', { now: new Date() })
      .execute();

    const count = result.affected || 0;
    if (count > 0) {
      logger.info(`Expired ${count} stale invitations`);
    }
    return count;
  }

  // ==========================================================================
  // AUDIT HELPER
  // ==========================================================================

  private static async logAudit(
    adminId: string,
    action: string,
    targetId: string | null,
    targetType: string,
    targetName: string | null,
    ip?: string,
    userAgent?: string,
    metadata?: any,
  ): Promise<void> {
    try {
      const auditRepo = AppDataSource.getRepository(AdminAuditLog);
      const log = auditRepo.create({
        adminId,
        action: action as any,
        targetId,
        targetType,
        targetName,
        ip: ip || null,
        userAgent: userAgent || null,
        metadata,
        success: true,
      });
      await auditRepo.save(log);
    } catch (error) {
      logger.error('Failed to create audit log', { action, error });
    }
  }
}
