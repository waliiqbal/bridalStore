import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import { hashPassword } from '../../common/password.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';

const PASSWORD = 'correct-horse-battery-staple';

describe('AuthService.login', () => {
  let passwordHash: string;
  let findUnique: ReturnType<typeof vi.fn>;
  let update: ReturnType<typeof vi.fn>;
  let signAsync: ReturnType<typeof vi.fn>;
  let service: AuthService;

  const adminRow = (overrides: Record<string, unknown> = {}) => ({
    id: 'admin_1',
    email: 'owner@example.com',
    name: 'Owner',
    role: 'OWNER',
    isActive: true,
    sessionVersion: 3,
    lastLoginAt: null,
    passwordHash,
    ...overrides,
  });

  beforeAll(async () => {
    passwordHash = await hashPassword(PASSWORD);
  });

  beforeEach(() => {
    findUnique = vi.fn();
    update = vi.fn(({ where }: { where: { id: string } }) => ({
      id: where.id,
      email: 'owner@example.com',
      name: 'Owner',
      role: 'OWNER',
      lastLoginAt: new Date(),
    }));
    signAsync = vi.fn().mockResolvedValue('signed.jwt.token');

    const prisma = { adminUser: { findUnique, update } };
    const jwt = { signAsync };
    service = new AuthService(
      prisma as unknown as PrismaService,
      jwt as unknown as JwtService,
    );
  });

  it('logs in with the correct password, updates lastLoginAt and returns a token', async () => {
    findUnique.mockResolvedValue(adminRow());

    const result = await service.login('  Owner@Example.com ', PASSWORD);

    expect(findUnique).toHaveBeenCalledWith({
      where: { email: 'owner@example.com' },
    });
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'admin_1' },
        data: { lastLoginAt: expect.any(Date) },
      }),
    );
    expect(signAsync).toHaveBeenCalledWith({
      sub: 'admin_1',
      role: 'OWNER',
      sv: 3,
      scope: 'admin',
    });
    expect(result.token).toBe('signed.jwt.token');
    expect(result.admin).not.toHaveProperty('passwordHash');
  });

  it('rejects a wrong password without updating lastLoginAt', async () => {
    findUnique.mockResolvedValue(adminRow());

    await expect(service.login('owner@example.com', 'wrong')).rejects.toThrow(
      UnauthorizedException,
    );
    expect(update).not.toHaveBeenCalled();
    expect(signAsync).not.toHaveBeenCalled();
  });

  it('rejects an unknown email with the same message as a wrong password', async () => {
    findUnique.mockResolvedValue(null);

    await expect(
      service.login('nobody@example.com', PASSWORD),
    ).rejects.toThrow('Invalid email or password');
    expect(signAsync).not.toHaveBeenCalled();
  });

  it('rejects an inactive admin even with the correct password', async () => {
    findUnique.mockResolvedValue(adminRow({ isActive: false }));

    await expect(service.login('owner@example.com', PASSWORD)).rejects.toThrow(
      ForbiddenException,
    );
    expect(update).not.toHaveBeenCalled();
    expect(signAsync).not.toHaveBeenCalled();
  });
});

describe('AuthService sessions', () => {
  const profile = { id: 'admin_1', email: 'owner@example.com', name: 'Owner', role: 'OWNER', lastLoginAt: null };
  let findUnique: ReturnType<typeof vi.fn>;
  let update: ReturnType<typeof vi.fn>;
  let verifyAsync: ReturnType<typeof vi.fn>;
  let service: AuthService;

  beforeEach(() => {
    findUnique = vi.fn();
    update = vi.fn().mockResolvedValue({ id: 'admin_1' });
    verifyAsync = vi.fn();
    service = new AuthService(
      { adminUser: { findUnique, update } } as unknown as PrismaService,
      { verifyAsync } as unknown as JwtService,
    );
  });

  it('accepts a token whose session version is current', async () => {
    verifyAsync.mockResolvedValue({ sub: 'admin_1', role: 'OWNER', sv: 2, scope: 'admin' });
    findUnique.mockResolvedValue({ ...profile, isActive: true, sessionVersion: 2 });
    await expect(service.verifyToken('t')).resolves.toEqual(profile);
  });

  it('rejects a token from before a sign-out', async () => {
    verifyAsync.mockResolvedValue({ sub: 'admin_1', role: 'OWNER', sv: 1, scope: 'admin' });
    findUnique.mockResolvedValue({ ...profile, isActive: true, sessionVersion: 2 });
    await expect(service.verifyToken('t')).resolves.toBeNull();
  });

  it('rejects an older token that has no session version', async () => {
    verifyAsync.mockResolvedValue({ sub: 'admin_1', role: 'OWNER', scope: 'admin' });
    findUnique.mockResolvedValue({ ...profile, isActive: true, sessionVersion: 0 });
    await expect(service.verifyToken('t')).resolves.toBeNull();
  });

  it('signing out bumps the session version', async () => {
    await service.signOutEverywhere('admin_1');
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'admin_1' }, data: { sessionVersion: { increment: 1 } } }),
    );
  });
});
