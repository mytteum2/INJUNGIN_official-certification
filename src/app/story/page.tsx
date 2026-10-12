import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

export const metadata: Metadata = {
  title: '헤이피피 이야기',
  description: '우도의 땅콩과 피피콩에서 시작된 헤이피피의 이야기를 만나보세요.',
};

export default function BrandStoryPage() {
  return (
    <article className="brand-story-page">
      <header className="brand-story-heading">
        <span className="eyebrow">BRAND STORY · HEY, PP!</span>
        <h1>제주의 작은 섬에서,<br />고소한 한 스푼의 이야기</h1>
        <p>우도의 땅콩을 좋아하는 피피콩과 함께<br />헤이피피가 전하고 싶은 맛과 마음을 소개합니다.</p>
      </header>

      <figure className="brand-story-banner">
        <Image
          src="/images/story/launch-banner.webp"
          alt="헤이피피 땅콩버터와 우도 땅콩을 소개하는 브랜드 배너"
          width={1600}
          height={500}
          priority
          sizes="(max-width: 800px) 100vw, 1160px"
        />
      </figure>

      <section className="brand-story-section">
        <div className="brand-story-copy">
          <span className="brand-story-point">OUR WAY</span>
          <h2>땅콩 본연의 고소함을<br />한 병에 담아</h2>
          <p>
            헤이피피 땅콩버터의 주인공은 땅콩입니다.
            100% 원물, 무설탕·무색소로 소개한 제품의 방향처럼
            재료 본연의 고소함을 담백하게 전하고 싶습니다.
          </p>
          <p>
            매일의 빵 한 조각에도, 간단한 간식에도 잘 어울리는 고소한 한 스푼.
            원재료와 보관 방법은 구매 전 상품 상세의 최신 표시사항을 확인해 주세요.
          </p>
          <ul className="brand-story-values">
            <li><strong>원물에 집중</strong><span>땅콩의 고소한 풍미를 중심에 둡니다.</span></li>
            <li><strong>간결한 선택</strong><span>제품 안내에 담긴 무설탕·무색소 지향을 소개합니다.</span></li>
            <li><strong>가까운 마음</strong><span>만드는 곳과 전하는 곳의 정성을 한결같이 잇습니다.</span></li>
          </ul>
          <Link className="button" href="/products/peanut-butter">땅콩버터 만나보기 →</Link>
        </div>
        <figure className="brand-story-poster">
          <Image
            src="/images/story/peanut-butter-points.webp"
            alt="헤이피피 땅콩버터의 원물과 특징, 일상 속 즐기는 순간을 소개하는 이미지"
            width={768}
            height={5208}
            sizes="(max-width: 800px) 100vw, 440px"
          />
        </figure>
      </section>

      <section className="brand-story-character">
        <div className="brand-story-character-copy">
          <span className="brand-story-point">MEET PIPIKONG</span>
          <h2>헤이피피와<br /><em>‘피피콩’</em>의 만남</h2>
          <p>
            땅콩을 좋아하는 피피콩은 한라산에 살고 있었어요.
            어느 날 우도에서 자란 땅콩 이야기를 듣고, 고소한 맛을 찾아 길을 나섰지요.
          </p>
          <p>
            우도의 땅콩을 만나고, 그 맛을 더 많은 분과 나누고 싶어진 피피콩.
            그 마음에서 헤이피피의 이야기가 시작됩니다.
          </p>
        </div>
        <figure className="brand-story-poster">
          <Image
            src="/images/story/pipikong-story.webp"
            alt="한라산에서 우도로 땅콩을 찾아 떠나는 피피콩의 브랜드 이야기와 우도 풍경"
            width={768}
            height={6168}
            sizes="(max-width: 800px) 100vw, 440px"
          />
        </figure>
      </section>

      <section className="brand-story-closing">
        <span className="eyebrow">A LITTLE ISLAND, A LOT OF HEART</span>
        <h2>오늘의 식탁에<br />제주의 고소함을 더해보세요.</h2>
        <p>헤이피피의 이야기와 땅콩버터를 천천히 만나보세요.</p>
        <Link className="button" href="/products/peanut-butter">헤이피피 땅콩버터 보기 →</Link>
      </section>
    </article>
  );
}
