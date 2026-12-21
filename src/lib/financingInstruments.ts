import {
  fundingSources,
  type FundingSource,
} from "@un-eosg/ui/funding-sources";
import organizationTaxonomies from "../../data/organization-taxonomies.json";
import { formatBudget } from "@/lib/entities";

// Financing instrument definitions and colors based on UN Data Standards

export const FINANCING_SOURCE_KEYS: Record<string, FundingSource> = {
  Assessed: "assessed",
  "Voluntary un-earmarked": "voluntary-unearmarked",
  "Voluntary earmarked": "voluntary-earmarked",
  Other: "other",
  "Regular budget": "regular_budget",
  "Other assessed": "other_assessed",
  Extrabudgetary: "extrabudgetary",
};
/**
 * Display copy only; source keys remain unchanged for data lookups. Labels
 * are short ("Voluntary core"); the hover text (FINANCING_INSTRUMENT_TOOLTIPS)
 * starts with the full term, which names both common phrases.
 */
export const FINANCING_INSTRUMENT_LABELS: Record<string, string> = {
  Assessed: "Assessed",
  "Voluntary un-earmarked": "Voluntary core",
  "Voluntary earmarked": "Voluntary earmarked",
  Other: "Revenue from other activities",
  Unresolved: "Other financing instruments",
};

export const getFinancingInstrumentLabel = (type: string): string =>
  FINANCING_INSTRUMENT_LABELS[type] ?? type;

/**
 * Accessible text for a treemap tile with a negative financing instrument.
 * Tiles draw only the positive instruments; this text keeps the signed
 * breakdown, so that the parts add up to the tile's net total.
 */
export function describeSignedBreakdown(
  breakdown: readonly (readonly [string, number])[],
  netTotal: number,
): string {
  const instruments = breakdown
    .map(
      ([type, value]) =>
        `${getFinancingInstrumentLabel(type)}: ${formatBudget(value)}${value < 0 ? " (negative adjustment)" : ""}`,
    )
    .join("; ");
  return `Revenue including signed adjustments: ${formatBudget(netTotal)}. Financing instruments: ${instruments}.`;
}

export const FINANCING_INSTRUMENT_COLORS = {
  assessed: fundingSources.assessed.color,
  voluntary_unearmarked: fundingSources["voluntary-unearmarked"].color,
  voluntary_earmarked: fundingSources["voluntary-earmarked"].color,
  other: fundingSources.other.color,
  unresolved: "var(--color-gray-500)",
};
export const FINANCING_INSTRUMENT_BG_CLASSES: Record<string, string> = {
  Assessed: "bg-open-funding-assessed",
  "Voluntary un-earmarked": "bg-open-funding-voluntary-unearmarked",
  "Voluntary earmarked": "bg-open-funding-voluntary-earmarked",
  Other: "bg-open-funding-other",
  Unresolved: "bg-gray-500",
};
export const FINANCING_INSTRUMENT_TOOLTIPS: Record<string, string> = {
  ...Object.fromEntries(
    Object.entries(FINANCING_SOURCE_KEYS).map(([label, key]) => [
      label,
      fundingSources[key].explanation,
    ]),
  ),
  Assessed:
    "Assessed contributions: fixed amount contributions calculated based on agreed formula that UN Member States undertake to pay when signing a treaty.",
  "Voluntary un-earmarked":
    "Voluntary core (un-earmarked) contributions: voluntary contributions without restrictions on their use.",
  "Voluntary earmarked":
    "Voluntary non-core (earmarked) contributions: voluntary contributions for specific purposes, programmes or projects.",
  Other:
    "Revenue from other activities: revenue linked to UN entity’s other activities that is not considered a “contribution” under the organization’s accounting policies.",
  Unresolved:
    "Revenue that cannot be assigned to one of the four main financing instruments in the contributor data.",
};

export type FinancingInstrumentType =
  | "Assessed"
  | "Voluntary un-earmarked"
  | "Voluntary earmarked"
  | "Other"
  | "Unresolved";

export const FINANCING_INSTRUMENT_ORDER =
  organizationTaxonomies.financing_instruments
    .toSorted((a, b) => a.order - b.order)
    .map(({ key }) => key) as FinancingInstrumentType[];

export const getFinancingInstrumentColor = (type: string): string => {
  if (type === "Unresolved") return FINANCING_INSTRUMENT_COLORS.unresolved;
  if (type === "Assessed") return FINANCING_INSTRUMENT_COLORS.assessed;
  if (type === "Voluntary un-earmarked")
    return FINANCING_INSTRUMENT_COLORS.voluntary_unearmarked;
  if (type === "Voluntary earmarked")
    return FINANCING_INSTRUMENT_COLORS.voluntary_earmarked;
  return FINANCING_INSTRUMENT_COLORS.other;
};

export const getFinancingInstrumentBgClass = (type: string): string => {
  return FINANCING_INSTRUMENT_BG_CLASSES[type] || "bg-open-funding-other";
};

/** Tooltip reading order is independent of bottom-up treemap drawing order. */
export function orderFundingTooltipRows<T extends { label: string }>(
  rows: readonly T[] | undefined,
): T[] {
  const order = [
    "assessed",
    "voluntary-unearmarked",
    "voluntary-earmarked",
    "other",
    "regular_budget",
    "other_assessed",
    "extrabudgetary",
  ];
  const rank = (label: string) => {
    const index = order.indexOf(FINANCING_SOURCE_KEYS[label]);
    return index < 0 ? order.length : index;
  };
  return [...(rows ?? [])].sort((a, b) => rank(a.label) - rank(b.label));
}
