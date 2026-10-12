import 'server-only';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { auth } from '@/auth';
import { db } from './db';
import { rateLimit } from './rate-limit';

export const trackingStatuses = [
  'PREPARING',
  'PICKED_UP',
  'LEFT_JEJU',
  'IN_TRANSIT_SEA',
  'ARRIVED_MAINLAND',
  'HUB_PROCESSING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
] as const;

const trackingStatusSchema = z.enum(trackingStatuses);
const carrierResponseSchema = z.object({
  events: z.array(z.object({
    status: trackingStatusSchema,
    location: z.string().trim().max(120).optional().nullable(),
    description: z.string().trim().min(1).max(500),
    occurredAt: z.string().datetime({ offset: true }),
  })).max(100),
});

const CACHE_TTL_MS = 3 * 60 * 1000;
const PROVIDER_TIMEOUT_MS = 7_000;
const RESPONSE_LIMIT_BYTES = 64_000;

const statusLabels: Record<(typeof trackingStatuses)[number], string> = {
  PREPARING: '상품 준비 중',
  PICKED_UP: '택배사 집하 완료',
  LEFT_JEJU: '제주에서 출발',
  IN_TRANSIT_SEA: '바닷길을 건너는 중',
  ARRIVED_MAINLAND: '육지에 도착',
  HUB_PROCESSING: '허브·지역 터미널 이동 중',
  OUT_FOR_DELIVERY: '배송 출발',
  DELIVERED: '배송 완료',
};

export class TrackingLookupError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'TrackingLookupError';
  }
}

function normalizePhone(value: string) {
  return value.replace(/\D/g, '');
}

function destinationRegion(address: string) {
  const region = address.trim().split(/\s+/)[0] ?? '';
  return /^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)/.exec(region)?.[1] ?? '육지 지역';
}

function hashEvent(shipmentId: string, event: z.infer<typeof carrierResponseSchema>['events'][number]) {
  return createHash('sha256')
    .update([shipmentId, event.status, event.occurredAt, event.location ?? '', event.description].join(':'))
    .digest('hex');
}

type LocalTrackingEvent = {
  status: (typeof trackingStatuses)[number];
  location: string | null;
  description: string;
  occurredAt: Date;
};

function localEvents(order: {
  createdAt: Date;
  status: string;
  shipment: { shippedAt: Date | null; deliveredAt: Date | null; trackingStatus: string } | null;
}) {
  const events: LocalTrackingEvent[] = [{
    status: 'PREPARING' as const,
    location: null,
    description: '주문이 확인되었습니다.',
    occurredAt: order.createdAt,
  }];
  if (order.shipment?.shippedAt) {
    events.push({
      status: order.shipment.trackingStatus === 'PREPARING' ? 'PICKED_UP' : trackingStatusSchema.parse(order.shipment.trackingStatus),
      location: '제주 물류센터',
      description: '상품이 택배사에 인계되었습니다.',
      occurredAt: order.shipment.shippedAt,
    });
  }
  if (order.shipment?.deliveredAt) {
    events.push({
      status: 'DELIVERED',
      location: null,
      description: '상품 배송이 완료되었습니다.',
      occurredAt: order.shipment.deliveredAt,
    });
  }
  return events;
}

async function fetchCarrierEvents(carrier: string, trackingNumber: string) {
  const endpoint = process.env.CARRIER_TRACKING_API_URL;
  const token = process.env.CARRIER_TRACKING_API_TOKEN;
  if (!endpoint || !token) return { configured: false as const, events: null };

  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    console.error('Carrier tracking provider configuration has an invalid URL.');
    return { configured: true as const, events: null };
  }
  if (url.protocol !== 'https:' && !(process.env.NODE_ENV !== 'production' && url.hostname === 'localhost')) {
    console.error('Carrier tracking provider URL must use HTTPS.');
    return { configured: true as const, events: null };
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ carrier, trackingNumber }),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
      cache: 'no-store',
      redirect: 'error',
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      console.error(`Carrier tracking provider returned HTTP ${response.status}.`);
      return { configured: true as const, events: null };
    }
    const contentLength = Number(response.headers.get('content-length') ?? 0);
    if (contentLength > RESPONSE_LIMIT_BYTES) {
      await response.body?.cancel().catch(() => undefined);
      console.error('Carrier tracking provider response exceeded the size limit.');
      return { configured: true as const, events: null };
    }
    const body = await response.text();
    if (Buffer.byteLength(body, 'utf8') > RESPONSE_LIMIT_BYTES) {
      console.error('Carrier tracking provider response exceeded the size limit.');
      return { configured: true as const, events: null };
    }
    const parsed = carrierResponseSchema.safeParse(JSON.parse(body));
    if (!parsed.success) {
      console.error('Carrier tracking provider returned an invalid event payload.');
      return { configured: true as const, events: null };
    }
    return { configured: true as const, events: parsed.data.events };
  } catch (error) {
    console.error(`Carrier tracking provider request failed (${error instanceof Error ? error.name : 'unknown error'}).`);
    return { configured: true as const, events: null };
  }
}

export async function getTracking({
  lookup,
  contact,
  ip,
}: {
  lookup: string;
  contact?: string;
  ip: string;
}) {
  const query = lookup.trim();
  if (query.length < 3 || query.length > 100) {
    throw new TrackingLookupError('주문번호 또는 운송장번호를 확인해 주세요.', 400);
  }
  try {
    await rateLimit('tracking-ip', ip, 30, 10 * 60 * 1000);
  } catch (error) {
    if (error instanceof Error && error.message === '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.') {
      throw new TrackingLookupError(error.message, 429);
    }
    throw new TrackingLookupError('배송 정보를 조회할 수 없습니다. 잠시 후 다시 시도해 주세요.', 503);
  }

  const session = await auth();
  const order = await db.order.findFirst({
    where: {
      OR: [
        { id: query },
        { shipment: { is: { trackingNumber: query } } },
      ],
    },
    include: {
      user: { select: { id: true, email: true, phone: true } },
      items: {
        select: {
          id: true,
          name: true,
          label: true,
          quantity: true,
          variant: { select: { product: { select: { image: true } } } },
        },
      },
      shipment: {
        include: { events: { orderBy: { occurredAt: 'desc' }, take: 50 } },
      },
    },
  });
  if (!order) throw new TrackingLookupError('주문 또는 배송 정보를 찾을 수 없습니다.', 404);

  if (session?.user?.id) {
    if (order.userId !== session.user.id) {
      throw new TrackingLookupError('주문 또는 배송 정보를 찾을 수 없습니다.', 404);
    }
  } else {
    const provided = contact?.trim() ?? '';
    const emailMatches = order.user.email && provided.includes('@')
      && order.user.email.toLowerCase() === provided.toLowerCase();
    const phoneMatches = order.user.phone && normalizePhone(order.user.phone) === normalizePhone(provided);
    if (!emailMatches && !phoneMatches) {
      throw new TrackingLookupError('주문 또는 배송 정보를 찾을 수 없습니다.', 404);
    }
  }

  const shipment = order.shipment;
  const now = Date.now();
  const cached = shipment?.lastTrackedAt
    && now - shipment.lastTrackedAt.getTime() < CACHE_TTL_MS;
  let liveTracking = false;
  let delayed = false;
  let lastCheckedAt = shipment?.lastTrackedAt ?? null;
  let persistedEvents = shipment?.events ?? [];

  if (shipment && !cached) {
    const response = await fetchCarrierEvents(shipment.carrier, shipment.trackingNumber);
    if (response.events) {
      const events = response.events;
      lastCheckedAt = new Date();
      await db.$transaction(async (tx) => {
        for (const event of events) {
          await tx.shipmentTrackingEvent.upsert({
            where: { eventKey: hashEvent(shipment.id, event) },
            create: {
              shipmentId: shipment.id,
              eventKey: hashEvent(shipment.id, event),
              status: event.status,
              location: event.location || null,
              description: event.description,
              occurredAt: new Date(event.occurredAt),
              source: 'CARRIER_API',
            },
            update: {},
          });
        }
        const latest = [...events].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))[0];
        await tx.shipment.update({
          where: { id: shipment.id },
          data: {
            lastTrackedAt: lastCheckedAt,
            trackingErrorAt: null,
            ...(latest ? {
              trackingStatus: latest.status,
              ...(latest.status === 'DELIVERED' ? { deliveredAt: new Date(latest.occurredAt) } : {}),
            } : {}),
          },
        });
        if (latest?.status === 'DELIVERED') {
          await tx.order.updateMany({
            where: { id: order.id, status: 'SHIPPING' },
            data: { status: 'DELIVERED' },
          });
        }
      });
      liveTracking = response.configured;
      persistedEvents = await db.shipmentTrackingEvent.findMany({
        where: { shipmentId: shipment.id },
        orderBy: { occurredAt: 'desc' },
        take: 50,
      });
    } else if (response.configured) {
      delayed = true;
      lastCheckedAt = new Date();
      await db.shipment.update({
        where: { id: shipment.id },
        data: { lastTrackedAt: lastCheckedAt, trackingErrorAt: lastCheckedAt },
      });
    }
  } else if (shipment && cached) {
    delayed = Boolean(shipment.trackingErrorAt);
    liveTracking = Boolean(process.env.CARRIER_TRACKING_API_URL && process.env.CARRIER_TRACKING_API_TOKEN) && !delayed;
  }

  let currentStatus = shipment
    ? trackingStatusSchema.parse(shipment.trackingStatus)
    : 'PREPARING';
  if (order.status === 'DELIVERED') currentStatus = 'DELIVERED';
  else if (order.status === 'SHIPPING' && currentStatus === 'PREPARING') currentStatus = 'PICKED_UP';
  if (persistedEvents.length) {
    const latestEvent = persistedEvents[0];
    if (latestEvent.occurredAt.getTime() >= (shipment?.shippedAt?.getTime() ?? 0)) {
      currentStatus = trackingStatusSchema.parse(latestEvent.status);
    }
  }
  if (shipment?.deliveredAt) currentStatus = 'DELIVERED';

  const timeline = persistedEvents.length
    ? persistedEvents.map((event) => ({
      status: event.status,
      label: statusLabels[event.status],
      description: event.description,
      location: event.location,
      occurredAt: event.occurredAt.toISOString(),
    }))
    : localEvents(order).map((event) => ({
      status: event.status,
      label: statusLabels[event.status],
      description: event.description,
      location: event.location,
      occurredAt: event.occurredAt.toISOString(),
    }));

  const lastUpdatedAt = timeline[0]?.occurredAt ?? null;
  const message = !shipment
    ? '결제 확인 후 상품 준비가 시작됩니다.'
    : delayed
      ? '실시간 배송조회가 지연되고 있어요. 마지막으로 확인된 배송 정보를 보여드립니다.'
      : liveTracking
        ? '택배사 배송정보를 확인했습니다.'
        : '실시간 택배사 조회가 설정되지 않아 저장된 배송정보를 보여드립니다.';

  return {
    orderId: order.id,
    orderStatus: order.status,
    currentStatus,
    currentLabel: statusLabels[currentStatus],
    estimatedRegion: destinationRegion(order.address),
    carrier: shipment?.carrier ?? null,
    trackingNumber: shipment?.trackingNumber ?? null,
    liveTracking,
    delayed,
    message,
    lastUpdatedAt,
    lastCheckedAt: lastCheckedAt?.toISOString() ?? null,
    items: order.items.map((item) => ({
      name: item.name,
      option: item.label,
      quantity: item.quantity,
      image: item.variant.product.image,
    })),
    timeline,
  };
}
