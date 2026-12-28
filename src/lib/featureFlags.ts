import profiles from "../../config/features.json";
import { isSeparateEntityTrustFundId } from "./trustFundIds";

export type Feature = keyof typeof profiles.landing;
export type SiteVariant = "landing" | "public" | "extended";

// next.config.ts validates SITE_VARIANT and embeds it for server and browser.
export const SITE_VARIANT: SiteVariant =
  process.env.NEXT_PUBLIC_SITE_VARIANT === "extended"
    ? "extended"
    : process.env.NEXT_PUBLIC_SITE_VARIANT === "landing"
      ? "landing"
      : "public";
export const FEATURES: Readonly<Record<Feature, boolean>> =
  profiles[SITE_VARIANT];

export const SHOW_TRUST_FUNDS = FEATURES.trustFunds;
export const SHOW_REGULAR_BUDGET_OUTSTANDING =
  FEATURES.regularBudgetOutstanding;
// The outstanding split by assessment year is this site's own estimate
// (oldest-first rule); the UN does not publish it. Full variant only.
export const SHOW_REGULAR_BUDGET_OUTSTANDING_ESTIMATE =
  FEATURES.regularBudgetOutstanding &&
  FEATURES.regularBudgetOutstandingEstimate;
export const SHOW_ADDITIONAL_TRUST_FUNDS = FEATURES.additionalTrustFunds;
export const SHOW_PEACE_OPERATIONS = FEATURES.peaceOperations;
export const SHOW_UNINFO = FEATURES.uninfo;
export const SHOW_UNINFO_SORT_CONTROLS =
  FEATURES.uninfo && FEATURES.uninfoSortControls;
export const SHOW_ENTITY_IMPACTS = FEATURES.entityImpacts;
export const SHOW_POOLED_FUNDS = FEATURES.pooledFunds;
// Activities that organizations publish in the IATI format. Full variant only.
export const SHOW_ACTIVITIES = FEATURES.activities;
// Earmarked official development assistance (OECD) in the contributor panel.
// Full variant only.
export const SHOW_ODA = FEATURES.oda;
// Staff data (CEB Human Resources Statistics): personnel views, charts,
// methodology, search targets, FAQ items and data files. Full variant only.
export const SHOW_STAFF = FEATURES.staff;
// The Secretariat entity categories (departments and offices, regional
// commissions, …) are this site's own classification, not an official one.
// Full variant only: the flows option and the overview treemap subgroups.
export const SHOW_SECRETARIAT_ENTITY_CATEGORIES =
  FEATURES.secretariatEntityCategories;
// Experimental: a panel the reader lands on (link with a panel hash, or the
// site search) dims the rest of the page except the chart that owns it, on
// wide screens. See DetailDrawer and panel-focus.css.
export const PANEL_FOCUS = FEATURES.panelFocus;

const DRAWER_FEATURES = profiles.drawers as Readonly<Record<string, Feature>>;
const NOTE_FEATURES = profiles.notes as Readonly<Record<string, Feature>>;

/**
 * False if the drawer kind (a deep-link hash key) needs a disabled feature.
 * With a value: also false for a trust fund of a separately reporting
 * entity when `additionalTrustFunds` is off (the page cannot open it).
 */
export function isDrawerEnabled(drawer: string, value?: string): boolean {
  const feature = DRAWER_FEATURES[drawer];
  if (feature !== undefined && !FEATURES[feature]) return false;
  if (
    drawer === "trustFund" &&
    value !== undefined &&
    isSeparateEntityTrustFundId(value)
  )
    return FEATURES.additionalTrustFunds;
  return true;
}

/** False if the note or FAQ item needs a disabled feature. */
export function isNoteEnabled(id: string): boolean {
  const feature = NOTE_FEATURES[id];
  return feature === undefined || FEATURES[feature];
}
