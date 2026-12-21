/**
 * Chart views kept in the URL query, so that a link can open a page on a
 * given view. The default view has no key in the URL. Writes keep every
 * other key and the hash (the side-panel deep links).
 */
import { withQueryParam } from "@/lib/urlParams";

export type ViewChoice<T extends string> = {
  /** The query key. */
  param: string;
  /** The view without a key in the URL. */
  fallback: T;
  /** The URL value of each view. */
  values: Readonly<Record<T, string>>;
};

/** Assessed Contributions: `?by=organization`; default by contributor. */
export const ASSESSMENT_GROUP: ViewChoice<"contributors" | "organizations"> = {
  param: "by",
  fallback: "contributors",
  values: { contributors: "contributor", organizations: "organization" },
};

/** Organizations: `?measure=revenue`; default expenditure. */
export const ORGANIZATION_MEASURE: ViewChoice<"expenditure" | "revenue"> = {
  param: "measure",
  fallback: "expenditure",
  values: { expenditure: "expenditure", revenue: "revenue" },
};

/** The view in a search string; the fallback when absent or unknown. */
export function viewInSearch<T extends string>(
  choice: ViewChoice<T>,
  search: string,
): T {
  const value = new URLSearchParams(search).get(choice.param);
  const views = Object.keys(choice.values) as T[];
  return views.find((view) => choice.values[view] === value) ?? choice.fallback;
}

/** Returns href with the view set, or the key removed for the fallback. */
export function withView<T extends string>(
  choice: ViewChoice<T>,
  href: string,
  view: T,
): string {
  return withQueryParam(
    href,
    choice.param,
    view === choice.fallback ? null : choice.values[view],
  );
}

/** The query (without `?`) that opens a page on a view; empty for the fallback. */
export function viewSearch<T extends string>(
  choice: ViewChoice<T>,
  view: T,
): string {
  return view === choice.fallback
    ? ""
    : new URLSearchParams({ [choice.param]: choice.values[view] }).toString();
}

/** A page path (no trailing slash) with an optional query. */
export function pageHref(path: string, search = ""): string {
  return search ? `${path}/?${search}` : path;
}
