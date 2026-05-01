/**
 * T027: Auth middleware tests
 * Covers: valid access token, expired token, blacklisted token,
 *         refresh token used as access, missing token
 */
import jwt from 'jsonwebtoken';

// Mock dependencies before importing the module under test
jest.mock('../src/config/env', () => ({
  config: {
    jwt: {
      secret: 'test-secret-key-for-jwt',
      expiresIn: '30d',
    },
  },
}));

jest.mock('../src/config/database', () => ({
  AppDataSource: {
    getRepository: jest.fn(),
  },
}));

jest.mock('../src/services/TokenBlacklistService', () => ({
  TokenBlacklistService: {
    isBlacklisted: jest.fn(),
  },
}));

import { authenticate, generateToken, generateRefreshToken } from '../src/middleware/auth';
import { AppDataSource } from '../src/config/database';
import { TokenBlacklistService } from '../src/services/TokenBlacklistService';

const SECRET = 'test-secret-key-for-jwt';

function createMockReqRes(token?: string) {
  const req: any = {
    cookies: {},
    headers: token ? { authorization: `Bearer ${token}` } : {},
  };
  const res: any = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
  const next = jest.fn();
  return { req, res, next };
}

function signToken(payload: object, options?: jwt.SignOptions) {
  return jwt.sign(payload, SECRET, {
    algorithm: 'HS512',
    issuer: 'emotix-api',
    audience: 'emotix-client',
    ...options,
  });
}

describe('Auth Middleware', () => {
  const mockUser = { id: 'user-123', email: 'test@example.com', isActive: true };

  beforeEach(() => {
    jest.clearAllMocks();
    (TokenBlacklistService.isBlacklisted as jest.Mock).mockResolvedValue(false);
    (AppDataSource.getRepository as jest.Mock).mockReturnValue({
      findOne: jest.fn().mockResolvedValue(mockUser),
    });
  });

  test('valid access token — passes and attaches user', async () => {
    const token = signToken({ userId: 'user-123', type: 'access' }, { expiresIn: '1h' });
    const { req, res, next } = createMockReqRes(token);

    await authenticate(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.userId).toBe('user-123');
    expect(req.user).toEqual(mockUser);
    expect(res.status).not.toHaveBeenCalled();
  });

  test('missing token — returns 401', async () => {
    const { req, res, next } = createMockReqRes();

    await authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: 'No token provided' });
    expect(next).not.toHaveBeenCalled();
  });

  test('expired token — returns 401 with TOKEN_EXPIRED code', async () => {
    // Create an already-expired token
    const token = signToken({ userId: 'user-123', type: 'access' }, { expiresIn: '0s' });
    // Wait a tick for it to truly expire
    await new Promise((r) => setTimeout(r, 50));

    const { req, res, next } = createMockReqRes(token);

    await authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'TOKEN_EXPIRED' })
    );
    expect(next).not.toHaveBeenCalled();
  });

  test('blacklisted token — returns 401', async () => {
    (TokenBlacklistService.isBlacklisted as jest.Mock).mockResolvedValue(true);
    const token = signToken({ userId: 'user-123', type: 'access' }, { expiresIn: '1h' });
    const { req, res, next } = createMockReqRes(token);

    await authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.stringContaining('revoked') })
    );
    expect(next).not.toHaveBeenCalled();
  });

  test('refresh token used as access token — returns 401', async () => {
    const token = signToken({ userId: 'user-123', type: 'refresh' }, { expiresIn: '30d' });
    const { req, res, next } = createMockReqRes(token);

    await authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: 'Invalid token type' });
    expect(next).not.toHaveBeenCalled();
  });

  test('token for inactive/deleted user — returns 401', async () => {
    (AppDataSource.getRepository as jest.Mock).mockReturnValue({
      findOne: jest.fn().mockResolvedValue(null),
    });
    const token = signToken({ userId: 'deleted-user', type: 'access' }, { expiresIn: '1h' });
    const { req, res, next } = createMockReqRes(token);

    await authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: 'Invalid token' });
    expect(next).not.toHaveBeenCalled();
  });

  test('token without type claim — still passes (backwards compat)', async () => {
    const token = signToken({ userId: 'user-123' }, { expiresIn: '1h' });
    const { req, res, next } = createMockReqRes(token);

    await authenticate(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.userId).toBe('user-123');
  });

  test('cookie token takes priority over header', async () => {
    const cookieToken = signToken({ userId: 'admin-456', type: 'access' }, { expiresIn: '1h' });
    const headerToken = signToken({ userId: 'user-123', type: 'access' }, { expiresIn: '1h' });

    const adminUser = { id: 'admin-456', email: 'admin@example.com', isActive: true };
    (AppDataSource.getRepository as jest.Mock).mockReturnValue({
      findOne: jest.fn().mockResolvedValue(adminUser),
    });

    const { req, res, next } = createMockReqRes(headerToken);
    req.cookies = { superadmin_token: cookieToken };

    await authenticate(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.userId).toBe('admin-456');
  });
});

describe('Token Generation', () => {
  test('generateToken creates access token', () => {
    const token = generateToken('user-123');
    const decoded = jwt.verify(token, SECRET) as any;
    expect(decoded.userId).toBe('user-123');
    expect(decoded.type).toBe('access');
    expect(decoded.iss).toBe('emotix-api');
  });

  test('generateRefreshToken creates refresh token', () => {
    const token = generateRefreshToken('user-123');
    const decoded = jwt.verify(token, SECRET) as any;
    expect(decoded.userId).toBe('user-123');
    expect(decoded.type).toBe('refresh');
  });
});
