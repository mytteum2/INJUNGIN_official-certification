import 'server-only';
import { db } from '@/lib/db';

export class AdminActivityLogError extends Error {}

export async function recordAdminActivity(input: {
  actorId: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
}) {
  try {
    await db.adminActivityLog.create({
      data: {
        actorId: input.actorId,
        action: input.action.slice(0, 80),
        entityType: input.entityType.slice(0, 80),
        entityId: input.entityId?.slice(0, 120) ?? null,
        summary: input.summary.slice(0, 500),
      },
    });
  } catch (cause) {
    console.error('Admin activity logging failed', cause);
    throw new AdminActivityLogError('작업은 처리되었지만 활동 이력을 저장하지 못했습니다. 중복 실행하지 말고 활동 내역을 확인해 주세요.');
  }
}
