/**
 * Official development assistance (ODA) that a donor government earmarks
 * through UN organizations, as reported to the OECD. See
 * docs/methodology/oda.md.
 */
export interface OdaDonor {
  total: number;
  countries: [iso3: string, amount: number][];
  /** For a region without a named country. */
  regional: number;
  /** Without a country or region. */
  unspecified: number;
  sectors: [key: string, amount: number][];
}

export interface OdaYear {
  year: number;
  /** ISO date-time of the download. */
  retrievedAt: string;
  sectors: Record<string, string>;
  countries: Record<string, string>;
  donors: Record<string, OdaDonor>;
}
