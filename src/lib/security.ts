import 'server-only';
import { auth } from '@/auth';
import { db } from './db';
export async function currentUser(admin: boolean | 'ADMIN' = false) {
    if (!process.env.DATABASE_URL) throw new Error('서비스 DB 설정이 필요합니다.');
    const session = await auth();
    if (!session?.user?.id)
        throw new Error('로그인이 필요합니다.');
    const user = await db.user.findUnique({ where: { id: session.user.id } });
    if (!user || (admin && user.role === 'CUSTOMER') || (admin === 'ADMIN' && user.role !== 'ADMIN'))
        throw new Error('접근 권한이 없습니다.');
    return user;
}
