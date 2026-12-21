/** Download for /system/organizations: revenue and expenditure. */
import manifest from "../../../public/data/manifest.json";
import {
  FINANCING_INSTRUMENT_ORDER,
  getFinancingInstrumentLabel,
} from "@/lib/financingInstruments";
import {
  cents,
  ROW_TYPE_COLUMN,
  type Column,
  type DownloadBuilder,
  type Row,
} from "@/lib/downloads/types";
import {
  AMOUNT_COLUMN,
  cebSourceDates,
  checkEqual,
  datasetYears,
  joined,
  ORGANIZATION_COLUMN,
  organizationMetadata,
  readExpenditure,
  SOURCE_ORGANIZATION_CODES_COLUMN,
  systemPageYears,
  YEAR_COLUMN,
} from "@/lib/downloads/systemCommon";
import type { DonorContribution } from "@/types";

const ROUTE = "/system/organizations";

/** The four CEB financing types of the organization revenue controls. */
const CEB_FINANCING_TYPES = [
  "Assessed",
  "Voluntary un-earmarked",
  "Voluntary earmarked",
  "Other",
];

export interface OrganizationRevenue {
  total: number;
  year: number;
  by_type: Record<string, number>;
  by_donor: DonorContribution[];
  source_codes: string[];
}

export type RevenueFile = Record<string, OrganizationRevenue>;

const COLUMNS: readonly Column[] = [
  YEAR_COLUMN,
  ORGANIZATION_COLUMN,
  {
    key: "organization_name",
    type: "text",
    description: "Full name of the organization.",
  },
  {
    key: "system_grouping",
    type: "text",
    description:
      "The organization’s group within the UN System (for example Funds and Programmes), or “Uncategorized” if the group is not known.",
  },
  {
    key: "measure",
    type: "text",
    description: "Either expenditure or revenue.",
  },
  {
    key: "financing_instrument",
    type: "text",
    description:
      "For revenue rows, the CEB financing type under its name in the source data (Assessed, Voluntary un-earmarked, Voluntary earmarked or Other). Empty for expenditure rows.",
  },
  {
    key: "financing_instrument_label",
    type: "text",
    description:
      "For revenue rows, the label used on the page (for example “Voluntary core” for Voluntary un-earmarked). Empty for expenditure rows.",
  },
  AMOUNT_COLUMN,
  SOURCE_ORGANIZATION_CODES_COLUMN,
  ROW_TYPE_COLUMN,
];

const organizations: DownloadBuilder = {
  route: ROUTE,
  notes: [
    "Each row is one figure for one organization in one year: either its total expenditure or its revenue from one financing type.",
    "Revenue rows use the four CEB financing types of the organization revenue data, and an organization’s revenue rows for a year add up to its total revenue.",
    "Don’t add expenditure and revenue, or rows from different years.",
    "An organization that did not report for a year has no row for that year, which is not the same as a zero.",
  ],
  build(reader) {
    const metadata = organizationMetadata(reader);
    const rows: Row[] = [];
    const revenueYears = datasetYears(ROUTE, manifest.entityRevenue.years);
    const expenditureYears = datasetYears(ROUTE, manifest.entitySpending.years);
    for (const year of systemPageYears(ROUTE)) {
      if (expenditureYears.includes(year))
        for (const row of readExpenditure(reader, year).values())
          rows.push({
            year,
            organization: row.entity,
            ...metadata(row.entity),
            measure: "expenditure",
            financing_instrument: null,
            financing_instrument_label: null,
            amount_usd: cents(row.amount),
            source_organization_codes: joined(row.source_codes),
            row_type: "reported_named",
          });
      if (!revenueYears.includes(year)) continue;
      const revenue = reader.json<RevenueFile>(`entity-revenue-${year}.json`);
      for (const [organization, record] of Object.entries(revenue)) {
        const where = `entity-revenue-${year} ${organization}`;
        if (record.year !== year)
          throw new Error(`${where}: year ${record.year}`);
        if (!Array.isArray(record.source_codes))
          throw new Error(`${where}: no source_codes`);
        for (const type of Object.keys(record.by_type))
          if (!CEB_FINANCING_TYPES.includes(type))
            throw new Error(`${where}: financing type ${type} in by_type`);
        checkEqual(
          Object.values(record.by_type).reduce((sum, value) => sum + value, 0),
          record.total,
          `${where}: by_type`,
        );
        checkEqual(
          record.by_donor.reduce((sum, donor) => sum + donor.total, 0),
          record.total,
          `${where}: by_donor`,
        );
        const types = FINANCING_INSTRUMENT_ORDER.filter(
          (type) => type in record.by_type,
        );
        for (const type of types)
          rows.push({
            year,
            organization,
            ...metadata(organization),
            measure: "revenue",
            financing_instrument: type,
            financing_instrument_label: getFinancingInstrumentLabel(type),
            amount_usd: cents(record.by_type[type]),
            source_organization_codes: joined(record.source_codes),
            row_type: "reported_named",
          });
      }
    }
    return {
      tables: [
        {
          name: "organization_finance",
          description:
            "One organization’s expenditure in one year, or its revenue from one financing type in one year.",
          columns: COLUMNS,
          rows,
        },
      ],
      sourceDates: cebSourceDates(reader, [
        "revenue.csv",
        "expenses_sub_agency.csv",
      ]),
    };
  },
};

export default organizations;
