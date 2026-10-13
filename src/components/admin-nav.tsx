'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

type Role = 'ADMIN' | 'STAFF';
type Item = { slug: string; label: string; adminOnly?: boolean };
type Group = { title: string; items: Item[]; adminOnly?: boolean };

const groups: Group[] = [
  { title: '홈', items: [{ slug: '', label: '대시보드' }, { slug: 'account', label: '내 계정' }] },
  {
    title: '상품 · 주문 · 배송',
    items: [
      { slug: 'products', label: '상품 관리' },
      { slug: 'orders', label: '주문 현황' },
      { slug: 'shipping', label: '배송 현황' },
      { slug: 'inventory', label: '재고 관리' },
    ],
  },
  {
    title: '회원 · 고객응대',
    items: [
      { slug: 'customers', label: '회원정보 관리', adminOnly: true },
      { slug: 'support', label: '문의 관리' },
      { slug: 'reviews', label: '리뷰 관리', adminOnly: true },
    ],
  },
  {
    title: '손익 분석',
    adminOnly: true,
    items: [
      { slug: 'accounting', label: '회계/손익관리' },
      { slug: 'accounting/orders', label: '주문별 손익' },
      { slug: 'accounting/products', label: '상품별 손익' },
    ],
  },
  {
    title: '정산 · 장부',
    adminOnly: true,
    items: [
      { slug: 'accounting/monthly', label: '월별 정산표' },
      { slug: 'accounting/quarterly', label: '분기별 정산표' },
      { slug: 'accounting/annual', label: '연간 정산표' },
      { slug: 'accounting/ledger', label: '회계장부' },
      { slug: 'accounting/settlements', label: 'PG 정산' },
      { slug: 'accounting/close', label: '월 마감' },
    ],
  },
  {
    title: '가격 · 비용 관리',
    adminOnly: true,
    items: [
      { slug: 'accounting/pricing', label: '가격·마진 일괄관리' },
      { slug: 'accounting/pricing/shipping', label: '배송비 일괄관리' },
      { slug: 'accounting/costs', label: '상품 원가' },
      { slug: 'accounting/expenses', label: '비용 관리' },
      { slug: 'accounting/audit', label: '회계 변경 이력' },
    ],
  },
  {
    title: '보안',
    adminOnly: true,
    items: [
      { slug: 'security', label: '보안 로그인' },
      { slug: 'login-history', label: '로그인 내역' },
      { slug: 'activity', label: '활동 내역' },
    ],
  },
];

export function AdminNav({ role }: { role: Role }) {
  const pathname = usePathname();
  const allHrefs = groups.flatMap(group => group.items.map(item => `/admin${item.slug ? `/${item.slug}` : ''}`));
  // 가장 구체적인 경로 하나만 활성화해 상위 메뉴가 함께 강조되지 않게 한다.
  const activeHref = allHrefs
    .filter(href => pathname === href || (href !== '/admin' && pathname.startsWith(`${href}/`)))
    .sort((a, b) => b.length - a.length)[0];

  const visibleGroups = groups
    .filter(group => role === 'ADMIN' || !group.adminOnly)
    .map(group => ({ ...group, items: group.items.filter(item => role === 'ADMIN' || !item.adminOnly) }))
    .filter(group => group.items.length);

  return <nav className="admin-menu admin-menu-grouped" aria-label="관리자 메뉴">{visibleGroups.map(group => <section key={group.title} className="admin-menu-group" aria-label={group.title}>
    <h2 className="admin-menu-title">{group.title}</h2>
    <div className="admin-menu-links">{group.items.map(item => {
      const href = `/admin${item.slug ? `/${item.slug}` : ''}`;
      return <Link key={href} href={href} aria-current={href === activeHref ? 'page' : undefined}>{item.label}</Link>;
    })}</div>
  </section>)}</nav>;
}
