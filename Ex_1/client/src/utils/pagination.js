// client/src/utils/pagination.js

export function deriveVisibleEvidence({
  clips = [],
  filterTag = '',
  currentPage = 1,
  pageSize = 4
} = {}) {
  const list = Array.isArray(clips) ? clips : [];
  const size = Number.isInteger(pageSize) && pageSize > 0 ? pageSize : 4;
  const normalizedTag = typeof filterTag === 'string' ? filterTag.trim() : '';

  const filtered = normalizedTag
    ? list.filter((clip) => clip.playerTag === normalizedTag)
    : list;

  const totalPages = Math.max(1, Math.ceil(filtered.length / size));
  const rawPage = Number.isInteger(currentPage) ? currentPage : 1;
  const safePage = Math.min(Math.max(1, rawPage), totalPages);
  const startIdx = (safePage - 1) * size;
  const visibleItems = filtered.slice(startIdx, startIdx + size);

  return {
    filtered,
    totalPages,
    safePage,
    visibleItems
  };
}
