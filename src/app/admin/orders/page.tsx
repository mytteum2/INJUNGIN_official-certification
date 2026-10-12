import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { won } from '@/lib/catalog';
import { ActionForm } from '@/components/action-form';
const trackingStatusOptions = [
  { value: 'PREPARING', label: '상품 준비 중' },
  { value: 'PICKED_UP', label: '택배사 집하 완료' },
  { value: 'LEFT_JEJU', label: '제주 출발' },
  { value: 'IN_TRANSIT_SEA', label: '해상 이동 중' },
  { value: 'ARRIVED_MAINLAND', label: '육지 도착' },
  { value: 'HUB_PROCESSING', label: '허브·지역 터미널' },
  { value: 'OUT_FOR_DELIVERY', label: '배송 출발' },
  { value: 'DELIVERED', label: '배송 완료' },
];

export default async function Page() { const user = await pageUser(true); const orders = await db.order.findMany({ include: { items: true, user: { select: { email: true, phone: true } }, shipment: true, payment: true }, orderBy: { createdAt: 'desc' } }); return <><h1>주문현황</h1>{orders.map(o => <article className="panel" key={o.id}><h3>{o.status} · {won(o.amount)}</h3><p>{o.id} · {o.user.email ?? o.user.phone ?? '—'}</p><p>{o.recipient} · {o.phone} · {o.postalCode} · {o.address}</p>{o.deliveryRequest && <p>배송 요청사항: {o.deliveryRequest}</p>}{o.items.map(i => <p key={i.id}>{i.name} / {i.label} / {i.sku} × {i.quantity}</p>)}{o.payment && <p>결제: {o.payment.method} · {o.payment.approvedAt.toISOString()}</p>}{o.status === 'PENDING' && <ActionForm endpoint="/api/admin/cancel" hidden={{ id: o.id }} fields={[]} label="미결제 주문 취소·재고 반환"/>}{['PAID', 'SHIPPING', 'DELIVERED'].includes(o.status) && <ActionForm endpoint="/api/admin/shipment" hidden={{ orderId: o.id }} fields={[{ name: 'carrier', label: '택배사', value: o.shipment?.carrier }, { name: 'trackingNumber', label: '송장번호', value: o.shipment?.trackingNumber }, { name: 'trackingStatus', label: '배송 상태 수동 보정', value: o.shipment?.trackingStatus ?? 'PICKED_UP', options: trackingStatusOptions }]} label="배송 정보 · 상태 저장"/>}{o.status === 'CONFIRMING' && <><p className="notice">승인 결과 확인이 필요합니다. Toss 조회 결과로만 상태를 변경합니다.</p>{user.role === 'ADMIN' && <ActionForm endpoint="/api/admin/reconcile" hidden={{ id: o.id }} fields={[]} label="PG 조회 및 승인 결과 동기화"/>}</>}</article>)}</>; }
