import Link from 'next/link';
import { pageUser } from '@/lib/page-user';
import { AdminNav } from '@/components/admin-nav';
import { redirect } from 'next/navigation';
export const dynamic = 'force-dynamic';
export const metadata = { title: '관리자' };
export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await pageUser(true);
  if (user.role === 'CUSTOMER') redirect('/mypage');
  return <div className="admin-shell"><div className="admin-top"><div><strong>헤이피피 관리자</strong><span>{user.role === 'ADMIN' ? '최고관리자' : '관리 직원'} · 쇼핑몰 운영 관리</span></div><div><span>{user.name}님</span><Link href="/admin/account">내 계정</Link><Link href="/">쇼핑몰 보기 ↗</Link></div></div><AdminNav role={user.role} /><div className="admin-content">{children}</div></div>;
}
