import sharp from 'sharp';

// ニュース専用SVGから固定URL用の正方形アイコンを生成する
for (const [name, size] of [['favicon.png', 192], ['apple-touch-icon.png', 180]]) {
  await sharp('public/favicon.svg', { density: 288 }).resize(size, size).png().toFile(`public/${name}`);
}
