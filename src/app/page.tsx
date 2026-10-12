import Image from 'next/image';
import Link from 'next/link';
import { getProducts, getCategories, popularProducts } from '@/lib/catalog';
import { ProductGrid } from '@/components/catalog-view';
import { db } from '@/lib/db';
export const dynamic = 'force-dynamic';
export default async function HomePage() {
    const [products, categories] = await Promise.all([getProducts(), getCategories()]);
    const popular = await popularProducts(products);
    const reviews = process.env.DATABASE_URL ? await db.review.findMany({ where: { hidden: false }, include: { product: true }, orderBy: { createdAt: 'desc' }, take: 3 }) : [];
    return <>
 {!process.env.DATABASE_URL && <p className="notice">상품 미리보기입니다. DB와 결제 설정이 완료되면 구매할 수 있습니다.</p>}
 <section className="hero"><div><span className="eyebrow">HEY PP · FRESH FROM JEJU</span><h1>제주의 좋은 맛을<br />당신의 식탁에.</h1><p>바람과 햇살이 키운 제철 먹거리부터<br />정성을 담은 잼과 선물까지, 헤이피피에서 만나보세요.</p><Link className="button" href="/products">제주의 맛 둘러보기 →</Link></div><div className="hero-art"><Image src="/images/products/jeju-jams.webp" alt="제주 귤잼, 당근잼, 딸기잼과 단호박잼 모음" width={640} height={560} sizes="(max-width: 800px) 100vw, 50vw" priority/></div></section>
 <div className="trust-strip"><div>🌿 제주 원산지 확인</div><div>📦 산지 직송 지향</div><div>🎁 정성을 담은 선물</div></div>
 <section className="media-story" aria-labelledby="peanut-story-heading"><div className="media-story-copy"><span className="eyebrow">A TASTE OF JEJU</span><h2 id="peanut-story-heading">한 스푼으로 만나는<br />제주의 맛</h2><p>빵 위에 듬뿍, 일상에 고소함을 더해보세요.<br />땅콩버터를 즐기는 순간을 영상으로 만나보세요.</p><Link className="button" href="/products/peanut-butter">땅콩버터 살펴보기 →</Link></div><div className="media-story-video"><video controls playsInline preload="metadata" poster="/images/products/peanut-story.webp" aria-label="제주 땅콩버터 소개 영상"><source src="/videos/peanut-butter.mp4" type="video/mp4"/>동영상을 지원하는 브라우저에서 재생해 주세요. <a href="/videos/peanut-butter.mp4">영상 다운로드</a></video></div></section>
 <section className="section"><div className="section-heading"><h2>인기 상품</h2><Link href="/products">전체 보기 →</Link></div><ProductGrid products={popular.slice(0, 4)}/></section>
 <section className="section"><div className="section-heading"><h2>새롭게 만나는 제주</h2><Link href="/products?sort=newest">신상품 보기 →</Link></div><ProductGrid products={products.slice(0, 4)}/></section>
 {categories.map(c => <section key={c.slug} className="section"><div className="section-heading"><h2>{c.name}</h2><Link href={'/categories/' + c.slug}>더 보기 →</Link></div><ProductGrid products={products.filter(p => p.category.slug === c.slug).slice(0, 4)}/></section>)}
 <section className="section"><h2>함께 나누는 구매 후기</h2>{reviews.length ? reviews.map(r => <article className="panel" key={r.id}><strong>{r.product.name} · {'★'.repeat(r.rating)}</strong><p>{r.content}</p></article>) : <p className="panel soft">첫 구매 후기를 기다리고 있습니다. 구매 고객의 솔직한 리뷰를 이곳에 소개합니다.</p>}</section>
 <section className="section two-col"><div className="panel soft"><span className="eyebrow">OUR JEJU</span><h2>누가, 어디서 만들었는지</h2><p>좋은 먹거리의 시작은 투명한 정보입니다. 상품 상세에서 생산자, 원산지, 원재료와 보관 방법을 확인하세요.</p><Link href="/products">제주 상품 살펴보기 →</Link></div><div className="panel soft"><span className="eyebrow">BUSINESS PARTNER</span><h2>대량구매 · 기업 선물</h2><p>카페, 호텔, 기념품점부터 단체 선물까지. 필요한 상품과 수량을 남겨주시면 상담을 도와드립니다.</p><Link className="button" href="/mypage/inquiries">B2B 구매 문의</Link></div></section>
 </>;
}
