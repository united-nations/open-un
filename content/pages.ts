import type { PublicFaqId } from "../src/lib/noteIds";

/**
 * Questions shown at the bottom of each page: only the questions that relate
 * to that page, at most five, in order of importance for the page. A page can
 * have none. General questions (about the site, the data in general and how
 * to use it) are not on data pages: they are only on About, which lists every
 * question by topic.
 */
export const PAGES = {
  home: {
    path: "/",
    faq: [
      "explore-site",
      "official-source",
      "find-organization",
      "compare-over-time",
    ],
  },
  "system-organizations": {
    path: "/system/organizations",
    faq: ["world-bank-imf-excluded"],
  },
  "system-contributors": {
    path: "/system/contributors",
    faq: [],
  },
  "system-assessments": {
    path: "/system/contributors/assessments",
    faq: [],
  },
  "system-locations": {
    path: "/system/locations",
    faq: [],
  },
  "system-functions": {
    path: "/system/functions",
    faq: [],
  },
  "system-goals": {
    path: "/system/goals",
    faq: [],
  },
  "system-pooled-funds": {
    path: "/system/pooled-funds",
    faq: [],
  },
  "system-activities": {
    path: "/system/activities",
    faq: [],
  },
  "secretariat-overview": {
    path: "/secretariat",
    faq: ["secretariat-three-totals"],
  },
  "secretariat-programme-budget": {
    path: "/secretariat/programme-budget",
    faq: ["budget-stages", "unhcr-unrwa-unwomen", "secretariat-three-totals"],
  },
  "secretariat-programme-budget-contributors": {
    path: "/secretariat/programme-budget/contributors",
    faq: [],
  },
  "secretariat-peacekeeping-budget": {
    path: "/secretariat/peacekeeping-budget",
    faq: ["budget-stages"],
  },
  "secretariat-peacekeeping-contributors": {
    path: "/secretariat/peacekeeping-budget/contributors",
    faq: [],
  },
  "secretariat-peace-operations": {
    path: "/secretariat/peacekeeping-budget/peace-operations",
    faq: [],
  },
  "secretariat-trust-funds": {
    path: "/secretariat/trust-funds",
    faq: [],
  },
  "secretariat-trust-fund-contributors": {
    path: "/secretariat/trust-funds/contributors",
    faq: [],
  },
} as const satisfies Record<
  string,
  { path: string; faq: readonly PublicFaqId[] }
>;

export type PageId = keyof typeof PAGES;

export const PAGE_IDS = Object.keys(PAGES) as PageId[];

/** Groups of the central FAQ, in order. */
/**
 * FAQ sections in reading order: how to use the site, then who is counted,
 * then which total to use.
 */
export const FAQ_GROUP_TITLES = {
  "using-data": "Using the data",
  "who-is-counted": "Organizations and scope",
  "which-number": "Totals and figures",
} as const;

/**
 * Questions that relate to no single data page. They are on About, the
 * central question page and the home page; tests keep them off data pages.
 */
export const GENERAL_FAQ = [
  "explore-site",
  "compare-over-time",
  "latest-year",
  "system-vs-secretariat",
  "find-organization",
  "official-source",
] as const satisfies readonly PublicFaqId[];
