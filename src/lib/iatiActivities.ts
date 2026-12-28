/**
 * Activities that UN organizations publish in the format of the International
 * Aid Transparency Initiative (IATI). Pure module: the data types, the page
 * filters and the address of the detail files. See docs/methodology/iati.md.
 */

/** The organizations of data/iati/publishers.json. */
export const IATI_ORGANIZATIONS: readonly string[] = [
  "FAO",
  "UNDP",
  "UNHCR",
  "UNICEF",
  "WFP",
  "WHO",
];

/** The sector key, or the keys with their shares in percent, largest first. */
export type ActivitySectors = string | [key: string, share: number][];

/**
 * [id, title, organization index, ISO3 or "", sectors, USD, 1 = support,
 * end year if before the page year, else 0]
 */
export type ActivityRow = [
  id: string,
  title: string,
  organization: number,
  country: string,
  sectors: ActivitySectors,
  amount: number,
  support: 0 | 1,
  endedEarlier: number,
];

export interface ActivitiesYear {
  year: number;
  /** ISO date-time of the download. */
  retrievedAt: string;
  /** `unit`: what one record of the organization is. */
  organizations: { name: string; unit: string }[];
  sectors: Record<string, string>;
  /** Organizations whose files hold little for a country (by ISO3). */
  gaps: Record<string, string[]>;
  /** [ISO3, name, region] */
  countries: [iso3: string, name: string, region: string][];
  activities: ActivityRow[];
}

/** Keys without a value in the source are left out. */
export interface ActivityDetail {
  title: string;
  /** The published title, where the shown title was tidied. */
  sourceTitle?: string;
  organization: string;
  country?: string;
  /** Expenditure in USD by year. */
  amounts: Record<string, number>;
  status?: string;
  start?: string;
  end?: string;
  description?: string;
  /** Name and percentage of the largest sectors, where published. */
  sectors?: [name: string, share: number][];
  sdgs?: number[];
  funders?: string[];
  /** Funders that the source names beyond this list. */
  moreFunders?: number;
  /** The organization's own page about the activity or its country plan. */
  page?: string;
}

export const ACTIVITY_SHARDS = 256;

/**
 * The detail file of an activity: FNV-1a (32 bit) over the UTF-8 bytes of its
 * id. python/35-export_iati.py computes the same number.
 */
export function shardOf(id: string): number {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(id))
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  return hash % ACTIVITY_SHARDS;
}

/** IATI activity status codes. */
export const ACTIVITY_STATUS: Record<string, string> = {
  "1": "In preparation",
  "2": "In progress",
  "3": "Activities complete, accounts open",
  "4": "Closed",
  "5": "Cancelled",
  "6": "Suspended",
};

/** The page filters, kept in the URL query. Empty string: not set. */
export interface ActivityFilters {
  q: string;
  country: string;
  organization: string;
  sector: string;
  /** Also list programme support and administration. */
  support: boolean;
}

export const NO_ACTIVITY_FILTERS: ActivityFilters = {
  q: "",
  country: "",
  organization: "",
  sector: "",
  support: false,
};

const TEXT_KEYS = ["q", "country", "organization", "sector"] as const;

export function activityFilters(search: string): ActivityFilters {
  const params = new URLSearchParams(search);
  const text = (key: (typeof TEXT_KEYS)[number]) => params.get(key) ?? "";
  return {
    q: text("q"),
    country: text("country"),
    organization: text("organization"),
    sector: text("sector"),
    support: params.get("support") === "1",
  };
}

/** The query with these filters; every other key (the year) stays. */
export function withActivityFilters(
  search: string,
  filters: ActivityFilters,
): string {
  const params = new URLSearchParams(search);
  for (const key of TEXT_KEYS)
    if (filters[key]) params.set(key, filters[key]);
    else params.delete(key);
  if (filters.support) params.set("support", "1");
  else params.delete("support");
  return params.size ? `?${params}` : "";
}

/** True when the page shows a result list and not its starting view. */
export function hasActivityFilter(filters: ActivityFilters): boolean {
  return TEXT_KEYS.some((key) => filters[key].trim() !== "");
}

/** Lower case and without diacritics, so that "sante" finds "Santé". */
export function foldText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** The percentage of an activity in a sector. */
export function sectorShare(sectors: ActivitySectors, key: string): number {
  if (typeof sectors === "string") return sectors === key ? 100 : 0;
  return sectors.find((sector) => sector[0] === key)?.[1] ?? 0;
}

/** The sector with the largest share. */
export function mainSector(sectors: ActivitySectors): string {
  return typeof sectors === "string" ? sectors : sectors[0][0];
}

/** The words of a search; a plural also finds the singular. */
function searchWords(query: string): string[] {
  return foldText(query)
    .split(/\s+/)
    .filter(Boolean)
    .map((word) =>
      word.length > 4 ? word.replace(/ies$/, "").replace(/s$/, "") : word,
    );
}

/** The countries that a search names, for notices about them. */
export function countriesInSearch(
  data: ActivitiesYear,
  query: string,
): string[] {
  const words = (value: string) =>
    ` ${foldText(value)
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean)
      .join(" ")} `;
  const text = words(query);
  return data.countries
    .filter(([, name]) => text.includes(words(name)))
    .map(([iso3]) => iso3);
}

const folded = new WeakMap<ActivitiesYear, string[]>();

/** Title, organization, country and id of each row, folded once per year. */
function searchTexts(data: ActivitiesYear): string[] {
  const known = folded.get(data);
  if (known) return known;
  const names = new Map(data.countries.map(([iso3, name]) => [iso3, name]));
  const texts = data.activities.map(([id, title, organization, iso3]) =>
    foldText(
      `${title} ${data.organizations[organization].name} ${names.get(iso3) ?? ""} ${id}`,
    ),
  );
  folded.set(data, texts);
  return texts;
}

/**
 * The rows that match, support rows counted apart: `hiddenSupport` is the
 * number of support rows that match but are not listed.
 */
export function filterActivities(
  data: ActivitiesYear,
  filters: ActivityFilters,
): { rows: ActivityRow[]; hiddenSupport: number } {
  const words = searchWords(filters.q);
  const texts = words.length ? searchTexts(data) : [];
  const rows: ActivityRow[] = [];
  let hiddenSupport = 0;
  data.activities.forEach((row, index) => {
    if (filters.country && row[3] !== filters.country) return;
    if (
      filters.organization &&
      data.organizations[row[2]].name !== filters.organization
    )
      return;
    if (filters.sector && !sectorShare(row[4], filters.sector)) return;
    if (words.some((word) => !texts[index].includes(word))) return;
    if (row[6] && !filters.support) hiddenSupport += 1;
    else rows.push(row);
  });
  return { rows, hiddenSupport };
}

/**
 * Expenditure by country or sector, for the rows of one organization only.
 * An activity with several sectors is split by its published shares; with a
 * sector, only the share of that sector counts.
 */
export function sumBy(
  rows: readonly ActivityRow[],
  key: "country" | "sector",
  sector = "",
): [key: string, amount: number][] {
  const totals = new Map<string, number>();
  const add = (name: string, amount: number) =>
    totals.set(name, (totals.get(name) ?? 0) + amount);
  for (const [, , , country, sectors, amount] of rows) {
    if (key === "country")
      add(
        country,
        sector ? (amount * sectorShare(sectors, sector)) / 100 : amount,
      );
    else if (typeof sectors === "string") add(sectors, amount);
    else for (const [name, share] of sectors) add(name, (amount * share) / 100);
  }
  return [...totals].sort((a, b) => b[1] - a[1]);
}
