import {
  foldForFilter,
  type RankedDetailItem,
} from "@un-eosg/ui/components/ranked-detail-list";
import { memberStateKeywords } from "@/lib/memberStateTerms";

/**
 * The match of one list row for a folded query: the row's label,
 * description and keywords, and for Member States their ISO3 code and the
 * aliases in `src/lib/search/member-states.json` (`memberStateKeywords`).
 * Charts add the same Member State terms to their tile keywords, so the
 * header search finds the same names in the chart, in its List view and in
 * the rows without a tile (`searchListItems`). Matching is on folded text
 * (case and diacritics ignored); nothing is matched by a guess.
 */
export function listItemMatches(
  item: RankedDetailItem,
  query: string,
): boolean {
  const texts = [
    item.label,
    item.description ?? "",
    ...(item.keywords ?? []),
    ...memberStateKeywords(item.label),
  ];
  return texts.some((text) => foldForFilter(text).includes(query));
}

/** Lists shorter than this have no filter field. */
export const LIST_FILTER_MIN_ITEMS = 50;

/** The URL key of the filter text. */
export const LIST_FILTER_PARAM = "filter";

/**
 * The List view rows that a chart draws no tile for (`additionalListItems`,
 * such as nonpositive amounts), narrowed by the chart's header search. The
 * chart filters only its own tiles, so these rows need the same filter: the
 * row's names, as in `listItemMatches`, and its group names, as the chart
 * matches a tile by its row and subgroup labels.
 */
export function searchListItems(
  items: readonly RankedDetailItem[],
  search: string,
): RankedDetailItem[] {
  const query = foldForFilter(search);
  if (!query) return [...items];
  return items.filter(
    (item) =>
      listItemMatches(item, query) ||
      [item.group?.label, item.subgroup?.label].some(
        (label) => label !== undefined && foldForFilter(label).includes(query),
      ),
  );
}
