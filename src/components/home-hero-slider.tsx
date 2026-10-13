'use client';

import { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';

interface Slide {
  id: number;
  tag: string;
  pillClass: string;
  heading: string;
  highlight: string;
  description: string;
  buttonText: string;
  buttonHref: string;
  image: string;
  imageAlt: string;
  bgGradient: string;
}

const slides: Slide[] = [
  {
    id: 1,
    tag: 'Jeju Premium Brand',
    pillClass: 'green',
    heading: '제주 농장에서 직접 수확한',
    highlight: '정성 가득 수제 잼 컬렉션',
    description:
      '청정 제주의 햇살과 바람이 키운 귤, 당근, 딸기, 단호박으로 정직하게 끓여낸 프리미엄 수제 잼을 만나보세요.',
    buttonText: '수제 잼 컬렉션 보기 →',
    buttonHref: '/categories/spread',
    image: '/images/products/jeju-jams.webp',
    imageAlt: '제주 수제 잼 모음',
    bgGradient: 'linear-gradient(135deg, #f4f8f4 0%, #e8f2e9 100%)',
  },
  {
    id: 2,
    tag: '100% 제주 산지 직송',
    pillClass: 'orange',
    heading: '대한민국 전 지역',
    highlight: '신선하고 안전한 산지직송 무료배송',
    description:
      '제주 바닷길을 건너 고객님의 식탁까지 가장 신선하고 꼼꼼한 안심 3중 포장으로 보내드립니다.',
    buttonText: '제철 먹거리 둘러보기 →',
    buttonHref: '/products',
    image: '/images/story/launch-banner.webp',
    imageAlt: '헤이피피 런칭 산지직송 안내',
    bgGradient: 'linear-gradient(135deg, #fff8f0 0%, #faede0 100%)',
  },
  {
    id: 3,
    tag: '헤이피피 시그니처',
    pillClass: 'gold',
    heading: '유화제·보존료 제로',
    highlight: '제주 우도 땅콩 100% 프리미엄 땅콩버터',
    description:
      '갓 볶아낸 땅콩의 진하고 고소한 풍미를 한 스푼 가득 담았습니다. 일상에 건강한 달콤함을 더해보세요.',
    buttonText: '땅콩버터 이야기 보기 →',
    buttonHref: '/products/peanut-butter',
    image: '/images/products/peanut-story.webp',
    imageAlt: '제주 땅콩버터 스토리',
    bgGradient: 'linear-gradient(135deg, #fbf7ec 0%, #f4ebd4 100%)',
  },
];

export function HomeHeroSlider() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const nextSlide = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % slides.length);
  }, []);

  const prevSlide = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + slides.length) % slides.length);
  }, []);

  useEffect(() => {
    if (isPaused) return;
    const timer = setInterval(nextSlide, 6000);
    return () => clearInterval(timer);
  }, [isPaused, nextSlide]);

  return (
    <div
      className="samda-hero-slider"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      aria-roledescription="carousel"
      aria-label="헤이피피 주요 소식"
    >
      <div className="samda-hero-slides">
        {slides.map((slide, index) => {
          const isActive = currentIndex === index;
          return (
            <div
              key={slide.id}
              className={`samda-hero-slide ${isActive ? 'active' : ''}`}
              style={{ background: slide.bgGradient }}
              aria-hidden={!isActive}
            >
              <div className="samda-hero-content">
                <span className={`samda-hero-pill ${slide.pillClass}`}>
                  {slide.tag}
                </span>
                <h1 className="samda-hero-title">
                  <span>{slide.heading}</span>
                  <br />
                  <strong>{slide.highlight}</strong>
                </h1>
                <p className="samda-hero-desc">{slide.description}</p>
                <div className="samda-hero-actions">
                  <Link className="samda-hero-btn" href={slide.buttonHref}>
                    {slide.buttonText}
                  </Link>
                </div>
              </div>
              <div className="samda-hero-visual">
                <div className="samda-hero-img-wrap">
                  <Image
                    src={slide.image}
                    alt={slide.imageAlt}
                    width={560}
                    height={380}
                    priority={index === 0}
                    className="samda-hero-img"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="samda-hero-controls">
        <div className="samda-hero-tabs" role="tablist">
          {slides.map((slide, index) => (
            <button
              key={slide.id}
              role="tab"
              aria-selected={currentIndex === index}
              className={`samda-hero-tab ${currentIndex === index ? 'active' : ''}`}
              onClick={() => setCurrentIndex(index)}
              type="button"
            >
              <span className="tab-num">0{index + 1}</span> {slide.tag}
            </button>
          ))}
        </div>
        <div className="samda-hero-nav">
          <button
            type="button"
            className="samda-hero-prev"
            onClick={prevSlide}
            aria-label="이전 슬라이드"
          >
            ‹
          </button>
          <span className="samda-hero-pager">
            {currentIndex + 1} / {slides.length}
          </span>
          <button
            type="button"
            className="samda-hero-next"
            onClick={nextSlide}
            aria-label="다음 슬라이드"
          >
            ›
          </button>
        </div>
      </div>
    </div>
  );
}
