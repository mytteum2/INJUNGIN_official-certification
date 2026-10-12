import { auth } from '@/auth';
import { db } from './db';
import { redirect } from 'next/navigation';
export async function pageUser(admin: boolean | 'ADMIN' = false) {
    const loginUrl = admin ? '/login?callbackUrl=%2Fadmin' : '/login';
    if (!process.env.DATABASE_URL) redirect(loginUrl); const session = await auth(); if (!session?.user?.id)
    redirect(loginUrl); const user = await db.user.findUnique({ where: { id: session.user.id } }); if (!user)
    redirect(loginUrl);         if (admin && user.role === 'CUSTOMER') redirect('/mypage');
    if (admin === 'ADMIN' && user.role !== 'ADMIN') redirect('/admin');
    return user;
}
