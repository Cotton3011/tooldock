// カテゴリ分けは表示しない。色は見た目の変化のためだけに、記事ごとに順番で割り当てる
const colorClasses = ['cat-game', 'cat-creator', 'cat-anime-manga', 'cat-web-sns'];
export const colorClass = (id: number) => colorClasses[id % colorClasses.length];
