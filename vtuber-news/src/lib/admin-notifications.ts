export async function notificationSummary(database: D1Database) {
  const counts = await database.prepare(`SELECT
    (SELECT COUNT(*) FROM writers WHERE status='pending') writerApplications,
    (SELECT COUNT(*) FROM articles WHERE author_type='writer' AND review_status='pending_review') articleReviews`).first<{writerApplications:number;articleReviews:number}>();
  const writerApplications = counts?.writerApplications ?? 0;
  const articleReviews = counts?.articleReviews ?? 0;
  return {writerApplications,articleReviews,total:writerApplications+articleReviews};
}
