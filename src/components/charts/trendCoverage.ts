/** Coverage and total labels for year-based trend charts. 0 counts as data. */

/** Any year row; interfaces without an index signature are accepted too. */
type Row = object;

function valueAt(row: Row | undefined, key: string): unknown {
  return row ? (row as Readonly<Record<string, unknown>>)[key] : undefined;
}

export function isReported(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Years in which at least one of the keys has a reported value. */
export function yearsWithData(
  rows: readonly (Row & { year: string })[],
  keys: readonly string[],
): string[] {
  return rows
    .filter((row) => keys.some((key) => isReported(valueAt(row, key))))
    .map((row) => row.year);
}

/**
 * A reported value whose neighbours are both missing. With connectNulls off,
 * Recharts draws no line or area for such a point, so it needs a dot.
 */
export function isIsolatedPoint(
  rows: readonly Row[],
  index: number,
  key: string,
): boolean {
  return (
    isReported(valueAt(rows[index], key)) &&
    !isReported(valueAt(rows[index - 1], key)) &&
    !isReported(valueAt(rows[index + 1], key))
  );
}

export interface TrendTotalLabelOptions {
  /** Some series are hidden by the legend or by outside controls. */
  selected?: boolean;
  /** At least one drawn series has no value in this year. */
  partial?: boolean;
  /** The series overlap, so their sum is not a consolidated total. */
  unconsolidated?: boolean;
  /** The chart shows shares; the total stays an absolute amount. */
  share?: boolean;
}

export function trendTotalLabel({
  selected = false,
  partial = false,
  unconsolidated = false,
  share = false,
}: TrendTotalLabelOptions): string {
  const words = [
    selected && "selected",
    unconsolidated ? "sum" : "total",
    share && "amount",
  ].filter(Boolean);
  const qualifiers = [
    unconsolidated && "not consolidated",
    partial && "reported series only",
  ].filter(Boolean);
  const label = words.join(" ");
  return (
    label.charAt(0).toUpperCase() +
    label.slice(1) +
    (qualifiers.length ? ` (${qualifiers.join(", ")})` : "")
  );
}

function numericYear(row: Row): number {
  return Number.parseInt(String(valueAt(row, "year")), 10);
}

/**
 * True when at least one of the keys has a break in its line: a year without
 * a reported value between two years with reported values. The year can be a
 * row without a value for the key (connectNulls off draws no line there) or a
 * year that the rows leave out (two reported years more than one year apart).
 * Missing values before the first or after the last reported year are not a
 * break.
 */
export function hasLineGaps(
  rows: readonly Row[],
  keys: readonly string[],
): boolean {
  const ordered = [...rows].sort((a, b) => numericYear(a) - numericYear(b));
  return keys.some((key) => {
    let previous: number | null = null;
    let missingSince = false;
    for (const [index, row] of ordered.entries()) {
      if (!isReported(valueAt(row, key))) {
        if (previous !== null) missingSince = true;
        continue;
      }
      if (previous !== null) {
        if (missingSince) return true;
        const step = numericYear(row) - numericYear(ordered[previous]);
        if (Number.isFinite(step) && step > 1) return true;
      }
      previous = index;
      missingSince = false;
    }
    return false;
  });
}

/**
 * Shares (percent) of a year's annual total. The total is the sum of the
 * positive values of all keys. Without `omitNegative`, a negative value makes
 * the shares of the year unavailable; with it, a negative value has no share.
 * A missing value of a key in `outside` (a category that the year's
 * classification does not have) is a gap and does not make the year's shares
 * unavailable. Any other missing value does.
 */
export function shareRow(
  row: Row | undefined,
  keys: readonly string[],
  {
    omitNegative = false,
    outside = [],
  }: { omitNegative?: boolean; outside?: readonly string[] } = {},
): Record<string, number | null> {
  const counted = keys.filter(
    (key) => !(outside.includes(key) && !isReported(valueAt(row, key))),
  );
  const values = counted.map((key) => valueAt(row, key));
  const total =
    counted.length > 0 &&
    values.every((value) => isReported(value) && (omitNegative || value >= 0))
      ? (values as number[]).reduce((sum, value) => sum + Math.max(0, value), 0)
      : 0;
  return Object.fromEntries(
    keys.map((key) => {
      const value = valueAt(row, key);
      return [
        key,
        total > 0 && counted.includes(key) && isReported(value)
          ? (Math.max(0, value) / total) * 100
          : null,
      ];
    }),
  );
}
