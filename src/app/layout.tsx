import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import './globals.css';
import { SiteHeader } from '@/components/site-header';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: { default: 'HEY, PP! 헤이피피', template: '%s | 헤이피피' },
  description: '제주에서 온 기분 좋은 한 스푼, 헤이피피의 땅콩버터와 제주 먹거리를 만나보세요.',
  icons: { icon: '/images/heypp-logo.png' },
};
export default async function Layout({ children }: {
    children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body suppressHydrationWarning>
        <SiteHeader />
        <main className="container">{children}</main>
        <footer>
          <nav className="footer-policy-links" aria-label="쇼핑몰 안내">
            <Link href="/policies/company">회사소개</Link>
            <Link href="/policies/terms">이용약관</Link>
            <Link href="/policies/privacy"><strong>개인정보처리방침</strong></Link>
            <Link href="/policies">이용안내</Link>
            <Link href="/policies/faq">자주묻는질문(FAQ)</Link>
          </nav>
          <div className="footer-grid">
            <div>
              <div className="logo brand-lockup" aria-label="헤이피피">
                <Image className="brand-mark" src="/images/heypp-logo.png" alt="" width={48} height={59} />
                <span className="brand-wordmark"><strong>헤이피피</strong><span>HEY, PP!</span></span>
              </div>
              <p>제주에서 온 기분 좋은 한 스푼.</p>
              <p>잼 · 음료 · 신선 원물 · 선물세트</p>
            </div>
            <div className="footer-business-info">
              <h3>쇼핑몰 기본정보</h3>
              <dl>
                <div><dt>상호명</dt><dd>헤이피피</dd></div>
                <div><dt>대표자명</dt><dd>차윤미</dd></div>
                <div><dt>사업장 주소</dt><dd>63003 제주특별자치도 제주시 한경면 일주서로 4533-3 1층</dd></div>
                <div><dt>대표 전화</dt><dd><a href="tel:01071864241">010-7186-4241</a></dd></div>
                <div><dt>사업자 등록번호</dt><dd>188-48-01072</dd></div>
                <div><dt>통신판매업 신고번호</dt><dd>2025-제주한경-52 <a href="https://www.ftc.go.kr/bizCommPop.do?wrkr_no=1884801072" target="_blank" rel="noreferrer">[사업자정보확인]</a></dd></div>
                <div><dt>개인정보보호책임자</dt><dd>차윤미</dd></div>
              </dl>
            </div>
            <div className="footer-support-info">
              <h3>고객센터</h3>
              <dl>
                <div><dt>상담/주문 전화</dt><dd><a href="tel:01030254241"><strong>010-3025-4241</strong></a></dd></div>
                <div><dt>상담/주문 이메일</dt><dd><a href="mailto:cha9344@naver.com"><strong>cha9344@naver.com</strong></a></dd></div>
                <div><dt>CS 운영시간</dt><dd><strong>AM 09:00 – PM 18:00</strong></dd></div>
              </dl>
              <p><Link href="/mypage/inquiries">1:1 문의 / 대량구매 상담</Link></p>
            </div>
            <div className="footer-payment-info">
              <h3>결제정보</h3>
              <p><strong>무통장 계좌정보</strong></p>
              <p>농협회원조합<br />3510781221103<br />차윤미(헤이피피)</p>
            </div>
          </div>
          <p className="footer-copyright">© 헤이피피. All rights reserved.</p>
        </footer>
      </body>
    </html>
  );
}
