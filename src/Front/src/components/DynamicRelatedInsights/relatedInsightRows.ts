export const ARTICLES_PER_ROW = 3;
export const MAX_RELATED_INSIGHT_ROWS = 6;
export const DEFAULT_RELATED_INSIGHT_ROWS = 1;

const CURRENT_PAGE_ALLOWANCE = 1;

export const resolveRelatedInsightCardLimit = (rowValue: unknown): number => {
  const parsed =
    typeof rowValue === 'number' ? rowValue : Number.parseInt(String(rowValue ?? ''), 10);
  const rows = Number.isFinite(parsed)
    ? Math.min(MAX_RELATED_INSIGHT_ROWS, Math.max(DEFAULT_RELATED_INSIGHT_ROWS, Math.floor(parsed)))
    : DEFAULT_RELATED_INSIGHT_ROWS;

  return rows * ARTICLES_PER_ROW;
};

export const resolveInsightFetchCount = (rowValue: unknown): number =>
  resolveRelatedInsightCardLimit(rowValue) + CURRENT_PAGE_ALLOWANCE;

export const clampInsightFetchCount = (limit: unknown): number => {
  const raw = Array.isArray(limit) ? limit[0] : limit;
  const parsed = typeof raw === 'number' ? raw : Number.parseInt(String(raw ?? ''), 10);

  if (!Number.isFinite(parsed)) {
    return resolveInsightFetchCount(undefined);
  }

  return Math.min(
    resolveInsightFetchCount(MAX_RELATED_INSIGHT_ROWS),
    Math.max(1, Math.floor(parsed))
  );
};
