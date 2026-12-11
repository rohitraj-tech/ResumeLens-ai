const rank = { high: 0, medium: 1, low: 2 };
export function sortRecommendations(items) {
  return [...items].sort((a, b) => (rank[a.priority] ?? 3) - (rank[b.priority] ?? 3));
}
