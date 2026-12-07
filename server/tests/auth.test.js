import request from 'supertest';
import { createApp } from '../src/app.js';
import { User, RefreshToken } from '../src/models/index.js';
import { outbox } from '../src/services/email/mailer.js';
import { startDb, stopDb, clearDb } from './setup.js';

const app = createApp();
const api = () => request(app);

const newUser = { name: 'Amina Yusuf', email: 'amina@example.com', password: 'kaftan2026' };

/** Pulls the refresh cookie out of a response's Set-Cookie header. */
const cookieFrom = (res) => res.headers['set-cookie']?.find((c) => c.startsWith('nw_rt='))?.split(';')[0];

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  await clearDb();
  outbox.length = 0;
});

describe('registration and login', () => {
  test('registers, returns an access token, sets an httpOnly refresh cookie and emails a verification link', async () => {
    const res = await api().post('/api/v1/auth/register').send(newUser).expect(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toMatchObject({ name: 'Amina Yusuf', email: 'amina@example.com', roles: ['customer'], emailVerified: false });
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.accessToken).toBeTruthy();
    const setCookie = res.headers['set-cookie'].join(';');
    expect(setCookie).toMatch(/nw_rt=/);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(outbox.at(-1)).toMatchObject({ to: 'amina@example.com', templateName: 'verifyEmail' });
  });

  test('rejects a duplicate email with a field error', async () => {
    await api().post('/api/v1/auth/register').send(newUser).expect(201);
    const res = await api().post('/api/v1/auth/register').send(newUser).expect(409);
    expect(res.body.error.fields.email).toBeDefined();
  });

  test('returns per-field validation errors', async () => {
    const res = await api().post('/api/v1/auth/register').send({ name: 'A', email: 'nope', password: 'short' }).expect(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(res.body.error.fields).sort()).toEqual(['email', 'name', 'password']);
  });

  test('logs in with the right password and gives one generic message otherwise', async () => {
    await api().post('/api/v1/auth/register').send(newUser);
    await api().post('/api/v1/auth/login').send({ email: newUser.email, password: newUser.password }).expect(200);
    const wrong = await api().post('/api/v1/auth/login').send({ email: newUser.email, password: 'wrongpass1' }).expect(401);
    const unknown = await api().post('/api/v1/auth/login').send({ email: 'nobody@example.com', password: 'wrongpass1' }).expect(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
  });
});

describe('access and refresh tokens', () => {
  test('protects /auth/me and accepts a valid bearer token', async () => {
    await api().get('/api/v1/auth/me').expect(401);
    const reg = await api().post('/api/v1/auth/register').send(newUser);
    const me = await api().get('/api/v1/auth/me').set('Authorization', `Bearer ${reg.body.data.accessToken}`).expect(200);
    expect(me.body.data.user.email).toBe(newUser.email);
  });

  test('rotates the refresh token and revokes the family when an old token is reused', async () => {
    const reg = await api().post('/api/v1/auth/register').send(newUser);
    const first = cookieFrom(reg);

    const r1 = await api().post('/api/v1/auth/refresh').set('Cookie', first).expect(200);
    const second = cookieFrom(r1);
    expect(second).not.toEqual(first);

    // Make the first token look like it was rotated long ago (outside the grace window).
    await RefreshToken.updateMany({ revokedAt: { $ne: null } }, { revokedAt: new Date(Date.now() - 60_000) });

    const reuse = await api().post('/api/v1/auth/refresh').set('Cookie', first).expect(401);
    expect(reuse.body.error.code).toBe('TOKEN_REUSED');

    // The legitimate newer token is now dead too, and old access tokens are invalidated.
    await api().post('/api/v1/auth/refresh').set('Cookie', second).expect(401);
    await api().get('/api/v1/auth/me').set('Authorization', `Bearer ${reg.body.data.accessToken}`).expect(401);
  });

  test('logout revokes the session', async () => {
    const reg = await api().post('/api/v1/auth/register').send(newUser);
    const cookie = cookieFrom(reg);
    await api().post('/api/v1/auth/logout').set('Cookie', cookie).expect(200);
    await api().post('/api/v1/auth/refresh').set('Cookie', cookie).expect(401);
  });
});

describe('email verification and password reset', () => {
  test('verifies the email with the emailed token, once', async () => {
    await api().post('/api/v1/auth/register').send(newUser);
    const token = outbox.at(-1).data.url.split('/').pop();
    const res = await api().post('/api/v1/auth/verify-email').send({ token }).expect(200);
    expect(res.body.data.user.emailVerified).toBe(true);
    await api().post('/api/v1/auth/verify-email').send({ token }).expect(400);
  });

  test('resets the password, signs out old sessions and logs in with the new one', async () => {
    const reg = await api().post('/api/v1/auth/register').send(newUser);
    const oldCookie = cookieFrom(reg);

    await api().post('/api/v1/auth/forgot-password').send({ email: newUser.email }).expect(200);
    // Unknown emails get the same response.
    await api().post('/api/v1/auth/forgot-password').send({ email: 'ghost@example.com' }).expect(200);

    const token = outbox.find((m) => m.templateName === 'passwordReset').data.url.split('/').pop();
    const reset = await api().post('/api/v1/auth/reset-password').send({ token, password: 'newkaftan99' }).expect(200);
    expect(reset.body.data.accessToken).toBeTruthy();

    await api().post('/api/v1/auth/refresh').set('Cookie', oldCookie).expect(401);
    await api().post('/api/v1/auth/login').send({ email: newUser.email, password: 'newkaftan99' }).expect(200);
    await api().post('/api/v1/auth/reset-password').send({ token, password: 'another123' }).expect(400);
  });
});

describe('roles', () => {
  test('only admins can list users and admins cannot demote themselves', async () => {
    const reg = await api().post('/api/v1/auth/register').send(newUser);
    const token = reg.body.data.accessToken;
    await api().get('/api/v1/admin/users').set('Authorization', `Bearer ${token}`).expect(403);

    await User.updateOne({ email: newUser.email }, { roles: ['admin', 'customer'] });
    const list = await api().get('/api/v1/admin/users?limit=5').set('Authorization', `Bearer ${token}`).expect(200);
    expect(list.body.meta).toMatchObject({ page: 1, limit: 5, total: 1 });

    const id = list.body.data[0].id;
    const res = await api().patch(`/api/v1/admin/users/${id}/roles`).set('Authorization', `Bearer ${token}`).send({ roles: ['customer'] }).expect(400);
    expect(res.body.error.fields.roles).toBeDefined();
  });
});
