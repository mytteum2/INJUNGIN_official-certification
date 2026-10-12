import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';

if (existsSync('.env')) {
  throw new Error('.env already exists; existing database and authentication settings were preserved.');
}
writeFileSync('.env', [
  'DATABASE_URL="postgres://postgres:postgres@localhost:51214/template1?sslmode=disable&pgbouncer=true&connection_limit=1"',
  `AUTH_SECRET="${randomBytes(48).toString('base64url')}"`,
  'AUTH_URL="http://localhost:3005"',
  'NEXT_PUBLIC_APP_URL="http://localhost:3005"',
  'NEXT_PUBLIC_TOSS_CLIENT_KEY=""',
  'TOSS_SECRET_KEY=""',
  '',
].join('\n'), { flag: 'wx' });
console.log('Local database and authentication settings saved to .env.');
