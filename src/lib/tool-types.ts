export type CategoryId = 'vtuber' | 'text' | 'development' | 'image' | 'random';

export interface Tool {
  id: string;
  name: string;
  description: string;
  category: CategoryId;
  path: string;
  enabled: boolean;
  isNew: boolean;
  uses: string[];
  faq: { q: string; a: string }[];
  keywords?: string[];
  relatedTools?: string[];
  popular?: boolean;
  icon: string;
  badge?: '人気' | '新着' | 'おすすめ';
  featured?: boolean;
  theme?: 'announcement' | 'schedule' | 'ideas' | 'visual' | 'goal' | 'identity';
  bannerLabel?: string;
  illustrationType?: string;
}

export const categories: Record<CategoryId, string> = {
  vtuber: '配信準備',
  text: '告知・文章',
  development: '配信・OBS',
  image: '画像・素材',
  random: '企画・抽選',
};

export const categoryPaths: Record<CategoryId, string> = {
  vtuber: '/vtuber/',
  image: '/image/',
  text: '/text/',
  development: '/developer/',
  random: '/random/',
};
