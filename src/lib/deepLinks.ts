/**
 * The one link helper for search hits and home entries (round-1 plan C6).
 *
 * There are no profile pages yet: a Member State, an organization or an
 * entity is a hash drawer on a data page. Every search target and every
 * home link to a drawer goes through `deepLinkHref`, so round 2 can move a
 * drawer kind to a profile route here, in one place.
 *
 * Pure module without imports: the search-index script and the tests load it
 * as it is.
 */

export interface DrawerSpec {
  /** Route of the page that holds the drawer, without trailing slash. */
  route: string;
  /** Hash key that the page's `useDeepLink` reads. */
  hash: string;
  /** What the drawer shows; the label of a search sub-target. */
  label: string;
}

export const DRAWERS = {
  organization: {
    route: "/system/organizations",
    hash: "entity",
    label: "Expenditure and revenue",
  },
  personnel: {
    route: "/system/organizations",
    hash: "personnel",
    label: "Staff",
  },
  donor: {
    route: "/system/contributors",
    hash: "donor",
    label: "Contributions to UN System organizations",
  },
  assessment: {
    route: "/system/contributors/assessments",
    hash: "assessment",
    label: "Assessments by UN System organizations",
  },
  country: {
    route: "/system/locations",
    hash: "country",
    label: "UN System expenditure in the country",
  },
  staffInCountry: {
    route: "/system/locations",
    hash: "personnel",
    label: "UN System staff in the country",
  },
  goal: {
    route: "/system/goals",
    hash: "sdg",
    label: "Expenditure by Goal",
  },
  function: {
    route: "/system/functions",
    hash: "function",
    label: "Expenditure by function",
  },
  pooledFund: {
    route: "/system/pooled-funds",
    hash: "mptf-fund",
    label: "Pooled fund",
  },
  ochaFund: {
    route: "/system/pooled-funds",
    hash: "ocha-fund",
    label: "Humanitarian pooled fund (OCHA)",
  },
  activity: {
    route: "/system/activities",
    hash: "activity",
    label: "Activity",
  },
  secretariatEntity: {
    route: "/secretariat",
    hash: "secretariat-entity",
    label: "Secretariat expenditure",
  },
  budget: {
    route: "/secretariat/programme-budget",
    hash: "regular-budget",
    label: "Programme budget",
  },
  regularBudgetContributor: {
    route: "/secretariat/programme-budget/contributors",
    hash: "regular-budget-contributor",
    label: "Regular budget assessments",
  },
  peacekeepingMission: {
    route: "/secretariat/peacekeeping-budget",
    hash: "pko-mission",
    label: "Peacekeeping budget",
  },
  peacekeepingContributor: {
    route: "/secretariat/peacekeeping-budget/contributors",
    hash: "peacekeeping-contributor",
    label: "Peacekeeping assessments",
  },
  trustFund: {
    route: "/secretariat/trust-funds",
    hash: "trust-fund",
    label: "Secretariat trust funds",
  },
  trustFundContributor: {
    route: "/secretariat/trust-funds/contributors",
    hash: "trust-fund-contributor",
    label: "Contributions to Secretariat trust funds",
  },
} as const satisfies Record<string, DrawerSpec>;

export type DrawerKind = keyof typeof DRAWERS;

export const DRAWER_KINDS = Object.keys(DRAWERS) as DrawerKind[];

/** A drawer on a data page, or a plain page (with an optional anchor). */
export type LinkTarget =
  | { drawer: DrawerKind; value: string; year?: number }
  | { page: string; query?: string; anchor?: string };

/** The route of a target, without trailing slash ("" for the home page). */
export function targetRoute(target: LinkTarget): string {
  const route = "drawer" in target ? DRAWERS[target.drawer].route : target.page;
  return route.replace(/\/+$/, "");
}

/** The label of a target as a search sub-target. */
export function targetLabel(target: LinkTarget, pageLabel = "Page"): string {
  return "drawer" in target ? DRAWERS[target.drawer].label : pageLabel;
}

/**
 * The href of a target, with the site's trailing slash and without base
 * path (next/link and the router add it). A drawer value never carries a
 * year or a budget stage: they are `?year=` (peacekeeping: the calendar year
 * in which the July–June cycle ends) and `?stage=` on the page.
 */
export function deepLinkHref(target: LinkTarget): string {
  const path = `${targetRoute(target)}/`;
  if (!("drawer" in target)) {
    const query = target.query ? `?${target.query}` : "";
    return `${path}${query}${target.anchor ? `#${target.anchor}` : ""}`;
  }
  const spec: DrawerSpec = DRAWERS[target.drawer];
  const query = target.year === undefined ? "" : `?year=${target.year}`;
  return `${path}${query}#${spec.hash}=${encodeURIComponent(target.value)}`;
}

/** `personnel` drawer value: one organization, all scopes (the page year applies). */
export function personnelValue(org: string): string {
  return `org|${org}|all`;
}

/** Staff drawer on Locations: one country of duty station, all organizations. */
export function staffCountryValue(iso3: string): string {
  return `duty|${iso3}|all`;
}
