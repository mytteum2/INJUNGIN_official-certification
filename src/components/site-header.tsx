import Link from 'next/link';
import Image from 'next/image';
import { auth, signOut } from '@/auth';
import { db } from '@/lib/db';
import { getCategories } from '@/lib/catalog';

const categoryOrder = ['spread', 'juice', 'fresh', 'gift'];

export async function SiteHeader() {
  const [categories, session] = await Promise.all([getCategories(), auth()]);
  const orderedCategories = [...categories].sort((first, second) => {
    const firstIndex = categoryOrder.indexOf(first.slug);
    const secondIndex = categoryOrder.indexOf(second.slug);
    return (firstIndex < 0 ? categoryOrder.length : firstIndex)
      - (secondIndex < 0 ? categoryOrder.length : secondIndex);
  });
  const user = session?.user?.id
    ? await db.user
        .findUnique({ where: { id: session.user.id }, select: { role: true } })
        .catch(() => null)
    : null;

  return <>
    <div className="topbar">제주에서 온 기분 좋은 한 스푼, HEY PP · 5만원 이상 무료배송</div>
    <header>
      <div className="header-inner">
        <Link className="logo" href="/" aria-label="헤이피피 홈">
          <Image className="brand-mark" src="/images/heypp-logo.png" alt="" width={58} height={72} />
          <span className="brand-wordmark"><strong>헤이피피</strong><span>HEY, PP!</span></span>
        </Link>
        <form action="/search" className="search">
          <input name="q" aria-label="상품 검색" placeholder="제주의 어떤 맛을 찾으세요?" maxLength={100} />
          <button>검색</button>
        </form>
        <div className="header-links">
          {user?.role === 'CUSTOMER' && <Link href="/mypage">마이페이지</Link>}
          {user && user.role !== 'CUSTOMER' && <Link href="/admin">관리자</Link>}
          {(!user || user.role === 'CUSTOMER') && <>
            <Link href="/tracking">배송조회</Link>
            <Link href="/cart">장바구니</Link>
          </>}
          {!user && <Link href="/login">로그인</Link>}
          {user && <form action={async () => {
            'use server';
            await signOut({ redirectTo: '/' });
          }}><button className="header-logout">로그아웃</button></form>}
        </div>
      </div>
      <nav>
        <Link href="/products">전체 상품</Link>
        {orderedCategories.map(category => (
          <span className="site-nav-category" key={category.slug}>
            <Link href={`/categories/${category.slug}`}>{category.name}</Link>
          </span>
        ))}
        <Link className="site-nav-story" href="/story">헤이피피 이야기</Link>
      </nav>
    </header>
  </>;
}
