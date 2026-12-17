import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { currentUser } from "@/lib/auth";
import { logout } from "./actions";
import BackButton from "@/components/BackButton";
import "./globals.css";

// 운영 전 실제 사업자 정보로 교체하세요.
const COMPANY = {
  tel: "0000-0000", hours: "평일 09:00 - 18:00 (점심시간 12:00 - 13:00 제외, 주말/공휴일 제외)",
  name: "(상호 입력)", ceo: "(대표자 입력)", bizNo: "(사업자등록번호 입력)",
  address: "(주소 입력)", mailOrderNo: "(통신판매번호 입력)",
};

const ROLE_LABEL = { admin: "관리자", contractor: "업체", user: "일반" } as const;

export const metadata: Metadata = {
  title: "인정인 | 인테리어정식인증 시공 이력 DB",
  description: "아파트 인테리어 시공 과정·이력·하자보수(A/S) 기록 데이터베이스",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="ko">
      <body>
        <header className="bar">
          <Link href="/" className="brand">인정인<span className="dot">.</span><span className="sub">인테리어정식인증</span></Link>
          <nav className="primary-nav" aria-label="주요 메뉴">
            <Link href="/posts">시공 이력</Link>
            <Link href="/blacklist">블랙리스트 업체 조회</Link>
          </nav>
          <nav className="account-nav" aria-label="회원 메뉴">
            {user ? (
              <>
                {user.verified_at ? (
                  user.role === "contractor" && <Link href="/posts/new" className="btn">+ 시공기록 작성</Link>
                ) : (
                  <Link href="/verify" className="warn">실명인증 필요</Link>
                )}
                {user.role === "admin" && <Link href="/admin">관리자</Link>}
                {user.role === "contractor" && <Link href="/quotes">견적 신청 내역</Link>}
                <Link href="/mypage">마이페이지</Link>
                <span className="muted">
                  [{ROLE_LABEL[user.role]}] {user.real_name ?? user.email}{user.company && ` · ${user.company}`}
                </span>
                <form action={logout}><button className="link">로그아웃</button></form>
              </>
            ) : (
              <>
                <Link href="/login">로그인</Link>
                <Link href="/register">회원가입</Link>
              </>
            )}
          </nav>
        </header>
        <Suspense fallback={null}><BackButton /></Suspense>
        <main>{children}</main>
        <footer className="footer">
          <div className="in">
            <div className="tel">{COMPANY.tel}</div>
            <p>{COMPANY.hours}</p>
            <div className="links">
              <Link href="/register?type=contractor">사업자 입점 신청</Link><span>|</span>
              <Link href="/terms">이용약관</Link><span>|</span>
              <Link href="/privacy">개인정보처리방침</Link>
            </div>
            <p>
              상호명 : {COMPANY.name} | 대표자 : {COMPANY.ceo} | 사업자등록번호 : {COMPANY.bizNo} | 주소 : {COMPANY.address} | 통신판매번호 : {COMPANY.mailOrderNo}
            </p>
            <p>
              인정인(인테리어정식인증)은 시공 이력 기록·열람 서비스를 제공하는 플랫폼이며, 시공업체와 소비자 간 계약의 당사자가 아닙니다.
              업체가 작성한 시공 내용과 사진은 관리자 승인 절차를 거쳐 공개되나, 공사 계약·품질·하자보수에 대한 책임은 해당 시공업체에 있습니다.
            </p>
            <p>© {new Date().getFullYear()} 인정인. All rights reserved.</p>
          </div>
        </footer>
        <nav className="tabbar">
          <Link href="/posts"><span className="ic">🏠</span>시공이력</Link>
          <Link href="/blacklist"><span className="ic">🔍</span>업체 조회</Link>
          {user?.role === "contractor" && user.verified_at ? (
            <Link href="/posts/new" className="main"><span className="ic">✎</span>작성</Link>
          ) : (
            <Link href={user ? "/verify" : "/register"} className="main"><span className="ic">✎</span>{user ? "인증" : "가입"}</Link>
          )}
          {user?.role === "admin" ? <Link href="/admin"><span className="ic">⚙</span>관리자</Link> : <Link href={user ? "/mypage" : "/login"}><span className="ic">👤</span>{user ? "마이페이지" : "로그인"}</Link>}
        </nav>
      </body>
    </html>
  );
}
