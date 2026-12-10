/**
 * Lexicographic ranking for Kanban ordering.
 *
 * A task's board position is a short string. To place a card between two
 * neighbours we compute a string that sorts strictly between their ranks, so two
 * clients reordering different cards concurrently never collide on a shared
 * integer index — each move only touches the one card being dragged.
 */
const MIN_CHAR = 32; // space
const MAX_CHAR = 126; // '~'
const MID_CHAR = Math.floor((MIN_CHAR + MAX_CHAR) / 2);

/** Rank for the very first card in an empty column. */
export function initialRank(): string {
  return String.fromCharCode(MID_CHAR);
}

/**
 * Return a rank that sorts strictly between `before` and `after`.
 * Pass `null` for an open end (top or bottom of the column).
 */
export function rankBetween(before: string | null, after: string | null): string {
  const lo = before ?? '';
  const hi = after ?? '';

  if (hi && lo >= hi) {
    // Defensive: neighbours out of order — fall back to appending to `lo`.
    return lo + String.fromCharCode(MID_CHAR);
  }

  let rank = '';
  let i = 0;
  while (true) {
    const loCode = i < lo.length ? lo.charCodeAt(i) : MIN_CHAR - 1;
    const hiCode = i < hi.length ? hi.charCodeAt(i) : MAX_CHAR + 1;

    if (loCode === hiCode) {
      rank += String.fromCharCode(loCode);
      i += 1;
      continue;
    }

    const mid = Math.floor((loCode + hiCode) / 2);
    if (mid === loCode) {
      // No gap at this position; keep the lo char and descend further.
      rank += String.fromCharCode(loCode === MIN_CHAR - 1 ? MIN_CHAR : loCode);
      i += 1;
      continue;
    }
    rank += String.fromCharCode(mid);
    return rank;
  }
}
