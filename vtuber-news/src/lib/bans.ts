export const banMessage = 'この環境からの投稿は現在制限されています。';
export const activeBanSql = "SELECT 1 FROM banned_visitors WHERE ip_hash=? AND status='active' AND (expires_at IS NULL OR expires_at>?)";
export async function isBanned(database: D1Database, ipHash: string, now = new Date().toISOString()) {
  return Boolean(await database.prepare(activeBanSql).bind(ipHash,now).first());
}
export const banPeriods: Record<string,number|null> = { '24h':86400, '7d':604800, '30d':2592000, forever:null };
