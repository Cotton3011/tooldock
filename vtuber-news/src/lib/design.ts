// わたげーニュースの4色（cat-*）に、VTuberトピックスのカテゴリを割り当てる
const colorClasses: Record<string, string> = { announcement: 'cat-game', topic: 'cat-creator', debate: 'cat-anime-manga', incident: 'cat-web-sns' };
export const colorClass = (slug: string) => colorClasses[slug] ?? 'cat-other';
