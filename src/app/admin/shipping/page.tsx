import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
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

export default async function ShippingPage() {
  await pageUser(true);
  const shipments = await db.shipment.findMany({
    include: {
      order: { select: { id: true, status: true, recipient: true, phone: true, postalCode: true, address: true } },
      events: { orderBy: { occurredAt: 'desc' }, take: 3 },
    },
    orderBy: { shippedAt: 'desc' },
  });
  return <>
    <h1>배송 현황</h1>
    {!shipments.length && <p>등록된 배송 정보가 없습니다.</p>}
    {shipments.map(shipment => <article className="panel" key={shipment.id}>
      <h2>{shipment.trackingStatus} · {shipment.order.status}</h2>
      <p>주문 {shipment.order.id} · {shipment.order.recipient} · {shipment.order.phone}</p>
      <p>{shipment.order.postalCode} {shipment.order.address}</p>
      <p>{shipment.carrier} · 송장 {shipment.trackingNumber}</p>
      <ul>{shipment.events.map(event => <li key={event.id}>{event.occurredAt.toLocaleString('ko-KR')} · {event.description} {event.location ?? ''}</li>)}</ul>
      <ActionForm endpoint="/api/admin/shipment" hidden={{ orderId: shipment.order.id }} fields={[
        { name: 'carrier', label: '택배사', value: shipment.carrier },
        { name: 'trackingNumber', label: '송장번호', value: shipment.trackingNumber },
        { name: 'trackingStatus', label: '배송 상태', value: shipment.trackingStatus, options: trackingStatusOptions },
      ]} label="배송 상태 저장" />
    </article>)}
  </>;
}
