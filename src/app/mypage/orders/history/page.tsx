import Link from 'next/link';
import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { won } from '@/lib/catalog';
import { BackButton } from '@/components/back-button';

export const dynamic = 'force-dynamic';

const statusLabels: Record<string, string> = { CANCELLED: '주문 취소', REFUNDED: '환불 완료' };

export default async function OrderHistoryPage() {
  const user = await pageUser();
  const orders = await db.order.findMany({
    where: { userId: user.id, status: { in: ['CANCELLED', 'REFUNDED'] } },
    include: { items: true },
    orderBy: { createdAt: 'desc' },
  });

  return <>
    <BackButton fallbackHref="/mypage" />
    <h1>취소 / 반품 / 교환 / 환불 내역</h1>
    <p className="notice">주문 취소와 환불 이력을 표시합니다. 반품·교환 신청은 현재 1:1 문의로 접수해 주세요.</p>
    {orders.length === 0 && <p className="panel">취소·환불된 주문이 없습니다.</p>}
    {orders.map(order => <article className="panel" key={order.id}>
      <p className="muted">{order.createdAt.toLocaleDateString('ko-KR')} · {order.id}</p>
      <h2>{statusLabels[order.status]} · {won(order.amount)}</h2>
      {order.items.map(item => <p key={item.id}>{item.name} / {item.label} × {item.quantity}</p>)}
    </article>)}
    <Link className="button button-secondary" href="/mypage/inquiries?mode=contact">취소·반품·교환 문의하기</Link>
  </>;
}
