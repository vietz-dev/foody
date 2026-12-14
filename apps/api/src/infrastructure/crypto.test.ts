import { afterEach, describe, expect, it } from 'vitest';
import { decrypt, encrypt, tryDecrypt } from './crypto.js';

const original = { ...process.env };
const useSecret = (secret: string) => {
  delete process.env.PICNIC_TOKEN_SECRET;
  process.env.BETTER_AUTH_SECRET = secret;
};
afterEach(() => {
  process.env = { ...original };
});

describe('picnic token encryption', () => {
  it('round-trips a token with the same secret', () => {
    useSecret('first-secret');
    expect(decrypt(encrypt('picnic-session-token'))).toBe('picnic-session-token');
  });

  it('treats a token stored under a rotated secret as unreadable instead of throwing', () => {
    useSecret('first-secret');
    const stored = encrypt('picnic-session-token');
    useSecret('rotated-secret');
    expect(tryDecrypt(stored)).toBeNull();
  });

  it('treats a damaged stored value as unreadable', () => {
    useSecret('first-secret');
    expect(tryDecrypt('not-a-token')).toBeNull();
  });
});
