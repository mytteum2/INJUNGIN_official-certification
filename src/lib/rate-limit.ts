import 'server-only';
import { createHash } from 'node:crypto';
import { db } from './db';
export async function rateLimit(scope: string, identity: string, limit: number, windowMs: number) {
    const bucket = Math.floor(Date.now() / windowMs);
    const key = createHash('sha256').update(scope + ':' + identity + ':' + bucket).digest('hex');
    const entry = await db.requestLimit.upsert({ where: { key }, create: { key, count: 1, expiresAt: new Date((bucket + 1) * windowMs) }, update: { count: { increment: 1 } } });
    if (entry.count > limit)
        throw new Error('요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.');
}
