import m49 from "../../data/m49-subregions.json";

export const GEOGRAPHIC_LEVELS = [
  { key: "global", label: "Global", color: "#6b7280" },
  { key: "region", label: "Regional", color: "#a05fb4" },
  { key: "subregion", label: "Subregional", color: "#b16d03" },
  { key: "country", label: "Country-level", color: "#009edb" },
] as const;
export type GeographicLevel = (typeof GEOGRAPHIC_LEVELS)[number]["key"];
export interface GeographicExpense {
  iso3: string;
  name: string;
  region: string;
  sourceRegion: string | null;
  sourceRegions: {
    region: string;
    total: number;
    entities: Record<string, number>;
  }[];
  level: GeographicLevel;
  lat: number;
  long: number;
  total: number;
  entities: Record<string, number>;
  /** Year-scoped source scope of an organization key, e.g. "UN Secretariat incl. UN-Habitat". */
  entityLabels?: Record<string, string>;
  notes: string[];
  sourceLabels: string[];
}
export const geographicStyle = (level: GeographicLevel) =>
  GEOGRAPHIC_LEVELS.find((item) => item.key === level)!;

const countrySubregions = new Map(
  Object.entries(m49.subregions).flatMap(([subregion, { region, countries }]) =>
    countries.map((iso3) => [iso3, { region, subregion }] as const),
  ),
);

/** Display nesting only: never redistribute CEB's regional expenditure. */
export function geographicSubregion(geography: {
  iso3: string;
  name: string;
  region: string;
  level?: GeographicLevel;
}): string | null {
  if (geography.level === "global") return null;
  if (geography.level === "region") return "Regional expenditure";
  if (geography.level === "subregion") return geography.name;
  const match = countrySubregions.get(geography.iso3);
  return match?.region === geography.region
    ? match.subregion
    : "Other countries and areas";
}

/**
 * Pipeline notes on a location. A source classification conflict is a
 * processing record for the data files only. Marker notes describe the map
 * position, so they belong in the map tooltip but not in the sidebar.
 */
const isProcessingNote = (note: string) =>
  note.startsWith("Source classification conflict");
const isMarkerNote = (note: string) =>
  note.startsWith("Illustrative regional marker") ||
  note.startsWith("Marker shifted") ||
  note.startsWith("No verified display coordinate");

/** Notes for a map or treemap tooltip. */
export const tooltipNotes = (notes: readonly string[] | undefined) =>
  (notes ?? []).filter((note) => !isProcessingNote(note));

/** Notes for the location sidebar: no processing or map-position notes. */
export const sidebarNotes = (notes: readonly string[] | undefined) =>
  (notes ?? []).filter(
    (note) => !isProcessingNote(note) && !isMarkerNote(note),
  );

/**
 * Year-scoped scope labels of organization keys in location rows. In some
 * years CEB's geographic "UN" code includes another organization, and the
 * rows label the key (for example "UN Secretariat incl. peacekeeping").
 */
export function organizationScopeLabels(
  rows: readonly { entityLabels?: Record<string, string> }[],
): Record<string, string> {
  const labels: Record<string, string> = {};
  for (const row of rows)
    for (const [entity, label] of Object.entries(row.entityLabels ?? {})) {
      if (labels[entity] !== undefined && labels[entity] !== label)
        throw new Error(`${entity}: more than one scope label in a year`);
      labels[entity] = label;
    }
  return labels;
}

/** Location data text for an organization whose locations another reports. */
export const includedLocationsText = (
  entity: string,
  includedIn: string,
  year: number,
) => `The CEB location data for ${year} report ${entity} within ${includedIn}.`;

/**
 * Label of a filtered location total. A selected organization with a scope
 * label (or a selected group with such a member) names the scope, so that
 * the total is not read as the plain organization's expenditure.
 */
export function scopedTotalLabel(
  base: string,
  selected: readonly string[],
  labels: Record<string, string>,
  group = false,
): string {
  const scopes = selected.flatMap((entity) =>
    labels[entity] ? [labels[entity]] : [],
  );
  if (scopes.length === 0) return base;
  return group
    ? `${base} (includes ${scopes.join(", ")})`
    : `${base} (${scopes.join(", ")})`;
}
