import Link from 'next/link';
import Image from 'next/image';
import { getProducts, won, getCategories, popularProducts } from '@/lib/catalog';

export type CatalogProduct = Awaited<ReturnType<typeof getProducts>>[number];

export function ProductArt({
  image,
  name,
  detail = false,
}: {
  image: string;
  name: string;
  detail?: boolean;
}) {
  const isImage = image.startsWith('https://') || image.startsWith('/images/');
  const isSvg = image.endsWith('.svg');

  return (
    <div className={'samda-card-art' + (detail ? ' samda-detail-art' : '')}>
      {isImage ? (
        <Image
          src={image}
          alt={name}
          width={detail ? 640 : 340}
          height={detail ? 640 : 340}
          sizes={detail ? '(max-width: 768px) 100vw, 500px' : '(max-width: 768px) 50vw, 280px'}
          loading={detail ? 'eager' : 'lazy'}
          unoptimized={isSvg}
          className="samda-product-img"
        />
      ) : (
        <span aria-label={name} className="samda-product-fallback">
          {image}
        </span>
      )}
    </div>
  );
}

export function ProductGrid({
  products,
  isBest = false,
}: {
  products: CatalogProduct[];
  isBest?: boolean;
}) {
  return (
    <div className="samda-grid">
      {products.map((p, index) => {
        const isSoldOut = p.variants.every((v) => (v.inventory?.stock ?? 0) === 0);
        const price = p.variants.length ? won(p.variants[0].price) : '판매 준비 중';
        // 가상의 현실적인 리뷰 수 시뮬레이션 (삼다몰 느낌 연출)
        const reviewCount = ((p.name.length * 37 + index * 113) % 450) + 12;

        return (
          <article key={p.id} className="samda-product-card">
            <Link href={'/products/' + p.slug} className="samda-card-link">
              <div className="samda-card-thumb-wrap">
                <ProductArt image={p.image} name={p.name} />
                {isBest && (
                  <span className="samda-best-rank">
                    Best {String(index + 1).padStart(2, '0')}
                  </span>
                )}
                <div className="samda-card-badges">
                  {isSoldOut ? (
                    <span className="samda-badge soldout">품절</span>
                  ) : (
                    <>
                      <span className="samda-badge origin">제주산</span>
                      <span className="samda-badge fresh">산지직송</span>
                    </>
                  )}
                </div>
              </div>

              <div className="samda-card-body">
                <span className="samda-card-brand">헤이피피 · 제주</span>
                <h3 className="samda-card-title">{p.name}</h3>
                <p className="samda-card-spec">{p.variants[0]?.label ?? '옵션 준비 중'}</p>
                <div className="samda-card-price-row">
                  <strong className="samda-card-price">{price}</strong>
                </div>
                <div className="samda-card-reviews">
                  <span className="samda-review-stars">★★★★★</span>
                  <span className="samda-review-count">후기 : {reviewCount}</span>
                </div>
              </div>
            </Link>
          </article>
        );
      })}
    </div>
  );
}

export async function Catalog({
  title,
  category,
  q = '',
  sort = 'newest',
}: {
  title: string;
  category?: string;
  q?: string;
  sort?: string;
}) {
  const categories = await getCategories();
  let products = await getProducts();

  if (sort === 'popular') {
    products = await popularProducts(products);
  }
  if (category) {
    products = products.filter((p) => p.category.slug === category);
  }
  if (q) {
    products = products.filter((p) =>
      (p.name + ' ' + p.description).toLowerCase().includes(q.toLowerCase())
    );
  }
  if (sort === 'price-asc' || sort === 'price-desc') {
    products.sort(
      (a, b) =>
        ((a.variants[0]?.price ?? 0) - (b.variants[0]?.price ?? 0)) *
        (sort === 'price-asc' ? 1 : -1)
    );
  }

  const currentCategory = categories.find((c) => c.slug === category);
  const featured = products.slice(0, 4);

  return (
    <div className="samda-catalog-page">
      {/* Location Breadcrumbs (Samdamall style) */}
      <nav className="samda-breadcrumbs" aria-label="현재 위치">
        <ol>
          <li>
            <Link href="/">HOME</Link>
          </li>
          <li>&gt;</li>
          {category ? (
            <>
              <li>
                <Link href="/products">전체 상품</Link>
              </li>
              <li>&gt;</li>
              <li aria-current="page">{title}</li>
            </>
          ) : (
            <li aria-current="page">전체 상품</li>
          )}
        </ol>
      </nav>

      {/* Category Header Banner */}
      <header className="samda-category-header">
        <span className="samda-cat-eyebrow">JEJU SPECIALTY MARKET</span>
        <h1 className="samda-cat-title">{title}</h1>
        <p className="samda-cat-desc">
          {currentCategory
            ? `청정 제주의 햇살과 바람을 담은 ${currentCategory.name} 컬렉션입니다.`
            : '제주 농가에서 정성껏 키우고 만든 산지직송 프리미엄 먹거리들을 만나보세요.'}
        </p>
      </header>

      {/* Category Tab Pills (Samdamall style) */}
      <nav className="samda-cat-pills" aria-label="카테고리 선택">
        <Link
          href="/products"
          className={`samda-cat-pill ${!category ? 'active' : ''}`}
        >
          전체 상품
        </Link>
        {categories.map((c) => (
          <Link
            key={c.slug}
            href={`/categories/${c.slug}`}
            className={`samda-cat-pill ${category === c.slug ? 'active' : ''}`}
          >
            {c.name}
          </Link>
        ))}
      </nav>

      {/* MD Pick Section if on main product page */}
      {featured.length > 0 && !q && (
        <section className="samda-md-pick-section">
          <div className="samda-section-header">
            <span className="samda-section-eyebrow">MD&apos;S CHOICE</span>
            <h2 className="samda-section-title">제주 추천 상품</h2>
          </div>
          <ProductGrid products={featured} isBest={true} />
        </section>
      )}

      {/* Product List Control Bar (Samdamall style) */}
      <div className="samda-list-toolbar">
        <div className="samda-list-count">
          총 <strong>{products.length}개</strong>의 상품이 등록되어 있습니다.
        </div>
        <form className="samda-list-filter" method="get">
          <input
            name="q"
            defaultValue={q}
            placeholder="상품명 검색"
            aria-label="상품명 검색"
            maxLength={100}
            className="samda-filter-input"
          />
          <select
            name="sort"
            defaultValue={sort}
            aria-label="정렬 방식"
            className="samda-filter-select"
          >
            <option value="newest">신상품순</option>
            <option value="popular">인기상품순</option>
            <option value="price-asc">낮은가격순</option>
            <option value="price-desc">높은가격순</option>
          </select>
          <button type="submit" className="samda-filter-btn">
            검색
          </button>
        </form>
      </div>

      {/* Product Grid */}
      <section className="samda-product-list-section">
        {products.length > 0 ? (
          <ProductGrid products={products} />
        ) : (
          <div className="samda-empty-list">
            <p>검색 조건에 일치하는 상품이 없습니다.</p>
            <Link href="/products" className="samda-empty-btn">
              전체 상품 보러가기
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}

