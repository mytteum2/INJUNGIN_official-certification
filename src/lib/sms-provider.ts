import 'server-only';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';

const PPURIO_BASE_URL = 'https://message.ppurio.com';
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const TOKEN_REFRESH_MARGIN_MS = 60 * 60 * 1000;
const TOKEN_TIMEOUT_MS = 5_000;
const MESSAGE_TIMEOUT_MS = 8_000;
const RESPONSE_LIMIT_BYTES = 16_384;

export type SmsMessage = {
  to: string;
  text: string;
};

export interface SmsProvider {
  send(message: SmsMessage): Promise<void>;
}

export class SmsProviderUnavailableError extends Error {
  readonly code = 'SMS_PROVIDER_UNAVAILABLE';

  constructor(message: string) {
    super(message);
    this.name = 'SmsProviderUnavailableError';
  }
}

export class BburioSmsProvider implements SmsProvider {
  private cachedToken?: { value: string; expiresAt: number };
  private pendingToken?: Promise<string>;

  constructor(
    private readonly config: {
      account?: string;
      apiKey?: string;
      senderNumber?: string;
    } = {
      account: process.env.BBURIO_ACCOUNT,
      apiKey: process.env.BBURIO_API_KEY,
      senderNumber: process.env.BBURIO_SENDER_NUMBER,
    },
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async send({ to, text }: SmsMessage) {
    const account = this.config.account?.trim();
    const apiKey = this.config.apiKey?.trim();
    const sender = this.config.senderNumber?.replace(/[\s()-]/g, '');
    const recipient = to.replace(/[\s()-]/g, '');
    if (!account || !apiKey || !sender) {
      throw new SmsProviderUnavailableError('Bburio SMS 설정이 완료되지 않았습니다. BBURIO_ACCOUNT, BBURIO_API_KEY, BBURIO_SENDER_NUMBER를 서버 환경변수에 설정해 주세요.');
    }
    if (!/^\d{8,15}$/.test(sender) || !/^01[016789]\d{7,8}$/.test(recipient)) {
      throw new SmsProviderUnavailableError('Bburio 발신번호 또는 휴대폰 번호 형식이 올바르지 않습니다.');
    }
    if (!text.trim() || Buffer.byteLength(text, 'utf8') > 1_000) {
      throw new SmsProviderUnavailableError('SMS 인증 메시지 형식이 올바르지 않습니다.');
    }

    const token = await this.getToken(account, apiKey);
    const response = await this.request(`${PPURIO_BASE_URL}/v1/message`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        account,
        messageType: 'SMS',
        content: text,
        from: sender,
        duplicateFlag: 'N',
        targetCount: 1,
        targets: [{ to: recipient }],
        refKey: randomUUID(),
      }),
    }, MESSAGE_TIMEOUT_MS, 'SMS 발송');

    const receipt = messageResponseSchema.safeParse(await readJson(response));
    if (!receipt.success) {
      throw new SmsProviderUnavailableError('Bburio SMS 발송 결과를 확인할 수 없습니다.');
    }
    if (String(receipt.data.code) !== '200') {
      throw new SmsProviderUnavailableError('Bburio SMS 발송이 승인되지 않았습니다.');
    }
    if (receipt.data.requestId !== undefined && !receipt.data.requestId.trim()) {
      throw new SmsProviderUnavailableError('Bburio SMS 발송 결과를 확인할 수 없습니다.');
    }
  }

  private async getToken(account: string, apiKey: string) {
    if (this.cachedToken && Date.now() < this.cachedToken.expiresAt - TOKEN_REFRESH_MARGIN_MS) {
      return this.cachedToken.value;
    }
    if (!this.pendingToken) {
      this.pendingToken = this.requestToken(account, apiKey).finally(() => {
        this.pendingToken = undefined;
      });
    }
    return this.pendingToken;
  }

  private async requestToken(account: string, apiKey: string) {
    const credentials = Buffer.from(`${account}:${apiKey}`, 'utf8').toString('base64');
    const response = await this.request(`${PPURIO_BASE_URL}/v1/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    }, TOKEN_TIMEOUT_MS, '토큰 발급');
    const parsed = tokenResponseSchema.safeParse(await readJson(response));
    if (!parsed.success) {
      throw new SmsProviderUnavailableError('Bburio 인증 토큰 응답을 확인할 수 없습니다.');
    }
    this.cachedToken = { value: parsed.data.token, expiresAt: Date.now() + TOKEN_TTL_MS };
    return parsed.data.token;
  }

  private async request(url: string, init: RequestInit, timeoutMs: number, operation: string) {
    let response: Response;
    try {
      response = await this.fetcher(url, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
        cache: 'no-store',
        redirect: 'error',
      });
    } catch {
      throw new SmsProviderUnavailableError(`Bburio ${operation} 요청이 실패하거나 시간 초과되었습니다.`);
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new SmsProviderUnavailableError(`Bburio ${operation} 요청이 거부되었습니다 (HTTP ${response.status}).`);
    }
    return response;
  }
}

const tokenResponseSchema = z.object({
  token: z.string().trim().min(1).max(8_192),
});

const messageResponseSchema = z.object({
  code: z.union([z.string().min(1).max(64), z.number().int()]),
  requestId: z.string().max(256).optional(),
}).passthrough();

async function readJson(response: Response): Promise<unknown> {
  const contentLength = Number(response.headers.get('content-length') ?? 0);
  if (contentLength > RESPONSE_LIMIT_BYTES) {
    throw new SmsProviderUnavailableError('Bburio 응답 크기가 예상 범위를 초과했습니다.');
  }
  if (!response.body) {
    throw new SmsProviderUnavailableError('Bburio 응답을 확인할 수 없습니다.');
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > RESPONSE_LIMIT_BYTES) {
        await reader.cancel();
        throw new SmsProviderUnavailableError('Bburio 응답 크기가 예상 범위를 초과했습니다.');
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof SmsProviderUnavailableError) throw error;
    throw new SmsProviderUnavailableError('Bburio 응답을 읽지 못했습니다.');
  }
  try {
    const bytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
  } catch {
    throw new SmsProviderUnavailableError('Bburio 응답 형식이 올바르지 않습니다.');
  }
}

const bburioProvider: SmsProvider = new BburioSmsProvider();

export async function sendSms(message: SmsMessage) {
  await bburioProvider.send(message);
}
