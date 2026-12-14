import { Effect, Layer } from 'effect';
import { afterEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { encrypt } from '../../infrastructure/crypto.js';
import { PrismaService } from '../../infrastructure/prisma.js';
import { PicnicRepository, PicnicRepositoryLive } from './repository.js';

const original = { ...process.env };
afterEach(() => {
  process.env = { ...original };
});

const getAccountWith = (row: Record<string, unknown>) => {
  const db = { picnicAccount: { findUnique: async () => row } } as unknown as PrismaClient;
  const layer = PicnicRepositoryLive.pipe(Layer.provide(Layer.succeed(PrismaService, db)));
  return Effect.runPromise(
    Effect.flatMap(PicnicRepository, (repository) => repository.getAccount('user-1')).pipe(
      Effect.provide(layer)
    )
  );
};

describe('PicnicRepository.getAccount', () => {
  const row = (authKey: string) => ({
    userId: 'user-1',
    email: 'max@example.com',
    countryCode: 'DE',
    pendingTwoFactor: false,
    authKey
  });

  it('returns the decrypted token', async () => {
    process.env.BETTER_AUTH_SECRET = 'first-secret';
    const account = await getAccountWith(row(encrypt('token-1')));
    expect(account?.authKey).toBe('token-1');
  });

  it('reports no account after the secret changed, so settings and shopping list keep working', async () => {
    process.env.BETTER_AUTH_SECRET = 'first-secret';
    const stored = encrypt('token-1');
    process.env.BETTER_AUTH_SECRET = 'rotated-secret';
    expect(await getAccountWith(row(stored))).toBeNull();
  });
});
