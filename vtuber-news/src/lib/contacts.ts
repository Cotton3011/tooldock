export const contactCategories = ['記事内容について','訂正依頼','削除依頼','writerについて','不具合報告','その他'];
export const contactStatuses: Record<string,string> = { unread:'未読', read:'既読', resolved:'対応済み', deleted:'削除済み' };
export const contactLimits = { cooldownSeconds:30, tenMinutes:3, day:10, duplicateSeconds:86400 };
export const contactRateMessage = '短時間に複数回送信されています。時間を置いてからお試しください。';
export function validateContact(value: Record<string,unknown>) {
  const text = (key: string) => typeof value[key] === 'string' ? (value[key] as string).trim() : '';
  const fields = { category:text('category'), subject:text('subject'), message:text('message'), name:text('name'), email:text('email') };
  const length = (value: string) => [...value].length;
  if (!contactCategories.includes(fields.category)) return {error:'問い合わせ種別を選択してください。'};
  if (!fields.subject || length(fields.subject)>100) return {error:'件名は1〜100文字で入力してください。'};
  if (length(fields.message)<10 || length(fields.message)>3000 || !fields.message.replace(/[\s\u200B-\u200D\uFEFF]/g,'')) return {error:'内容は10〜3000文字で入力してください。'};
  if (length(fields.name)>50 || length(fields.email)>254) return {error:'名前は50文字、メールアドレスは254文字以内で入力してください。'};
  if (fields.email && !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(fields.email)) return {error:'メールアドレスの形式を確認してください。'};
  if (Object.values(fields).some(value => /<[^>]*>|[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(value)) || /(?:javascript|data|vbscript)\s*:/i.test(fields.subject+fields.message)) return {error:'HTMLや不正なURLは使用できません。プレーンテキストで入力してください。'};
  return {fields};
}
