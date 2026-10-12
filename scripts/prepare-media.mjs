import fs from 'node:fs';
import sharp from 'sharp';
async function main() {
  const photos = {
    'mandarin-jam': 'KakaoTalk_20261001_180200327_01.jpg',
    'carrot-jam': 'KakaoTalk_20261001_180200327_03.jpg',
    'strawberry-jam': 'KakaoTalk_20261001_180200327_02.jpg',
    'pumpkin-jam': 'KakaoTalk_20261001_180200327.jpg',
    'carrot-juice': 'KakaoTalk_20261001_144350277_02.png',
    'peanut-butter': 'KakaoTalk_20260930_122043009_04.jpg',
    'jeju-gift': 'KakaoTalk_20261001_180200327_05.jpg',
    'jeju-jams': 'KakaoTalk_20261001_180200327_04.jpg',
    'peanut-story': 'KakaoTalk_20260930_122043009_08.jpg',
  };
  fs.mkdirSync('public/images/products', { recursive: true });
  for (const [name, filename] of Object.entries(photos)) {
    await sharp('이미지/' + filename).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toFile(`public/images/products/${name}.webp`);
  }
  fs.mkdirSync('public/videos', { recursive: true });
  fs.copyFileSync('땅콩쨈.mp4', 'public/videos/peanut-butter.mp4');
  console.log('Prepared 9 photos and the peanut butter video.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
