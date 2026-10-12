import { z } from 'zod';
import { getTracking, TrackingLookupError } from '@/lib/tracking-service';

const querySchema = z.object({
  query: z.string().trim().min(3).max(100),
  contact: z.string().trim().max(254).optional(),
});

export async function POST(request: Request) {
  if (request.headers.get('origin') && request.headers.get('origin') !== new URL(request.url).origin) {
    return Response.json({ error: '허용되지 않은 요청입니다.' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > 2_048) {
    return Response.json({ error: '조회 정보를 확인해 주세요.' }, { status: 413, headers: { 'Cache-Control': 'no-store' } });
  }
  let body: unknown;
  try {
    const text = await request.text();
    if (Buffer.byteLength(text, 'utf8') > 2_048) {
      return Response.json({ error: '조회 정보를 확인해 주세요.' }, { status: 413, headers: { 'Cache-Control': 'no-store' } });
    }
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: '조회 정보를 확인해 주세요.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = querySchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: '주문번호 또는 운송장번호를 입력해 주세요. 비회원은 가입 연락처도 입력해야 합니다.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const ip = request.headers.get('x-real-ip')
    ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    ?? 'unknown';
  try {
    const data = await getTracking({ lookup: parsed.data.query, contact: parsed.data.contact, ip });
    return Response.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const status = error instanceof TrackingLookupError ? error.status : 500;
    const message = error instanceof TrackingLookupError
      ? error.message
      : '배송 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
    if (!(error instanceof TrackingLookupError)) {
      console.error(`Tracking lookup failed (${error instanceof Error ? error.name : 'unknown error'}).`);
    }
    return Response.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } });
  }
}
