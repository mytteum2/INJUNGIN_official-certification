"use client";

import Link from 'next/link';
import Image from 'next/image';
import { useCallback, useState } from 'react';

const stages = [
  { id: 'PREPARING', label: '상품 준비' },
  { id: 'PICKED_UP', label: '택배사 집하' },
  { id: 'LEFT_JEJU', label: '제주 출발' },
  { id: 'IN_TRANSIT_SEA', label: '바닷길 이동' },
  { id: 'ARRIVED_MAINLAND', label: '육지 도착' },
  { id: 'HUB_PROCESSING', label: '지역 터미널' },
  { id: 'OUT_FOR_DELIVERY', label: '배송 출발' },
  { id: 'DELIVERED', label: '배송 완료' },
] as const;

type TrackingStatus = (typeof stages)[number]['id'];
export type TrackingData = {
  orderId: string;
  demo?: boolean;
  orderStatus: string;
  currentStatus: TrackingStatus;
  currentLabel: string;
  estimatedRegion: string;
  carrier: string | null;
  trackingNumber: string | null;
  liveTracking: boolean;
  delayed: boolean;
  message: string;
  lastUpdatedAt: string | null;
  lastCheckedAt: string | null;
  items: { name: string; option: string; quantity: number; image: string }[];
  timeline: {
    status: TrackingStatus;
    label: string;
    description: string;
    location: string | null;
    occurredAt: string;
  }[];
};

const routeStart = { x: 152, y: 320 };
const routeEnd = { x: 560, y: 142 };
const routeControl1 = { x: 240, y: 218 };
const routeControl2 = { x: 420, y: 133 };

function routePoint(progress: number) {
  const t = progress;
  const inverse = 1 - t;
  return {
    x: inverse ** 3 * routeStart.x
      + 3 * inverse ** 2 * t * routeControl1.x
      + 3 * inverse * t ** 2 * routeControl2.x
      + t ** 3 * routeEnd.x,
    y: inverse ** 3 * routeStart.y
      + 3 * inverse ** 2 * t * routeControl1.y
      + 3 * inverse * t ** 2 * routeControl2.y
      + t ** 3 * routeEnd.y,
  };
}

function stageProgress(status: TrackingStatus) {
  const index = stages.findIndex((stage) => stage.id === status);
  return Math.max(0, index) / (stages.length - 1);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('ko-KR', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value));
}

function JourneyMap({ data }: { data: TrackingData }) {
  const progress = stageProgress(data.currentStatus);
  const marker = routePoint(progress);
  const primaryImage = data.items[0]?.image;

  return (
    <div className={`journey-map journey-map--${data.currentStatus.toLowerCase()}`} role="img" aria-label={`제주에서 ${data.estimatedRegion}으로 배송 중, 현재 ${data.currentLabel}`}>
      <svg className="journey-map-art" viewBox="0 0 720 400" aria-hidden="true">
        <defs>
          <linearGradient id="journey-sea" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#eff9fa" />
            <stop offset="1" stopColor="#d8eff0" />
          </linearGradient>
          <clipPath id="journey-package-clip">
            <circle cx="0" cy="0" r="26" />
          </clipPath>
        </defs>
        <rect width="720" height="400" rx="22" fill="url(#journey-sea)" />
        <path d="M296 0h424v232c-47 4-70-21-113-14-34 5-57-17-90-9-35 9-57-7-81-31-23-22-50-22-79-36-25-12-35-38-61-49z" fill="#f7f6ee" />
        <path d="M460 37c22 9 34 29 45 52 8 17 24 23 25 39 1 15-11 29-21 40-11 13-13 31-27 39-11 6-25-5-30-18-5-15 2-29 1-44-2-18-20-29-19-45 2-21 6-57 26-63z" fill="#e9eddf" />
        <path d="M459 168c8 5 10 12 5 20-5 9-15 14-20 22-8 13-4 29-11 41-6 11-21 19-31 14-11-5-11-22-7-34 4-13 15-22 20-34 8-17 26-40 44-29z" fill="#e9eddf" />
        <path d="M615 246c20 0 31 8 32 18 1 10-12 17-28 18-17 1-34-3-35-13-1-12 13-22 31-23z" fill="#e9eddf" />
        <path d="M147 329c16-11 38-11 54-3 12 6 17 18 9 28-10 13-37 18-56 9-17-8-23-23-7-34z" fill="#99bf86" />
        <path d="M155 339c9-5 22-7 33-4" fill="none" stroke="#739f67" strokeWidth="3" strokeLinecap="round" />
        <path d="M152 320C240 218 420 133 560 142" className="journey-route-base" fill="none" stroke="#a8d7d8" strokeWidth="5" strokeLinecap="round" />
        <path d="M152 320C240 218 420 133 560 142" className="journey-route-progress" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - progress * 100} fill="none" stroke="#ff9900" strokeWidth="5" strokeLinecap="round" />
        <circle cx="152" cy="320" r="7" fill="#ff9900" />
        <circle cx="560" cy="142" r="7" fill="#ff9900" />
        <text x="126" y="378" className="journey-map-label">제주</text>
        <text x="535" y="112" className="journey-map-label">{data.estimatedRegion}</text>
        <g transform={`translate(${marker.x} ${marker.y})`} className="journey-package-marker">
          <circle r="34" fill="#ffffff" opacity=".76" className="journey-marker-pulse" />
          <circle r="30" fill="#ffffff" stroke="#ff9900" strokeWidth="3" />
          {primaryImage
            ? <image href={primaryImage} x="-26" y="-26" width="52" height="52" preserveAspectRatio="xMidYMid slice" clipPath="url(#journey-package-clip)" />
            : <text x="0" y="9" textAnchor="middle" fontSize="25">📦</text>}
          {data.items.length > 1 && <g><circle cx="23" cy="23" r="13" fill="#ff9900" /><text x="23" y="27" textAnchor="middle" fill="#25362d" fontSize="10" fontWeight="700">+{data.items.length - 1}</text></g>}
        </g>
      </svg>
      <div className="journey-map-callout">
        <span aria-hidden="true">📦</span>
        <div><strong>{data.currentLabel}</strong><small>{data.currentStatus === 'DELIVERED' ? '제주에서 온 마음이 도착했어요.' : `${data.estimatedRegion} 고객님께 가는 중이에요.`}</small></div>
      </div>
      <span className="journey-map-caption">제주에서 출발해 고객님께 가는 여정</span>
    </div>
  );
}

export function TrackingExperience({
  initialQuery,
  canAutoLookup,
  initialData = null,
  initialError = '',
}: {
  initialQuery: string;
  canAutoLookup: boolean;
  initialData?: TrackingData | null;
  initialError?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [contact, setContact] = useState('');
  const [data, setData] = useState<TrackingData | null>(initialData);
  const [error, setError] = useState(initialError);
  const [loading, setLoading] = useState(false);

  const lookup = useCallback(async (search: string, guestContact: string) => {
    if (!search.trim()) {
      setError('주문번호 또는 운송장번호를 입력해 주세요.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ query: search.trim() });
      if (guestContact.trim()) params.set('contact', guestContact.trim());
      const response = await fetch('/api/tracking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: params.get('query'), contact: params.get('contact') || undefined }),
        cache: 'no-store',
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '배송 정보를 불러오지 못했습니다.');
      setData(result as TrackingData);
    } catch (cause) {
      setData(null);
      setError(cause instanceof Error ? cause.message : '배송 정보를 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, []);

  const currentIndex = data ? stages.findIndex((stage) => stage.id === data.currentStatus) : -1;
  const allStagesComplete = data?.currentStatus === 'DELIVERED';

  return (
    <div className="tracking-page">
      <header className="tracking-intro">
        <p className="eyebrow">FROM JEJU, WITH CARE</p>
        <h1>내 상품 오는 길</h1>
        <p>제주에서 정성껏 출발한 상품이 어디쯤 왔는지 확인해 보세요.</p>
      </header>
      <form className="tracking-lookup" onSubmit={(event) => {
        event.preventDefault();
        void lookup(query, contact);
      }}>
        <label>주문번호 또는 운송장번호
          <input value={query} onChange={(event) => setQuery(event.target.value)} autoComplete="off" required placeholder="주문번호 / 운송장번호" />
        </label>
        <label>비회원 조회용 연락처 <span>(주문 시 등록한 이메일 또는 휴대폰)</span>
          <input value={contact} onChange={(event) => setContact(event.target.value)} autoComplete="email" placeholder="이메일 또는 휴대폰 번호" />
        </label>
        <button type="submit" disabled={loading}>{loading ? '배송 정보를 확인하고 있어요…' : data ? '다시 조회하기' : '배송 여정 조회하기'}</button>
      </form>
      {!canAutoLookup && <p className="tracking-hint">비회원은 주문 시 등록한 이메일 또는 휴대폰 번호를 함께 입력해 주세요.</p>}
      {!data && <p className="tracking-hint"><Link href="/tracking?demo=1">배송 여정 예시 보기 →</Link></p>}
      {loading && <p className="tracking-feedback" role="status">제주에서 고객님께 오는 여정을 확인하고 있어요.</p>}
      {error && <p className="tracking-error" role="alert">{error}</p>}

      {data && <>
        <section className="tracking-order-card" aria-labelledby="tracking-order-title">
          <div className="tracking-order-heading">
            <div><p className="eyebrow">ORDER {data.orderId}</p><h2 id="tracking-order-title">{data.currentLabel}</h2></div>
            <span className={`tracking-live-badge${data.liveTracking ? ' is-live' : ''}`}>{data.demo ? '시연 데이터' : data.delayed ? '실시간 조회 지연' : data.liveTracking ? '택배사 실시간 조회' : '저장된 배송정보'}</span>
          </div>
          <div className="tracking-items">
            {data.items.map((item, index) => <div className="tracking-item" key={`${item.name}-${index}`}>
              {item.image
                ? <Image src={item.image} alt="" width={64} height={64} unoptimized />
                : <span className="tracking-item-fallback" aria-hidden="true">📦</span>}
              <div><strong>{item.name}</strong><span>{item.option} · {item.quantity}개</span></div>
            </div>)}
          </div>
          <div className="tracking-shipment-info">
            <span>택배사 <strong>{data.carrier ?? '출고 준비 중'}</strong></span>
            <span>운송장 <strong>{data.trackingNumber ?? '아직 등록되지 않았어요'}</strong></span>
            <span>도착 지역 <strong>{data.estimatedRegion}</strong></span>
          </div>
          <p className={`tracking-message${data.delayed ? ' is-delayed' : ''}`} role="status">{data.message}</p>
          {data.lastCheckedAt && <p className="tracking-updated">택배사 조회 시각 · {formatDate(data.lastCheckedAt)}</p>}
          {data.lastUpdatedAt && <p className="tracking-updated">마지막 배송 이력 · {formatDate(data.lastUpdatedAt)}</p>}
        </section>

        <section className="tracking-journey" aria-labelledby="journey-title">
          <div className="tracking-section-heading"><div><p className="eyebrow">JEJU TO YOUR HOME</p><h2 id="journey-title">제주에서 고객님께</h2></div><span>{data.currentStatus === 'DELIVERED' ? '여정 완료' : '배송 여정'}</span></div>
          <JourneyMap data={data} />
          <ol className="tracking-stages" aria-label="배송 단계">
            {stages.map((stage, index) => {
              const complete = allStagesComplete || index < currentIndex;
              const current = index === currentIndex && !allStagesComplete;
              return <li className={complete ? 'is-complete' : current ? 'is-current' : ''} key={stage.id} aria-current={current ? 'step' : undefined}>
                <span className="tracking-stage-icon">{complete ? '✓' : index === 0 ? '□' : '·'}</span>
                <span>{stage.label}</span>
              </li>;
            })}
          </ol>
        </section>

        <section className="tracking-timeline" aria-labelledby="timeline-title">
          <div className="tracking-section-heading"><div><p className="eyebrow">TRACKING HISTORY</p><h2 id="timeline-title">배송 이력</h2></div></div>
          {data.timeline.length
            ? <ol className="tracking-events">{data.timeline.map((event, index) => <li className={index === 0 ? 'is-latest' : ''} key={`${event.occurredAt}-${event.status}-${index}`}>
              <span className="tracking-event-dot" />
              <div><div className="tracking-event-heading"><strong>{event.label}</strong><time dateTime={event.occurredAt}>{formatDate(event.occurredAt)}</time></div><p>{event.description}</p>{event.location && <small>{event.location}</small>}</div>
            </li>)}</ol>
            : <p className="tracking-empty">아직 등록된 배송 이력이 없습니다. 택배사에 인계되면 여정이 시작됩니다.</p>}
        </section>
      </>}
      <div className="tracking-ctas">
        <Link className="button" href="/mypage/orders">주문내역 보기</Link>
        <Link className="tracking-secondary-link" href="/mypage/inquiries">고객센터 문의하기</Link>
      </div>
    </div>
  );
}
