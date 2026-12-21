"use client";

import { useMemo, useState } from "react";
import { SearchInput } from "@un-eosg/ui/components/search-input";
import { foldForFilter } from "@un-eosg/ui/components/ranked-detail-list";
import type { GroupedTreemapSearch } from "@un-eosg/ui/components/grouped-treemap";

/**
 * Find on a bubble map, as on the treemaps: the map keeps all bubbles, the
 * matching ones stay in full colour and the others fade. `highlighted` goes
 * to the map's `highlightedDataPoints` (point labels); it is undefined while
 * the field is empty.
 *
 * With `search` (a chart search from `useChartSearch`), the field is the one
 * find field of a chart that has a map, a treemap and a list: the text is
 * kept there, and `matches` (the matching items, null while the field is
 * empty) filters the list and the treemap. Pass the items of the current
 * view, so that the match count names what is shown; `filters` for a list,
 * which shows the matches only (the map and the treemap highlight them).
 * `matches` replaces the default test (the folded query in the joined
 * `text`) when a point has names that must be matched one by one.
 */
export function useMapSearch<T extends { label: string }>(
  points: readonly T[],
  text: (point: T) => readonly (string | undefined)[],
  noun: string,
  search?: GroupedTreemapSearch,
  {
    filters = false,
    matches: pointMatches,
  }: {
    filters?: boolean;
    matches?: (point: T, foldedQuery: string) => boolean;
  } = {},
) {
  const [localQuery, setLocalQuery] = useState("");
  const query = search ? search.value : localQuery;
  const setQuery = search ? search.onChange : setLocalQuery;
  const folded = foldForFilter(query);
  const matches = useMemo(
    () =>
      folded
        ? points.filter((point) =>
            pointMatches
              ? pointMatches(point, folded)
              : foldForFilter(text(point).filter(Boolean).join(" ")).includes(
                  folded,
                ),
          )
        : null,
    // `text` and `matches` are plain accessors; the points and the query
    // decide the result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [points, folded],
  );
  const highlighted = matches
    ? // An empty list would highlight nothing and dim nothing.
      matches.length
      ? matches.map((point) => point.label)
      : ["\u0000none"]
    : undefined;
  const field = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <SearchInput
        variant="border-bottom"
        aria-label={search?.label ?? `Find ${noun} on this map`}
        placeholder={search?.placeholder ?? `Find ${noun}…`}
        value={query}
        onChange={(event) => setQuery(event.currentTarget.value)}
        showClear
        onClear={() => setQuery("")}
        className="h-11 w-full text-base sm:h-9 sm:w-48 sm:text-sm"
      />
      {matches && (
        <p role="status" className="text-xs text-gray-600">
          {matches.length === 0
            ? "No matches"
            : `${matches.length} ${matches.length === 1 ? "match" : "matches"}${filters ? "" : " highlighted"}`}
        </p>
      )}
    </div>
  );
  return {
    field,
    matches,
    highlighted,
    dimmedOpacity: highlighted ? 0.15 : undefined,
  };
}
