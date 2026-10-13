import type { Metadata } from 'next';
import { auth } from '@/auth';
import { TrackingExperience, type TrackingData } from '@/components/tracking-experience';
import { getTracking, TrackingLookupError } from '@/lib/tracking-service';
import { headers } from 'next/headers';
import { BackButton } from '@/components/back-button';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '내 상품 오는 길',
  description: '제주에서 출발한 주문 상품의 배송 여정과 배송 이력을 확인하세요.',
};

function demoTrackingData() {
  const now = Date.now();
  const hoursAgo = (hours: number) => new Date(now - hours * 60 * 60 * 1000).toISOString();
  return {
    orderId: 'DEMO-ORDER-20261007',
    demo: true,
    orderStatus: 'SHIPPING',
    currentStatus: 'IN_TRANSIT_SEA' as const,
    currentLabel: '바닷길을 건너는 중',
    estimatedRegion: '서울',
    carrier: '택배사 예시',
    trackingNumber: 'DEMO-1234567890',
    liveTracking: false,
    delayed: false,
    message: '시연용 예시 데이터입니다. 실제 배송조회 정보가 아닙니다.',
    lastUpdatedAt: hoursAgo(1),
    lastCheckedAt: hoursAgo(1),
    items: [{
      name: '제주 귤잼 선물세트',
      option: '3병 구성',
      quantity: 1,
      image: '/images/products/mandarin-jam.webp',
    }],
    timeline: [
      { status: 'IN_TRANSIT_SEA' as const, label: '바닷길 이동', description: '제주에서 출발해 바닷길을 건너고 있어요.', location: '제주항 출발', occurredAt: hoursAgo(1) },
      { status: 'LEFT_JEJU' as const, label: '제주 출발', description: '상품이 제주 물류센터에서 출발했습니다.', location: '제주 물류센터', occurredAt: hoursAgo(3) },
      { status: 'PICKED_UP' as const, label: '택배사 집하 완료', description: '택배사에서 상품을 인계받았습니다.', location: '제주 물류센터', occurredAt: hoursAgo(6) },
      { status: 'PREPARING' as const, label: '상품 준비 중', description: '주문이 확인되었습니다.', location: null, occurredAt: hoursAgo(9) },
    ],
  };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ query?: string; demo?: string }>;
}) {
  const [{ query = '', demo }, session] = await Promise.all([searchParams, auth()]);
  const initialQuery = query.slice(0, 100);
  let initialData: TrackingData | null = demo === '1' ? demoTrackingData() : null;
  let initialError = '';
  if (!initialData && initialQuery && session?.user?.id) {
    const requestHeaders = await headers();
    const ip = requestHeaders.get('x-real-ip')
      ?? requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim()
      ?? 'unknown';
    try {
      initialData = await getTracking({ lookup: initialQuery, ip });
    } catch (error) {
      initialError = error instanceof TrackingLookupError
        ? error.message
        : '배송 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
    }
  }
  return <>
  <BackButton />
  <TrackingExperience
    key={demo === '1' ? 'demo' : `lookup-${initialQuery}`}
    initialQuery={initialQuery}
    canAutoLookup={Boolean(session?.user?.id)}
    initialData={initialData}
    initialError={initialError}
  />
  </>;
}
