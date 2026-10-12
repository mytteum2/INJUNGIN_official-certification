import { notFound } from 'next/navigation';
import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { PayButton } from '@/components/payment';
import { won } from '@/lib/catalog';
import { ActionForm } from '@/components/action-form';
export const dynamic = 'force-dynamic';
export default async function Page({ params }: {
    params: Promise<{
        id: string;
    }>;
}) { const user = await pageUser(); const { id } = await params; const order = await db.order.findFirst({ where: { id, userId: user.id }, include: { items: true } }); if (!order)
    notFound(); return <><h1>주문 결제</h1><p>주문번호 {order.id}</p><h2>{won(order.amount)}</h2><p>상태: {order.status}</p><p>배송지: {order.recipient} · {order.address}</p><p>결제 기한: {order.expiresAt.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}</p>{order.status === 'PENDING' && order.expiresAt > new Date() ? <PayButton orderId={order.id} amount={order.amount} userId={user.id} orderName={order.items[0].name + (order.items.length > 1 ? ' 외 ' + (order.items.length - 1) + '건' : '')}/> : <p>주문내역에서 결제 상태를 확인해 주세요.</p>}{order.status === 'PENDING' && <ActionForm endpoint="/api/shop/cancel" hidden={{ id }} fields={[]} label="주문 취소 및 재고 반환" redirect="/mypage/orders"/>}</>; }
