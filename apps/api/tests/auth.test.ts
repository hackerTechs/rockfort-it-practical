import { startTestDb, stopTestDb, clearTestDb } from './helpers/db';
import { api } from './helpers/app';

beforeAll(startTestDb);
afterAll(stopTestDb);
afterEach(clearTestDb);

describe('Auth', () => {
  const register = {
    organizationName: 'Acme Builders',
    name: 'Alice Admin',
    email: 'alice@acme.dev',
    password: 'Password123!',
  };

  it('registers an organization with its first org admin and returns an access token', async () => {
    const res = await api.post('/api/auth/register').send(register);
    expect(res.status).toBe(201);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.user.role).toBe('ORG_ADMIN');
    expect(res.body.user.organizationId).toBeTruthy();
    // refresh token is delivered as an httpOnly cookie, never in the body
    expect(res.headers['set-cookie']?.[0]).toMatch(/refresh_token=.*HttpOnly/i);
  });

  it('logs in with valid credentials and rejects invalid ones', async () => {
    await api.post('/api/auth/register').send(register);

    const ok = await api.post('/api/auth/login').send({ email: register.email, password: register.password });
    expect(ok.status).toBe(200);
    expect(ok.body.accessToken).toBeDefined();

    const bad = await api.post('/api/auth/login').send({ email: register.email, password: 'wrong' });
    expect(bad.status).toBe(401);
  });

  it('rejects access to protected routes without a token', async () => {
    const res = await api.get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('returns the current user from /me with a valid token', async () => {
    const reg = await api.post('/api/auth/register').send(register);
    const me = await api.get('/api/auth/me').set('Authorization', `Bearer ${reg.body.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(register.email);
  });
});
