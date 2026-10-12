import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { ActionForm } from '@/components/action-form';
export default async function Page() { await pageUser('ADMIN'); const reviews = await db.review.findMany({ include: { product: true, user: { select: { email: true, phone: true } } }, orderBy: { createdAt: 'desc' } }); return <><h1>리뷰 관리</h1>{reviews.map(r => <article key={r.id} className="panel"><h3>{r.product.name} · {r.rating}점</h3><p>{r.user.email ?? r.user.phone ?? '—'} · {r.content}</p><p>{r.hidden ? '숨김' : '공개'}</p><ActionForm endpoint="/api/admin/review" hidden={{ id: r.id, hidden: !r.hidden }} fields={[]} label={r.hidden ? '공개하기' : '숨기기'}/></article>)}</>; }
