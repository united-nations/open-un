"use client";

import type { GroupedTreemapListOptions } from "@un-eosg/ui/components/grouped-treemap";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  LIST_FILTER_MIN_ITEMS,
  LIST_FILTER_PARAM,
  listItemMatches,
} from "@/lib/listFilter";
import { withQueryParam } from "@/lib/urlParams";

/**
 * The List view options of every chart: all rows (so that the browser's find
 * sees them), group names as headings, share on each row, and a
 * "Filter this list" field for long lists.
 *
 * With `param`, the filter text is kept in the URL (`?filter=`), so that a
 * filtered list can be shared. It is read after hydration, because the
 * static HTML has no query; changes
 * replace the history entry. Without `param` (a second list on the same
 * page, or a list in a side panel), the text is local.
 *
 * With `filter: false`, the list has no filter field. Use it for a chart
 * that has a find field in its header: that field already filters the
 * List view, and a second field would duplicate it.
 */
export function useListOptions(
  param: string | null = LIST_FILTER_PARAM,
  { filter = true }: { filter?: boolean } = {},
): GroupedTreemapListOptions {
  const [value, setValue] = useState("");
  const urlParam = filter ? param : null;
  useEffect(() => {
    if (!urlParam) return;
    const initial = new URLSearchParams(window.location.search).get(urlParam);
    // Reading the URL once after hydration; later changes come from the field.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (initial) setValue(initial);
  }, [urlParam]);
  const onChange = useCallback(
    (next: string) => {
      setValue(next);
      if (!urlParam) return;
      const href = withQueryParam(
        window.location.href,
        urlParam,
        next.trim() ? next : null,
      );
      window.history.replaceState(window.history.state, "", href);
    },
    [urlParam],
  );
  return useMemo(
    () => ({
      pageSize: null,
      headingLevel: 3,
      rank: false,
      share: true,
      filter: filter
        ? {
            value,
            onChange,
            label: "Filter this list",
            placeholder: "Filter by name",
            minItems: LIST_FILTER_MIN_ITEMS,
            matches: listItemMatches,
          }
        : undefined,
      labels: {
        count: (shown: number, total: number) =>
          shown === total ? `${total} items` : `${shown} of ${total} items`,
      },
    }),
    [value, onChange, filter],
  );
}
