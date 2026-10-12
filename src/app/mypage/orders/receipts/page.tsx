import Link from 'next/link';
import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { won } from '@/lib/catalog';
import { BackButton } from '@/components/back-button';

export const dynamic = 'force-dynamic';

export default async function ReceiptsPage() {
  const user = await pageUser();
  const orders = await db.order.findMany({
    where: { userId: user.id, payment: { isNot: null } },
    include: { payment: true, items: true },
    orderBy: { createdAt: 'desc' },
  });

  return <>
    <BackButton fallbackHref="/mypage" />
    <h1>영수증 조회 / 출력</h1>
    <p className="muted">결제가 확인된 주문의 결제 내역을 조회하고 출력할 수 있습니다.</p>
    {orders.length === 0 && <p className="panel">조회할 결제 영수증이 없습니다.</p>}
    {orders.map(order => <article className="panel" key={order.id}>
      <p className="muted">{order.payment?.approvedAt.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })} · 주문번호 {order.id}</p>
      <h2>{won(order.amount)}</h2>
      <p>{order.payment?.method ?? '결제 정보 없음'} · {order.status === 'REFUNDED' ? '환불 완료' : '결제 완료'}</p>
      <Link className="button" href={`/mypage/orders/${encodeURIComponent(order.id)}/receipt`}>영수증 보기 / 출력</Link>
    </article>)}
  </>;
}
