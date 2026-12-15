import { inspect } from 'node:util';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from './index.js';

const rpc = (app: ReturnType<typeof createApp>, path: string) =>
  app.request(`/rpc/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ json: {} })
  });

describe('createApp', () => {
  it('rejects RPC calls without a resolved household', async () => {
    const res = await rpc(
      createApp(async () => null),
      'recipes/list'
    );
    expect(res.status).toBe(401);
  });

  it('tells the web app who is signed in', async () => {
    const app = createApp(async () => ({
      householdId: 'h',
      userId: 'u1',
      userName: 'Max',
      userEmail: 'max@example.com'
    }));
    const res = await rpc(app, 'account/me');
    expect(await res.json()).toEqual({ json: { id: 'u1', name: 'Max', email: 'max@example.com' } });
  });

  it('hands /api/auth requests to the auth handler without requiring a session', async () => {
    const app = createApp(
      async () => null,
      async (request) => new Response(`auth saw ${new URL(request.url).pathname}`)
    );
    const res = await app.request('/api/auth/get-session');
    expect(await res.text()).toBe('auth saw /api/auth/get-session');
  });

  it('does not write a rejected Picnic password to the log', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = createApp(async () => ({
      householdId: 'h',
      userId: 'u',
      userName: 'U',
      userEmail: 'u@example.com'
    }));
    const res = await app.request('/rpc/picnic/connect', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ json: { email: 'max@gmail', password: 'GEHEIMES-PASSWORT' } })
    });
    const logged = inspect(log.mock.calls, { depth: 8 });
    log.mockRestore();
    expect(res.status).toBe(400);
    expect(logged).toContain('email');
    expect(logged).not.toContain('GEHEIMES-PASSWORT');
  });

  it.skipIf(!process.env.DATABASE_URL)('lists recipes for the resolved household', async () => {
    const app = createApp(async () => ({
      householdId: 'does-not-exist',
      userId: 'nobody',
      userName: 'N',
      userEmail: 'n@example.com'
    }));
    const res = await rpc(app, 'recipes/list');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ json: [] });
  });
});
