import Link from 'next/link';
import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { won } from '@/lib/catalog';
const statuses: Record<string, string> = { PENDING: '결제 대기', CONFIRMING: '승인 확인', PAID: '배송 준비', SHIPPING: '배송 중', DELIVERED: '배송 완료', CANCELLED: '취소', REFUNDED: '환불' };
export default async function Page() {
  const operator = await pageUser(true);
  const [orders, customers, products, revenue, recent, shipping, confirming, inquiries, questions, stock] = await Promise.all([
    db.order.count(), db.user.count({ where: { role: 'CUSTOMER' } }), db.product.count(),
    db.order.aggregate({ where: { status: { in: ['PAID', 'SHIPPING', 'DELIVERED'] } }, _sum: { amount: true } }),
    db.order.findMany({ take: 8, orderBy: { createdAt: 'desc' }, include: { user: { select: { name: true } }, items: true } }),
    db.order.count({ where: { status: 'PAID' } }), db.order.count({ where: { status: 'CONFIRMING' } }),
    db.inquiry.count({ where: { answer: null } }), db.question.count({ where: { answer: null } }),
    db.variant.findMany({ where: { active: true, product: { active: true }, OR: [{ inventory: { stock: { lte: 5 } } }, { inventory: null }] }, include: { inventory: true, product: { select: { name: true } } }, take: 6, orderBy: { sku: 'asc' } }),
  ]);
  return <>
    <div className="admin-heading"><div><p className="eyebrow">STORE OVERVIEW</p><h1>운영 대시보드</h1><p className="muted">판매 현황과 처리할 업무를 한눈에 확인하세요.</p></div><Link className="button" href="/admin/products">{operator.role === 'ADMIN' ? '+ 상품 등록' : '상품 변경 요청'}</Link></div>
    <div className="admin-stats">{(operator.role === 'ADMIN'
      ? [['누적 결제 매출', won(revenue._sum.amount ?? 0), '/admin/orders'], ['전체 주문', `${orders}건`, '/admin/orders'], ['회원 수', `${customers}명`, '/admin/customers'], ['등록 상품', `${products}개`, '/admin/products']]
      : [['전체 주문', `${orders}건`, '/admin/orders'], ['배송 준비', `${shipping}건`, '/admin/shipping'], ['미답변 문의', `${inquiries + questions}건`, '/admin/support'], ['등록 상품', `${products}개`, '/admin/products']]
    ).map(([label, value, href]) => <Link className="admin-stat" href={href} key={label}><span>{label}</span><strong>{value}</strong></Link>)}</div>
    <section className="admin-card"><h2>처리할 업무</h2><div className="admin-task-grid">{[['배송 준비', shipping, '/admin/orders'], ['미답변 문의', inquiries + questions, '/admin/support'], ['결제 승인 확인', confirming, '/admin/orders']].map(([label, count, href]) => <Link href={String(href)} key={label}><span>{label}</span><strong>{count}건 →</strong></Link>)}</div></section>
    <section className="admin-card"><div className="section-heading"><h2>최근 주문</h2><Link href="/admin/orders">전체 주문 보기 →</Link></div>{recent.length ? <div className="table-wrap"><table><thead><tr><th>주문번호 / 일시</th><th>고객</th><th>상품</th><th>금액</th><th>상태</th></tr></thead><tbody>{recent.map(o => <tr key={o.id}><td><Link href="/admin/orders">{o.id}</Link><small className="admin-date">{o.createdAt.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}</small></td><td>{o.user.name}</td><td>{o.items[0]?.name ?? '상품 없음'}{o.items.length > 1 ? ` 외 ${o.items.length - 1}종` : ''}</td><td>{won(o.amount)}</td><td><span className="admin-status">{statuses[o.status]}</span></td></tr>)}</tbody></table></div> : <p className="admin-empty">아직 접수된 주문이 없습니다.</p>}</section>
    <section className="admin-card"><div className="section-heading"><h2>재고 부족 상품</h2><Link href="/admin/inventory">재고 관리 →</Link></div><p className="muted">판매 중인 옵션 중 재고가 5개 이하인 상품을 최대 6개 표시합니다.</p>{stock.length ? stock.map(v => <div className="row" key={v.id}><div><strong>{v.product.name}</strong><p className="muted">{v.label} · {v.sku}</p></div><span className="admin-status">{v.inventory?.stock ?? 0}개 남음</span></div>) : <p className="admin-empty">재고가 부족한 판매 상품이 없습니다.</p>}</section>
    {confirming > 0 && <p className="notice">승인 확인 중인 주문은 주문 관리에서 PG 조회 결과를 확인하고 처리하세요.</p>}
    <p className="muted">누적 결제 매출은 결제 완료·배송 중·배송 완료 주문 기준이며 배송비를 포함합니다.</p>
  </>;
}
