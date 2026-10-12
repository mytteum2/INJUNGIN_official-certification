import Link from 'next/link';
import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { BackButton } from '@/components/back-button';

export const dynamic = 'force-dynamic';

export default async function ReviewsPage() {
  const user = await pageUser();
  const reviews = await db.review.findMany({
    where: { userId: user.id },
    include: { product: { select: { name: true, slug: true } } },
    orderBy: { createdAt: 'desc' },
  });

  return <>
    <BackButton fallbackHref="/mypage" />
    <h1>리뷰관리</h1>
    {reviews.length === 0 && <p className="panel">작성한 리뷰가 없습니다. 구매한 상품의 상세 페이지에서 리뷰를 작성할 수 있습니다.</p>}
    {reviews.map(review => <article className="panel" key={review.id}>
      <Link href={`/products/${review.product.slug}`}><h2>{review.product.name}</h2></Link>
      <p aria-label={`${review.rating}점`}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</p>
      <p>{review.content}</p>
      {review.hidden && <p className="muted">현재 비공개 처리된 리뷰입니다.</p>}
      <p className="muted">{review.createdAt.toLocaleDateString('ko-KR')}</p>
    </article>)}
  </>;
}
