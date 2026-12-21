/** A note below a year-trend chart whose lines have a gap. */
export function TrendGapNote({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <p className="mt-2 text-xs text-gray-500">
      A gap in a line means the source has no figure for that year. It is not
      zero.
    </p>
  );
}
