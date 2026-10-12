import Link from 'next/link';
import { pageUser } from '@/lib/page-user';
import { signOut } from '@/auth';
import { BackButton } from '@/components/back-button';

const groups = [
  {
    title: '쇼핑',
    links: [
      ['주문목록 / 배송조회', '/mypage/orders'],
      ['취소 / 반품 / 교환 / 환불 내역', '/mypage/orders/history'],
      ['관심상품', '/mypage/wishlist'],
      ['영수증 조회 / 출력', '/mypage/orders/receipts'],
    ],
  },
  {
    title: '혜택',
    links: [['쿠폰 · 이용권', '/mypage/benefits']],
  },
  {
    title: '활동',
    links: [
      ['1:1 문의', '/mypage/inquiries?mode=contact'],
      ['문의내역 확인', '/mypage/inquiries#history'],
      ['대량구매', '/mypage/inquiries?mode=bulk'],
      ['리뷰관리', '/mypage/reviews'],
      ['찜 리스트', '/mypage/wishlist'],
    ],
  },
  {
    title: '정보',
    links: [
      ['개인정보 확인 · 수정', '/mypage/profile'],
      ['결제수단 관리', '/mypage/payment-methods'],
      ['배송지 관리', '/mypage/addresses'],
      ['회원 탈퇴', '/mypage/withdrawal'],
    ],
  },
];

export const dynamic = 'force-dynamic';

export default async function Page() {
  const user = await pageUser();
  if (user.role !== 'CUSTOMER') {
    return <>
      <BackButton />
      <h1>{user.name}님의 마이페이지</h1>
      <div className="mypage-account-summary">
        <strong>{user.role === 'ADMIN' ? '최고관리자' : '관리 직원'}</strong>
        <span>{user.name}님</span>
      </div>
      <div className="mypage-groups"><section className="mypage-group"><h2>관리</h2><Link className="mypage-menu-link" href="/admin">관리자 페이지</Link></section></div>
      <form action={async () => {
        'use server';
        await signOut({ redirectTo: '/' });
      }}><button>로그아웃</button></form>
    </>;
  }

  return <>
    <BackButton />
    <h1>{user.name}님의 마이페이지</h1>
    <section className="mypage-account-summary">
      <strong>{user.name}님, 안녕하세요.</strong>
      <span>{user.email ?? user.phone ?? user.accountId ?? '헤이피피 회원'}</span>
    </section>
    <div className="mypage-groups">
      {groups.map(group => <section className="mypage-group" key={group.title}>
        <h2>{group.title}</h2>
        <div>{group.links.map(([label, href]) => <Link className="mypage-menu-link" href={href} key={`${label}-${href}`}>{label}<span aria-hidden="true">›</span></Link>)}</div>
      </section>)}
    </div>
    <form action={async () => {
      'use server';
      await signOut({ redirectTo: '/' });
    }}><button>로그아웃</button></form>
  </>;
}
