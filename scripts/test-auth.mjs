import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { compare, hash } from 'bcryptjs';

process.loadEnvFile('.env');
const base = process.env.AUTH_TEST_URL ?? process.env.AUTH_URL ?? 'http://localhost:3000';
const db = new PrismaClient();
const email = `auth-test-${randomBytes(8).toString('hex')}@example.com`;
const accountId = `auth-${randomBytes(6).toString('hex')}`;
const password = randomBytes(24).toString('base64url');
const cookies = new Map();
async function request(path, options = {}) {
  const response = await fetch(base + path, { ...options, redirect: 'manual', headers: { cookie: [...cookies].map(([key, value]) => `${key}=${value}`).join('; '), ...options.headers } });
  for (const cookie of response.headers.getSetCookie()) {
    const pair = cookie.split(';')[0];
    const index = pair.indexOf('=');
    cookies.set(pair.slice(0, index), pair.slice(index + 1));
  }
  return response;
}
function accountRequest(action, data, origin = base) {
  return request(`/api/account/${action}`, { method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
}
async function login(pass) {
  const csrf = await (await request('/api/auth/csrf')).json();
  return request('/api/auth/callback/credentials', { method: 'POST', headers: { origin: base, 'Content-Type': 'application/x-www-form-urlencoded', 'X-Auth-Return-Redirect': '1' }, body: new URLSearchParams({ csrfToken: csrf.csrfToken, accountId, password: pass, callbackUrl: `${base}/mypage` }) });
}
try {
  const signupPage = await request('/signup');
  assert.equal(signupPage.status, 200);
  const html = await signupPage.text();
  assert.ok(html.includes('회원가입') && html.includes('이용약관 초안'));
  assert.ok(!html.includes('회원가입은 DB와 인증 설정 후'));
  assert.equal((await accountRequest('signup', {}, 'https://attacker.example')).status, 403);
  assert.equal((await request('/api/shop/signup', { method: 'POST', headers: { origin: base, 'Content-Type': 'application/json' }, body: '{}' })).status, 410);
  await db.user.create({ data: {
    accountId, name: '가입 검증', email, emailVerifiedAt: new Date(),
    passwordHash: await hash(password, 12),
  } });
  const user = await db.user.findUniqueOrThrow({ where: { accountId } });
  assert.equal(user.role, 'CUSTOMER');
  assert.notEqual(user.passwordHash, password);
  assert.ok(await compare(password, user.passwordHash));
  await login('incorrect-password');
  assert.ok(!(await (await request('/api/auth/session')).json())?.user);
  await login(password);
  const session = await (await request('/api/auth/session')).json();
  assert.equal(session.user.email, email);
  assert.equal(session.user.id, user.id);
  const mypage = await request('/mypage');
  assert.equal(mypage.status, 200);
  assert.ok((await mypage.text()).replace(/<[^>]*>/g, '').includes('가입 검증님의 마이페이지'));
  const csrf = await (await request('/api/auth/csrf')).json();
  await request('/api/auth/signout', { method: 'POST', headers: { origin: base, 'Content-Type': 'application/x-www-form-urlencoded', 'X-Auth-Return-Redirect': '1' }, body: new URLSearchParams({ csrfToken: csrf.csrfToken, callbackUrl: base }) });
  assert.ok(!(await (await request('/api/auth/session')).json())?.user);
  assert.equal((await request('/mypage')).status, 307);
  console.log('PASS verified-signup surface, legacy signup rejection, account-ID login, session, mypage and logout.');
} finally {
  await db.user.deleteMany({ where: { email } });
  await db.$disconnect();
}
