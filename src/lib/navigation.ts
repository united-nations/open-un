import profiles from "../../config/features.json";
import { FEATURES, type Feature } from "@/lib/featureFlags";

export type SectionNavItem = {
  href: string;
  label: string;
  aliases?: readonly string[];
};

export const SYSTEM_CONTRIBUTORS_PATH = "/system/contributors";
export const SYSTEM_ASSESSMENTS_PATH = `${SYSTEM_CONTRIBUTORS_PATH}/assessments`;
export const SYSTEM_CONTRIBUTOR_NAV = [
  { href: SYSTEM_CONTRIBUTORS_PATH, label: "Overview" },
  { href: SYSTEM_ASSESSMENTS_PATH, label: "Assessed Contributions" },
] as const satisfies readonly SectionNavItem[];

export const SYSTEM_POOLED_FUNDS_PATH = "/system/pooled-funds";
export const SYSTEM_ACTIVITIES_PATH = "/system/activities";
export const ABOUT_NAV = [
  { href: "/about", label: "Methodology" },
  { href: "/about/faq", label: "Questions and answers" },
] as const satisfies readonly SectionNavItem[];

export const SYSTEM_NAV = [
  {
    href: "/system/organizations",
    label: "Organizations",
    aliases: ["/system"],
  },
  {
    href: SYSTEM_CONTRIBUTORS_PATH,
    label: "Contributors",
    aliases: [SYSTEM_ASSESSMENTS_PATH],
  },
  {
    href: "/system/locations",
    label: "Locations",
  },
  {
    href: "/system/functions",
    label: "Functions",
  },
  {
    href: "/system/goals",
    label: "Goals",
  },
  {
    href: SYSTEM_POOLED_FUNDS_PATH,
    label: "Pooled Funds",
  },
  {
    href: SYSTEM_ACTIVITIES_PATH,
    label: "Activities",
  },
] as const satisfies readonly SectionNavItem[];

export const SECRETARIAT_NAV = [
  {
    href: "/secretariat",
    label: "Overview",
  },
  {
    href: "/secretariat/programme-budget",
    label: "Programme Budget",
    aliases: ["/secretariat/programme-budget/contributors"],
  },
  {
    href: "/secretariat/peacekeeping-budget",
    label: "Peacekeeping Budget",
    aliases: [
      "/secretariat/peacekeeping-budget/contributors",
      "/secretariat/peacekeeping-budget/peace-operations",
    ],
  },
  {
    href: "/secretariat/trust-funds",
    label: "Extrabudgetary",
    aliases: ["/secretariat/trust-funds/contributors"],
  },
] as const satisfies readonly SectionNavItem[];

/** Parent availability applies to every descendant route, including future subpages. */
export function isRouteEnabled(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "");
  if (!FEATURES.portal) return path === "";
  const routes = profiles.routes as Readonly<Record<string, Feature>>;
  return Object.entries(routes).every(
    ([route, feature]) =>
      !(path === route || path.startsWith(`${route}/`)) || FEATURES[feature],
  );
}

export function visibleSecretariatNav(): SectionNavItem[] {
  return SECRETARIAT_NAV.filter((item) => isRouteEnabled(item.href));
}

export function visibleAboutNav(): SectionNavItem[] {
  return ABOUT_NAV.filter((item) => isRouteEnabled(item.href));
}

export function visibleSystemNav(): SectionNavItem[] {
  return SYSTEM_NAV.filter((item) => isRouteEnabled(item.href));
}

const budgetSubpages = (
  base: string,
  main: string,
  contributors: string,
  extra: readonly SectionNavItem[] = [],
): SectionNavItem[] => [
  { href: base, label: main },
  { href: `${base}/contributors`, label: contributors },
  ...extra,
];

/**
 * The sub-tabs of a section page: the same list for the sub-tab row on the
 * page and for the section panel of the main navigation. Empty for a page
 * without sub-tabs.
 */
export function subpages(href: string): SectionNavItem[] {
  const items: Record<string, SectionNavItem[]> = {
    [SYSTEM_CONTRIBUTORS_PATH]: [...SYSTEM_CONTRIBUTOR_NAV],
    "/secretariat/programme-budget": budgetSubpages(
      "/secretariat/programme-budget",
      "Budget",
      "Assessed Contributions",
    ),
    "/secretariat/peacekeeping-budget": budgetSubpages(
      "/secretariat/peacekeeping-budget",
      "Budget",
      "Assessed Contributions",
      [
        {
          href: "/secretariat/peacekeeping-budget/peace-operations",
          label: "Peace Operations",
        },
      ],
    ),
    "/secretariat/trust-funds": budgetSubpages(
      "/secretariat/trust-funds",
      "Expenditure",
      "Contributors",
    ),
  };
  return (items[href] ?? []).filter((item) => isRouteEnabled(item.href));
}
