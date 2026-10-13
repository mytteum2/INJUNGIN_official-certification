import Link from 'next/link';
import { getProducts, getCategories, popularProducts } from '@/lib/catalog';
import { ProductGrid } from '@/components/catalog-view';
import { HomeHeroSlider } from '@/components/home-hero-slider';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

let cachedReviews: { data: any[]; expiresAt: number } | null = null;

async function getHomeReviews() {
  if (!process.env.DATABASE_URL) return [];
  const now = Date.now();
  if (cachedReviews && cachedReviews.expiresAt > now) {
    return cachedReviews.data;
  }
  try {
    const list = await db.review.findMany({
      where: { hidden: false },
      include: { product: true },
      orderBy: { createdAt: 'desc' },
      take: 4,
    });
    cachedReviews = { data: list, expiresAt: now + 60_000 };
    return list;
  } catch {
    return [];
  }
}

export default async function HomePage() {
  const [products, categories, reviews] = await Promise.all([
    getProducts(),
    getCategories(),
    getHomeReviews(),
  ]);
  const popular = await popularProducts(products);

  const bestProducts = popular.slice(0, 4);
  const mdPickProducts = products.slice(0, 4);

  return (
    <div className="samda-home">
      {!process.env.DATABASE_URL && (
        <p className="notice">
          상품 미리보기입니다. DB와 결제 설정이 완료되면 구매할 수 있습니다.
        </p>
      )}

      {/* 1. Main Hero Carousel Banner (Samdamall style) */}
      <HomeHeroSlider />

      {/* 2. Circular Category Quick Bar (Samdamall style) */}
      <section className="samda-quick-categories" aria-label="카테고리 퀵 메뉴">
        <div className="samda-quick-grid">
          <Link href="/categories/spread" className="samda-quick-item">
            <span className="samda-quick-icon">🍯</span>
            <span className="samda-quick-name">잼·스프레드</span>
          </Link>
          <Link href="/categories/juice" className="samda-quick-item">
            <span className="samda-quick-icon">🥕</span>
            <span className="samda-quick-name">과채 음료</span>
          </Link>
          <Link href="/categories/fresh" className="samda-quick-item">
            <span className="samda-quick-icon">🍊</span>
            <span className="samda-quick-name">신선 원물</span>
          </Link>
          <Link href="/categories/gift" className="samda-quick-item">
            <span className="samda-quick-icon">🎁</span>
            <span className="samda-quick-name">선물세트</span>
          </Link>
          <Link href="/products?sort=popular" className="samda-quick-item">
            <span className="samda-quick-icon">🏆</span>
            <span className="samda-quick-name">베스트</span>
          </Link>
          <Link href="/story" className="samda-quick-item highlight">
            <span className="samda-quick-icon">📖</span>
            <span className="samda-quick-name">헤이피피 이야기</span>
          </Link>
        </div>
      </section>

      {/* 3. 4-Pillar Trust Strip (Samdamall style) */}
      <section className="samda-trust-bar" aria-label="헤이피피 안심 혜택">
        <div className="samda-trust-item">
          <span className="samda-trust-icon">🌿</span>
          <div className="samda-trust-text">
            <strong>100% 제주 산지직송</strong>
            <p>청정 제주의 신선함을 식탁으로</p>
          </div>
        </div>
        <div className="samda-trust-item">
          <span className="samda-trust-icon">🚚</span>
          <div className="samda-trust-text">
            <strong>우체국·CJ 안심배송</strong>
            <p>50,000원 이상 구매 시 무료배송</p>
          </div>
        </div>
        <div className="samda-trust-item">
          <span className="samda-trust-icon">🔒</span>
          <div className="samda-trust-text">
            <strong>안심 결제 시스템</strong>
            <p>토스페이먼츠 안전 암호화 결제</p>
          </div>
        </div>
        <div className="samda-trust-item">
          <span className="samda-trust-icon">💬</span>
          <div className="samda-trust-text">
            <strong>친절한 고객센터</strong>
            <p>010-3025-4241 (평일 09~18시)</p>
          </div>
        </div>
      </section>

      {/* 4. BEST SELLER (Samdamall Ranking 01~04) */}
      <section className="samda-home-section">
        <div className="samda-section-header">
          <span className="samda-section-eyebrow">BEST SELLERS</span>
          <h2 className="samda-section-title">가장 많은 사랑을 받은 베스트 상품</h2>
          <p className="samda-section-desc">
            헤이피피 고객님들이 가장 많이 찾고 만족하신 인기 대표 상품들을 만나보세요.
          </p>
        </div>
        <ProductGrid products={bestProducts} isBest={true} />
        <div className="samda-section-more">
          <Link href="/products?sort=popular" className="samda-more-btn">
            인기 상품 전체보기 &gt;
          </Link>
        </div>
      </section>

      {/* 5. MD's PICK Banner & Grid */}
      <section className="samda-home-section samda-bg-soft">
        <div className="samda-section-header">
          <span className="samda-section-eyebrow">MD&apos;S SPECIAL CHOICE</span>
          <h2 className="samda-section-title">헤이피피 MD 추천 제주 특산물</h2>
          <p className="samda-section-desc">
            자연 그대로의 깊은 풍미를 담아 엄선한 이번 주 특별 추천 셀렉션
          </p>
        </div>
        <ProductGrid products={mdPickProducts} />
      </section>

      {/* 6. Media Brand Story (Samdamall video/story banner) */}
      <section className="samda-media-banner" aria-labelledby="peanut-story-heading">
        <div className="samda-media-content">
          <span className="samda-section-eyebrow">A TASTE OF REAL JEJU</span>
          <h2 id="peanut-story-heading">한 스푼으로 만나는<br />제주의 깊고 고소한 맛</h2>
          <p>
            바삭하게 구운 토스트 위에 듬뿍, 일상에 고소한 행복을 더해보세요.<br />
            무첨가 원칙으로 정직하게 볶아 만든 우도 땅콩버터 이야기입니다.
          </p>
          <div className="samda-media-actions">
            <Link className="samda-cta-btn" href="/products/peanut-butter">
              땅콩버터 상품 보기 →
            </Link>
            <Link className="samda-cta-subtle" href="/story">
              헤이피피 브랜드 스토리 →
            </Link>
          </div>
        </div>
        <div className="samda-media-video">
          <video
            controls
            playsInline
            preload="none"
            poster="/images/products/peanut-story.webp"
            aria-label="제주 땅콩버터 소개 영상"
          >
            <source src="/videos/peanut-butter.mp4" type="video/mp4" />
            동영상을 지원하는 브라우저에서 재생해 주세요.{' '}
            <a href="/videos/peanut-butter.mp4">영상 다운로드</a>
          </video>
        </div>
      </section>

      {/* 7. Category Showcase Sections */}
      {categories.map((c) => {
        const categoryProducts = products
          .filter((p) => p.category.slug === c.slug)
          .slice(0, 4);
        if (categoryProducts.length === 0) return null;
        return (
          <section key={c.slug} className="samda-home-section">
            <div className="samda-category-header">
              <div className="samda-category-title-group">
                <span className="samda-category-tag">CATEGORY</span>
                <h2>{c.name}</h2>
              </div>
              <Link href={`/categories/${c.slug}`} className="samda-category-more-link">
                {c.name} 더보기 +
              </Link>
            </div>
            <ProductGrid products={categoryProducts} />
          </section>
        );
      })}

      {/* 8. Shopping Stories / Magazine Cards (Samdamall style) */}
      <section className="samda-home-section samda-bg-soft">
        <div className="samda-section-header">
          <span className="samda-section-eyebrow">JEJU STORIES</span>
          <h2 className="samda-section-title">헤이피피가 전하는 제주의 맛과 멋</h2>
          <p className="samda-section-desc">
            제주의 농부들과 함께 만들어가는 건강하고 특별한 이야기
          </p>
        </div>
        <div className="samda-story-cards-grid">
          <article className="samda-story-card">
            <div className="samda-story-img-wrap">
              <span className="samda-story-badge">STORY 01</span>
              <div className="samda-story-visual farm">🍊</div>
            </div>
            <div className="samda-story-body">
              <span className="samda-story-cat">브랜드 철학</span>
              <h3>제주의 햇살과 바람이 빚은 수제 잼 이야기</h3>
              <p>
                인공 보존료 없이 오직 제주산 과채와 최소한의 유기농 원당으로 정성껏 졸여냅니다.
              </p>
              <Link href="/story" className="samda-story-link">
                자세히 읽기 →
              </Link>
            </div>
          </article>

          <article className="samda-story-card">
            <div className="samda-story-img-wrap">
              <span className="samda-story-badge">RECIPE 02</span>
              <div className="samda-story-visual recipe">🥪</div>
            </div>
            <div className="samda-story-body">
              <span className="samda-story-cat">맛있는 레시피</span>
              <h3>제주 귤잼과 우도 땅콩버터의 달콤고소 페어링</h3>
              <p>
                아침 브런치 테이블을 특별하게 만드는 홈카페 오픈 샌드위치 레시피를 소개합니다.
              </p>
              <Link href="/story#peanut-jam" className="samda-story-link">
                자세히 읽기 →
              </Link>
            </div>
          </article>

          <article className="samda-story-card">
            <div className="samda-story-img-wrap">
              <span className="samda-story-badge">GIFT 03</span>
              <div className="samda-story-visual gift">🎁</div>
            </div>
            <div className="samda-story-body">
              <span className="samda-story-cat">선물 큐레이션</span>
              <h3>소중한 분께 감사의 마음을 전하는 제주 선물세트</h3>
              <p>
                고급스러운 친환경 선물 상자와 정성스러운 패키지로 받는 분의 품격을 높여드립니다.
              </p>
              <Link href="/categories/gift" className="samda-story-link">
                자세히 읽기 →
              </Link>
            </div>
          </article>
        </div>
      </section>

      {/* 9. Real Customer Reviews (Samdamall style) */}
      <section className="samda-home-section">
        <div className="samda-section-header">
          <span className="samda-section-eyebrow">REAL REVIEWS</span>
          <h2 className="samda-section-title">고객님들이 전하는 생생한 후기</h2>
          <p className="samda-section-desc">
            헤이피피를 직접 맛보신 고객님들의 진솔하고 솔직한 평가입니다.
          </p>
        </div>
        <div className="samda-home-reviews-grid">
          {reviews.length > 0 ? (
            reviews.map((r) => (
              <div key={r.id} className="samda-home-review-card">
                <div className="samda-home-review-stars">
                  {'★'.repeat(r.rating)}
                  <span className="samda-home-review-score">{r.rating}.0</span>
                </div>
                <strong className="samda-home-review-prod">{r.product.name}</strong>
                <p className="samda-home-review-text">{r.content}</p>
                <div className="samda-home-review-meta">
                  <span className="samda-verified-pill">구매 인증 고객</span>
                  <time>{new Date(r.createdAt).toLocaleDateString('ko-KR')}</time>
                </div>
              </div>
            ))
          ) : (
            <div className="samda-empty-review-banner">
              <p>🌿 헤이피피의 첫 고객 리뷰를 남겨주세요!</p>
              <span>맛있는 제주 특산품을 경험하고 소중한 후기를 들려주세요.</span>
            </div>
          )}
        </div>
      </section>

      {/* 10. B2B & Customer Service Banner (Samdamall style) */}
      <section className="samda-bottom-banners">
        <div className="samda-banner-card b2b">
          <span className="samda-banner-tag">BUSINESS PARTNER</span>
          <h3>대량구매 &amp; 기업 임직원 선물 상담</h3>
          <p>
            호텔, 리조트, 카페 납품부터 명절 및 행사 단체 선물까지<br />
            맞춤 구성 및 특별 단가 제안을 안내해 드립니다.
          </p>
          <Link href="/mypage/inquiries" className="samda-banner-link">
            B2B 대량구매 문의하기 →
          </Link>
        </div>

        <div className="samda-banner-card cs">
          <span className="samda-banner-tag">CUSTOMER SATISFACTION</span>
          <h3>헤이피피 고객만족센터</h3>
          <div className="samda-banner-phone">010-3025-4241</div>
          <p>
            운영시간: 평일 09:00 ~ 18:00 (점심시간 12:00 ~ 13:00)<br />
            이메일: cha9344@naver.com (주말·공휴일 휴무)
          </p>
          <Link href="/policies/faq" className="samda-banner-link">
            자주 묻는 질문(FAQ) 바로가기 →
          </Link>
        </div>
      </section>
    </div>
  );
}
