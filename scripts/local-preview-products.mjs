import { PrismaClient } from '@prisma/client';

process.loadEnvFile('.env');
const url = new URL(process.env.DATABASE_URL);
if (url.hostname !== 'localhost' || url.port !== '51214') {
  throw new Error('This script only prepares the local shoppingmall development database.');
}
const db = new PrismaClient();
try {
  const slugs = ['mandarin-jam', 'carrot-jam', 'strawberry-jam', 'pumpkin-jam', 'carrot-juice', 'peanut-butter', 'fresh-box', 'seasonal-produce', 'jeju-gift'];
  // Keep the original preview ordering when importing samples into the local DB.
  const previewDate = Date.now();
  await db.$transaction(slugs.map((slug, index) => db.product.update({ where: { slug }, data: { active: true, createdAt: new Date(previewDate - index * 1000) } })));
  console.log('Local product cards are visible; inventory remains unchanged.');
} finally {
  await db.$disconnect();
}
