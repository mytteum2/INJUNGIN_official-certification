import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import './globals.css';
import { SiteHeader } from '@/components/site-header';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: 'HEY, PP! 헤이피피 - 제주 프리미엄 특산품', template: '%s | 헤이피피' },
  description: '청정 제주에서 온 기분 좋은 한 스푼, 헤이피피 수제 잼과 제주 농산물 직송 쇼핑몰.',
  icons: { icon: '/images/heypp-logo.png' },
};

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body suppressHydrationWarning>
        <SiteHeader />
        <main className="container">{children}</main>

        {/* Samdamall Style Comprehensive Footer */}
        <footer className="samda-footer">
          {/* Top Bar: Policy Navigation */}
          <div className="samda-footer-top">
            <div className="samda-footer-inner">
              <nav className="footer-policy-links" aria-label="쇼핑몰 안내">
                <Link href="/policies/company">회사소개</Link>
                <span className="samda-footer-divider">|</span>
                <Link href="/policies/terms">이용약관</Link>
                <span className="samda-footer-divider">|</span>
                <Link href="/policies/privacy">
                  <strong>개인정보처리방침</strong>
                </Link>
                <span className="samda-footer-divider">|</span>
                <Link href="/policies">이용안내</Link>
                <span className="samda-footer-divider">|</span>
                <Link href="/policies/faq">자주묻는질문(FAQ)</Link>
              </nav>
            </div>
          </div>

          {/* Middle: 4 Columns (CS Center, Bank Info, Mall Info, Brand Lockup) */}
          <div className="samda-footer-mid">
            <div className="samda-footer-inner samda-footer-grid">
              {/* Col 1: CS CENTER */}
              <div className="samda-footer-col cs-col footer-support-info">
                <h3 className="samda-footer-title">CS CENTER</h3>
                <div className="samda-cs-phone">
                  <a href="tel:01030254241"><strong>010-3025-4241</strong></a>
                </div>
                <div className="samda-cs-hours">
                  <p>상담/주문 전화: <strong>010-3025-4241</strong></p>
                  <p>상담/주문 이메일: <a href="mailto:cha9344@naver.com"><strong>cha9344@naver.com</strong></a></p>
                  <p>CS 운영시간: <strong>AM 09:00 – PM 18:00</strong></p>
                  <p className="samda-muted-text">점심시간 12:00 ~ 13:00 / 토·일·공휴일 휴무</p>
                </div>
                <div className="samda-cs-quick-links">
                  <Link href="/mypage/inquiries" className="samda-cs-btn">
                    1:1 문의하기
                  </Link>
                  <Link href="/policies/faq" className="samda-cs-btn">
                    자주 묻는 질문
                  </Link>
                </div>
              </div>

              {/* Col 2: BANK INFO */}
              <div className="samda-footer-col bank-col footer-payment-info">
                <h3 className="samda-footer-title">BANK ACCOUNT</h3>
                <p className="samda-bank-subtitle"><strong>무통장 계좌정보</strong></p>
                <div className="samda-bank-box">
                  <div className="samda-bank-name">농협회원조합</div>
                  <div className="samda-bank-num"><strong>3510781221103</strong></div>
                  <div className="samda-bank-owner">예금주: <strong>차윤미(헤이피피)</strong></div>
                </div>
                <p className="samda-bank-notice">
                  * 주문자와 입금자명이 다른 경우 입금 확인이 지연될 수 있습니다.
                </p>
              </div>

              {/* Col 3: MALL INFO */}
              <div className="samda-footer-col info-col footer-business-info">
                <h3 className="samda-footer-title">쇼핑몰 기본정보</h3>
                <div className="samda-info-list">
                  <p>
                    상호명: <strong>헤이피피</strong> &nbsp;|&nbsp; 대표자명: <strong>차윤미</strong>
                  </p>
                  <p>
                    사업장 주소: <strong>63003 제주특별자치도 제주시 한경면 일주서로 4533-3 1층</strong>
                  </p>
                  <p>
                    대표 전화: <a href="tel:01071864241">010-7186-4241</a>
                  </p>
                  <p>
                    사업자 등록번호: <strong>188-48-01072</strong>
                  </p>
                  <p>
                    통신판매업 신고번호: <strong>2025-제주한경-52</strong>{' '}
                    <a
                      href="https://www.ftc.go.kr/bizCommPop.do?wrkr_no=1884801072"
                      target="_blank"
                      rel="noreferrer"
                      className="samda-ftc-link"
                    >
                      [사업자정보확인]
                    </a>
                  </p>
                  <p>
                    개인정보보호책임자: <strong>차윤미</strong>
                  </p>
                </div>
              </div>

              {/* Col 4: BRAND / ABOUT */}
              <div className="samda-footer-col brand-col">
                <div className="samda-footer-brand">
                  <Image
                    className="brand-mark"
                    src="/images/heypp-logo.png"
                    alt="헤이피피 로고"
                    width={48}
                    height={59}
                  />
                  <div className="samda-footer-brand-text">
                    <strong>헤이피피</strong>
                    <span>HEY, PP! JEJU</span>
                  </div>
                </div>
                <p className="samda-footer-slogan">
                  청정 제주에서 온 기분 좋은 한 스푼.
                  <br />
                  자연이 준 선물 그대로, 건강한 식탁을 만듭니다.
                </p>
                <div className="samda-footer-tags">
                  <span>#제주귤잼</span>
                  <span>#땅콩버터</span>
                  <span>#산지직송</span>
                  <span>#제주선물</span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Bar: Copyright */}
          <div className="samda-footer-bottom">
            <div className="samda-footer-inner">
              <p className="footer-copyright">
                Copyright © <strong>헤이피피(HEY, PP!)</strong>. All rights reserved. Host by HEYPP.
              </p>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
