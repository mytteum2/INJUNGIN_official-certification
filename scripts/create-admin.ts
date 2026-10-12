import { PrismaClient } from '@prisma/client';
import { z } from 'zod';

const env = z.object({
  SEED_ADMIN_EMAIL: z.string().email().max(254).transform((email) => email.toLowerCase()),
}).safeParse(process.env);

async function main() {
  if (!env.success) {
    throw new Error('SEED_ADMIN_EMAIL에 휴대폰 본인인증을 완료한 회원의 이메일을 설정해 주세요.');
  }

  const db = new PrismaClient();
  try {
    await db.$transaction(async tx => {
      const existing = await tx.user.findUnique({
        where: { email: env.data.SEED_ADMIN_EMAIL },
        select: { id: true, role: true, phone: true, phoneVerifiedAt: true },
      });
      if (!existing || existing.role !== 'CUSTOMER' || !existing.phone || !existing.phoneVerifiedAt) {
        throw new Error('휴대폰 본인인증을 완료한 일반 회원 계정을 확인할 수 없습니다.');
      }
      if (await tx.user.count({ where: { role: 'ADMIN' } })) {
        throw new Error('이미 최고관리자가 등록되어 있습니다. 회원 관리 화면에서 권한을 부여하세요.');
      }
      await tx.user.update({ where: { id: existing.id }, data: { role: 'ADMIN' } });
    }, { isolationLevel: 'Serializable' });
    console.log('본인인증을 완료한 기존 회원을 최초 최고관리자로 지정했습니다.');
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
