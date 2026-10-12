import 'server-only';
import { z } from 'zod';

const emailSchema = z.string().email().max(254);
const googleTokenSchema = z.object({ access_token: z.string().min(1) });
const REQUEST_TIMEOUT_MS = 10_000;

function base64Url(value: string) {
  return Buffer.from(value, 'utf8').toString('base64url');
}

function encodeHeader(value: string) {
  return `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;
}

export async function sendEmail({ to, subject, text }: { to: string; subject: string; text: string }) {
  const recipient = emailSchema.parse(to);
  if (!process.env.GMAIL_FROM_EMAIL) {
    throw new Error('Google Gmail 발신 주소 설정이 완료되지 않았습니다.');
  }
  const sender = emailSchema.parse(process.env.GMAIL_FROM_EMAIL);
  if (/[\r\n]/.test(subject) || subject.length < 1 || subject.length > 200) {
    throw new Error('이메일 제목을 확인해 주세요.');
  }
  if (!text.trim() || Buffer.byteLength(text, 'utf8') > 100_000) {
    throw new Error('이메일 내용을 확인해 주세요.');
  }
  const { GMAIL_OAUTH_CLIENT_ID, GMAIL_OAUTH_CLIENT_SECRET, GMAIL_OAUTH_REFRESH_TOKEN } = process.env;
  if (!GMAIL_OAUTH_CLIENT_ID || !GMAIL_OAUTH_CLIENT_SECRET || !GMAIL_OAUTH_REFRESH_TOKEN) {
    throw new Error('Google Gmail API 설정이 완료되지 않았습니다.');
  }

  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: GMAIL_OAUTH_CLIENT_ID,
      client_secret: GMAIL_OAUTH_CLIENT_SECRET,
      refresh_token: GMAIL_OAUTH_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: 'no-store',
  });
  if (!tokenResponse.ok) {
    throw new Error(`Google OAuth 토큰 발급에 실패했습니다 (HTTP ${tokenResponse.status}).`);
  }
  const token = googleTokenSchema.safeParse(await tokenResponse.json());
  if (!token.success) {
    throw new Error('Google OAuth 응답에서 액세스 토큰을 확인하지 못했습니다.');
  }

  const mime = [
    `From: ${sender}`,
    `To: ${recipient}`,
    `Subject: ${encodeHeader(subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(text, 'utf8').toString('base64'),
  ].join('\r\n');
  const sendResponse = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token.data.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw: base64Url(mime) }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: 'no-store',
  });
  if (!sendResponse.ok) {
    throw new Error(`Google Gmail 메시지 발송에 실패했습니다 (HTTP ${sendResponse.status}).`);
  }
}
