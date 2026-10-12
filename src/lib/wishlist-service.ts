import 'server-only';
import { db } from './db';

export async function setWishlistItem(userId: string, productId: string, saved: boolean) {
  if (!saved) {
    await db.wishlistItem.deleteMany({ where: { userId, productId } });
    return { saved: false };
  }

  const product = await db.product.findFirst({
    where: { id: productId, active: true },
    select: { id: true },
  });
  if (!product) throw new Error('상품을 찾을 수 없거나 현재 판매하지 않습니다.');

  await db.wishlistItem.upsert({
    where: { userId_productId: { userId, productId } },
    create: { userId, productId },
    update: {},
  });
  return { saved: true };
}
