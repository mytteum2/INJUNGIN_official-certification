import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getProducts } from '@/lib/catalog';
import { db } from '@/lib/db';
import { ProductArt, ProductGrid } from '@/components/catalog-view';
import { ActionForm } from '@/components/action-form';
import { ProductPurchaseBox, type PurchaseOption } from '@/components/product-purchase-box';
import { auth } from '@/auth';

export const dynamic = 'force-dynamic';

export default async function Page({
  params,
}: {
  params: Promise<{
    slug: string;
  }>;
}) {
  const { slug } = await params;
  const allProducts = await getProducts();
  const product = allProducts.find((p) => p.slug === slug);
  if (!product) notFound();

  const session = process.env.DATABASE_URL ? await auth().catch(() => null) : null;
  const [reviews, questions, wishlistEntry] = process.env.DATABASE_URL
    ? await Promise.all([
        db.review
          .findMany({
            where: { productId: product.id, hidden: false },
            orderBy: { createdAt: 'desc' },
          })
          .catch(() => []),
        db.question
          .findMany({
            where: { productId: product.id },
            orderBy: { createdAt: 'desc' },
          })
          .catch(() => []),
        session?.user?.id
          ? db.wishlistItem
              .findUnique({
                where: {
                  userId_productId: {
                    userId: session.user.id,
                    productId: product.id,
                  },
                },
                select: { id: true },
              })
              .catch(() => null)
          : Promise.resolve(null),
      ])
    : [[], [], null];

  const purchaseOptions: PurchaseOption[] = product.variants
    .filter((v) => v.active)
    .map((v) => ({
      id: v.id,
      sku: v.sku,
      label: v.label,
      price: v.price,
      stock: v.inventory?.stock ?? 0,
    }));

  const loginUrl = `/login?callbackUrl=${encodeURIComponent(`/products/${product.slug}#questions`)}`;
  const relatedProducts = allProducts
    .filter((p) => p.category.slug === product.category.slug && p.id !== product.id)
    .slice(0, 4);

  return (
    <div className="samda-detail-page">
      {/* Breadcrumbs (Samdamall style) */}
      <nav className="samda-breadcrumbs" aria-label="현재 위치">
        <ol>
          <li>
            <Link href="/">HOME</Link>
          </li>
          <li>&gt;</li>
          <li>
            <Link href={`/categories/${product.category.slug}`}>
              {product.category.name}
            </Link>
          </li>
          <li>&gt;</li>
          <li aria-current="page">{product.name}</li>
        </ol>
      </nav>

      {/* Top 2-Column Product Purchase Box (Samdamall style) */}
      <section className="samda-detail-top">
        <div className="samda-detail-gallery">
          <div className="samda-detail-image-box">
            <ProductArt image={product.image} name={product.name} detail />
            <div className="samda-detail-badges">
              <span className="samda-badge origin">100% 제주산</span>
              <span className="samda-badge fresh">산지직송</span>
            </div>
          </div>
          <div className="samda-detail-gallery-notice">
            <span>🌿 제주 현지 농가에서 직접 검수 후 신선 포장하여 발송합니다.</span>
          </div>
        </div>

        <div className="samda-detail-summary">
          <div className="samda-detail-header">
            <span className="samda-detail-brand">JEJU PREMIUM SELECTION · 헤이피피</span>
            <h1 className="samda-detail-title">{product.name}</h1>
            <p className="samda-detail-lead">
              청정 제주의 자연을 오롯이 담은 정직하고 신선한 먹거리
            </p>
          </div>

          <ProductPurchaseBox
            productId={product.id}
            productName={product.name}
            options={purchaseOptions}
            initialSaved={Boolean(wishlistEntry)}
            isLoggedIn={Boolean(session?.user?.id)}
          />
        </div>
      </section>

      {/* Sticky Tab Navigation (Samdamall style) */}
      <nav className="samda-tabs-nav" aria-label="상품 상세 정보 탭">
        <a href="#prdDetail" className="samda-tab-link active">
          상품상세정보
        </a>
        <a href="#prdReview" className="samda-tab-link">
          상품후기 ({reviews.length})
        </a>
        <a href="#questions" className="samda-tab-link">
          상품문의 ({questions.length})
        </a>
        <a href="#prdDelivery" className="samda-tab-link">
          배송/교환/반품안내
        </a>
      </nav>

      {/* Tab 1: Detailed Description */}
      <section id="prdDetail" className="samda-section-card">
        <div className="samda-section-card-header">
          <h2>상품상세정보</h2>
          <span className="samda-header-sub">PRODUCT DETAILS</span>
        </div>
        <div className="samda-detail-body">
          <div className="samda-description-text">
            <p style={{ whiteSpace: 'pre-wrap' }}>{product.description}</p>
          </div>

          {/* Food Info Table (식품위생법 표시사항) */}
          <div className="samda-food-info-box">
            <h3>식품 위생법에 따른 한글 표시사항</h3>
            <table className="samda-table-bordered">
              <tbody>
                <tr>
                  <th>제품명</th>
                  <td>{product.name}</td>
                  <th>식품의 유형</th>
                  <td>{product.category.name} 가공품 / 신선 원물</td>
                </tr>
                <tr>
                  <th>생산자 및 소재지</th>
                  <td>헤이피피 (제주특별자치도 제주시 한경면 일주서로 4533-3)</td>
                  <th>원산지</th>
                  <td>대한민국 제주특별자치도</td>
                </tr>
                <tr>
                  <th>제조연월일 / 유통기한</th>
                  <td>제품 후면 별도 표기일까지 (제조일로부터 12개월 권장)</td>
                  <th>보관방법</th>
                  <td>직사광선을 피하고 서늘한 곳 보관 (개봉 후 즉시 냉장 보관)</td>
                </tr>
                <tr>
                  <th>소비자상담 관련 전화번호</th>
                  <td colSpan={3}>010-3025-4241 (헤이피피 고객만족센터)</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Quality Promise Banner */}
          <div className="samda-promise-banner">
            <div className="samda-promise-icon">🍊</div>
            <div className="samda-promise-copy">
              <strong>헤이피피 품질 안심 보증</strong>
              <p>
                헤이피피는 제주의 건강한 땅과 농부의 땀방울을 가장 신선하게 전해드립니다.
                신선식품 특성상 배송 중 파손이나 제품 이상이 발견될 경우 수령 즉시 고객센터로
                연락주시면 100% 신속하게 처리해 드립니다.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Tab 2: Reviews */}
      <section id="prdReview" className="samda-section-card">
        <div className="samda-section-card-header">
          <h2>상품후기 ({reviews.length})</h2>
          <span className="samda-header-sub">CUSTOMER REVIEWS</span>
        </div>
        <div className="samda-reviews-body">
          {reviews.length > 0 ? (
            <div className="samda-review-list">
              {reviews.map((r) => (
                <article key={r.id} className="samda-review-item">
                  <div className="samda-review-head">
                    <span className="samda-review-stars">{'★'.repeat(r.rating)}</span>
                    <span className="samda-review-rating-num">{r.rating}.0 / 5.0</span>
                    <time className="samda-review-date">
                      {new Date(r.createdAt).toLocaleDateString('ko-KR')}
                    </time>
                  </div>
                  <p className="samda-review-content">{r.content}</p>
                </article>
              ))}
            </div>
          ) : (
            <div className="samda-empty-box">
              <p>등록된 구매 후기가 아직 없습니다.</p>
              <p className="samda-empty-sub">
                첫 번째 구매 고객이 되어 소중한 후기를 남겨주세요!
              </p>
            </div>
          )}

          {session?.user?.id && process.env.DATABASE_URL && (
            <details className="samda-review-form-details">
              <summary className="samda-review-write-btn">구매 후기 작성하기</summary>
              <div className="samda-review-form-wrap">
                <ActionForm
                  endpoint="/api/shop/review"
                  hidden={{ productId: product.id }}
                  fields={[
                    {
                      name: 'rating',
                      label: '만족도 평점 (1~5점)',
                      type: 'number',
                      value: 5,
                    },
                    {
                      name: 'content',
                      label: '후기 내용 (솔직한 느낌을 공유해 주세요)',
                      type: 'textarea',
                    },
                  ]}
                  label="후기 등록하기"
                />
              </div>
            </details>
          )}
        </div>
      </section>

      {/* Tab 3: Q&A */}
      <section id="questions" className="samda-section-card">
        <div className="samda-section-card-header">
          <h2>상품문의 ({questions.length})</h2>
          <span className="samda-header-sub">PRODUCT Q&amp;A</span>
        </div>
        <div className="samda-questions-body">
          {questions.length > 0 ? (
            <div className="samda-qna-list">
              {questions.map((q) => (
                <article key={q.id} className="samda-qna-item">
                  <div className="samda-qna-q">
                    <span className="samda-qna-badge q">Q</span>
                    <p>{q.content}</p>
                  </div>
                  <div className="samda-qna-a">
                    <span className="samda-qna-badge a">A</span>
                    <p>{q.answer ?? '관리자가 답변을 확인하고 준비 중입니다.'}</p>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="samda-empty-box">
              <p>등록된 상품 문의가 없습니다.</p>
              <p className="samda-empty-sub">
                상품에 대해 궁금한 점이 있으시면 언제든지 편하게 문의해 주세요.
              </p>
            </div>
          )}

          {!session?.user?.id ? (
            <div className="samda-login-prompt">
              <p>
                상품 문의는 로그인 후 작성할 수 있습니다.{' '}
                <Link href={loginUrl} className="samda-prompt-link">
                  로그인하고 문의하기 →
                </Link>
              </p>
            </div>
          ) : (
            process.env.DATABASE_URL && (
              <details className="samda-qna-form-details">
                <summary className="samda-qna-write-btn">상품 문의하기</summary>
                <div className="samda-qna-form-wrap">
                  <ActionForm
                    endpoint="/api/shop/question"
                    hidden={{ productId: product.id }}
                    fields={[
                      {
                        name: 'content',
                        label: '문의 내용 (개인 연락처나 주민등록번호 등 민감정보는 작성하지 마세요)',
                        type: 'textarea',
                      },
                    ]}
                    label="문의 등록"
                  />
                </div>
              </details>
            )
          )}
        </div>
      </section>

      {/* Tab 4: Delivery / Return info (Samdamall style) */}
      <section id="prdDelivery" className="samda-section-card">
        <div className="samda-section-card-header">
          <h2>배송 / 교환 및 반품안내</h2>
          <span className="samda-header-sub">SHIPPING &amp; RETURN POLICY</span>
        </div>
        <div className="samda-policy-tables">
          <h3>배송 안내</h3>
          <table className="samda-table-bordered">
            <tbody>
              <tr>
                <th>배송방법</th>
                <td>택배 배송 (우체국택배 / CJ대한통운)</td>
              </tr>
              <tr>
                <th>배송지역</th>
                <td>대한민국 전 지역 (제주도 및 도서산간 포함)</td>
              </tr>
              <tr>
                <th>배송비용</th>
                <td>
                  기본 3,500원 (50,000원 이상 구매 시 무료배송)
                  <br />
                  <span className="samda-muted-text">
                    * 제주도 내 배송 추가비용 없음 / 도서산간 추가 운임 발생 가능
                  </span>
                </td>
              </tr>
              <tr>
                <th>배송기간</th>
                <td>
                  결제 완료 후 1~3일 이내 출고 (주말·공휴일 제외)
                  <br />
                  <span className="samda-muted-text">
                    * 제주 산지 기상 악화(풍랑주의보 등) 시 선박 결항으로 배송이 1~2일 지연될 수 있습니다.
                  </span>
                </td>
              </tr>
            </tbody>
          </table>

          <h3 style={{ marginTop: '28px' }}>교환 및 반품 안내</h3>
          <table className="samda-table-bordered">
            <tbody>
              <tr>
                <th>교환/반품 가능 기간</th>
                <td>상품 수령일로부터 7일 이내 (신선식품은 수령 당일 사진 촬영 후 접수 요망)</td>
              </tr>
              <tr>
                <th>반품 배송비</th>
                <td>
                  고객 단순 변심에 의한 반품/교환: 왕복 배송비 7,000원 부담
                  <br />
                  상품 하자 및 배송 파손: 무료 교환/환불 (헤이피피 부담)
                </td>
              </tr>
              <tr>
                <th>반품 주소지</th>
                <td>63003 제주특별자치도 제주시 한경면 일주서로 4533-3 1층 헤이피피 고객센터</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="samda-related-section">
          <div className="samda-section-header">
            <span className="samda-section-eyebrow">RELATED PRODUCTS</span>
            <h2 className="samda-section-title">함께 구매하면 좋은 추천 상품</h2>
          </div>
          <ProductGrid products={relatedProducts} />
        </section>
      )}
    </div>
  );
}
