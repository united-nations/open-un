/**
 * The "About the data" text of each data page: who publishes the data, the
 * data owners' sites, the reading notes and whether the extraction notice
 * applies. Plain data, so that the page footer (src/components/Methodology.tsx)
 * and the data downloads (scripts/build-downloads.mjs) use one copy.
 */
import {
  SHOW_ADDITIONAL_TRUST_FUNDS,
  SHOW_REGULAR_BUDGET_OUTSTANDING,
  SHOW_STAFF,
  SHOW_UNINFO,
} from "@/lib/featureFlags";
import { CEB_ASSESSMENTS_SECTION } from "@/lib/cebAssessments";
import type { PageSourceKey } from "@/lib/pageSourceLinks";
import type { PageId } from "../../content/pages";

export interface PageFooterLink {
  source: PageSourceKey;
  label: string;
}

export interface PageFooter {
  page: PageId;
  /** Anchor of the page's section on About. */
  anchor: string;
  /** One or two sentences: who publishes the data. */
  credit: string;
  /** The data owners' sites. */
  explore: readonly PageFooterLink[];
  /** Reading notes, one sentence each. */
  bullets: readonly string[];
  /** Some figures are extracted from source documents automatically. */
  extracted: boolean;
  /** Show the notes that CEB publishes with its financial statistics. */
  cebNotes?: boolean;
}

export type FinancialTab =
  | "organizations"
  | "contributors"
  | "locations"
  | "functions"
  | "goals";

const link = (source: PageSourceKey, label: string): PageFooterLink => ({
  source,
  label,
});

/**
 * `financialOnly`: for the data downloads, which contain only CEB financial
 * statistics, leave out the staff and UNINFO sources that the page also has.
 */
export function cebPageFooter(
  tab: FinancialTab,
  { financialOnly = false }: { financialOnly?: boolean } = {},
): PageFooter {
  const bullets = [
    "Amounts are in nominal US dollars.",
    "Transfers between organizations can count twice in gross totals.",
  ];
  if (tab === "locations")
    bullets.push("Regional and global amounts stay at the level reported.");
  if (tab === "goals")
    bullets.push(
      "Organizations report Non-SDG expenditure. Not specified is a calculated balance.",
    );
  const staff =
    !financialOnly &&
    SHOW_STAFF &&
    (tab === "organizations" || tab === "locations");
  const uninfo =
    !financialOnly && SHOW_UNINFO && (tab === "locations" || tab === "goals");
  return {
    page: `system-${tab}`,
    anchor: "ceb-methodology",
    bullets,
    extracted: false,
    cebNotes: true,
    credit:
      "The UN System Chief Executives Board for Coordination (CEB) publishes the financial statistics" +
      (staff ? " and the human resources statistics" : "") +
      "." +
      (uninfo
        ? " UN country teams report their Cooperation Framework activities in UNINFO."
        : ""),
    explore: [
      link("ceb", "Explore CEB Financial Statistics"),
      ...(staff
        ? [link("personnel", "Explore CEB Human Resources Statistics")]
        : []),
      ...(uninfo ? [link("uninfo", "Explore UNINFO")] : []),
    ],
  };
}

export const ASSESSMENTS_PAGE_FOOTER: PageFooter = {
  page: "system-assessments",
  anchor: CEB_ASSESSMENTS_SECTION,
  extracted: true,
  cebNotes: true,
  credit:
    "The UN System Chief Executives Board for Coordination (CEB) publishes assessments, receipts and year-end outstanding balances.",
  explore: [
    link("cebAssessments", "Explore CEB assessments and receipts"),
    link("financialSituationTable", "Read the CEB financial situation report"),
  ],
  bullets: [
    "Receipts can relate to the current year or earlier years.",
    "Outstanding balances include earlier years. A blank means the source has no figure.",
  ],
};

export type SecretariatFooterPage =
  | "overview"
  | "programme-budget"
  | "programme-budget-contributors"
  | "peacekeeping-budget"
  | "peacekeeping-contributors"
  | "trust-funds"
  | "trust-fund-contributors"
  | "peace-operations";

type SecretariatEntry = Pick<
  PageFooter,
  "anchor" | "credit" | "explore" | "bullets"
>;

const INCLUDED_ENTITIES_NOTE =
  "Only entities that report through the schedules of individual trust funds are included.";

const SECRETARIAT_FOOTERS: Record<SecretariatFooterPage, SecretariatEntry> = {
  overview: {
    anchor: "secretariat-overview",
    credit:
      "The UN Secretariat compiles these figures for the Secretary-General’s annual report.",
    explore: [link("annualReport", "Explore the annual report")],
    bullets: [
      "The overview combines budget expenditure and financial-statement figures.",
      "Peacekeeping figures are expenditure for each July–June period: 2025 is July 2024 to June 2025.",
    ],
  },
  "peace-operations": {
    anchor: "secretariat-overview",
    credit:
      "The UN Secretariat compiles mission figures for the Secretary-General’s annual report.",
    explore: [link("annualReport", "Explore the annual report")],
    bullets: [
      "The view includes peacekeeping operations and special political missions.",
      "Peacekeeping figures are expenditure for each July–June period: 2025 is July 2024 to June 2025.",
    ],
  },
  "programme-budget": {
    anchor: "secretariat-programme-budget",
    credit:
      "The Secretary-General proposes the programme budget, and the Fifth Committee of the General Assembly considers it. Its documents list the budget by section.",
    explore: [
      link("programmeBudget", "Explore the programme budget documents"),
      link("fifthCommittee", "Visit the Fifth Committee website"),
    ],
    bullets: [
      "The documents show proposals, approved amounts and expenditure for different years.",
      "The documents list other assessed and extrabudgetary resources separately. This page shows them for expenditure only.",
    ],
  },
  "programme-budget-contributors": {
    anchor: "secretariat-programme-budget-contributors",
    credit:
      "The UN Secretariat issues the assessment circulars. The circulars and the honour roll are on the Committee on Contributions website." +
      (SHOW_REGULAR_BUDGET_OUTSTANDING
        ? " The UN Secretariat presents the financial situation, with outstanding balances."
        : ""),
    explore: [
      link("regularAssessments", "Explore the assessment circulars"),
      link("honourRoll", "See the honour roll"),
      ...(SHOW_REGULAR_BUDGET_OUTSTANDING
        ? [
            link(
              "financialSituation",
              "Explore the financial situation presentations",
            ),
          ]
        : []),
    ],
    bullets: [
      "The circular gives each Member State’s annual assessment.",
      "The honour roll lists the date of full payment.",
    ],
  },
  "peacekeeping-budget": {
    anchor: "secretariat-peacekeeping-budget",
    credit:
      "The Fifth Committee considers the peacekeeping budgets and performance reports.",
    explore: [
      link("peacekeepingSession", "Explore the Fifth Committee documents"),
      link("peacekeepingDocuments", "Open the UN Library peacekeeping guide"),
    ],
    bullets: [
      "Each financial year runs from 1 July to 30 June.",
      "Budget reports give proposals. Performance reports give expenditure.",
    ],
  },
  "peacekeeping-contributors": {
    anchor: "secretariat-programme-budget-contributors",
    credit:
      "The UN Secretariat issues the peacekeeping assessment circulars, by mission and Member State. For the UN Support Office in Haiti (UNSOH) in 2025/26, no circular was issued when the data was retrieved, so its amounts come from the assessment statement. The Committee on Contributions website lists both.",
    explore: [
      link(
        "peacekeepingAssessments",
        "Explore the peacekeeping assessment circulars",
      ),
    ],
    bullets: [
      "Amounts are the net assessments in the circulars and, for UNSOH in 2025/26, in the assessment statement.",
      "A mission can have several assessment periods in one year.",
    ],
  },
  "trust-funds": {
    anchor: "secretariat-trust-funds",
    credit:
      "The UN Secretariat publishes individual trust fund schedules with its Volume I financial statements.",
    explore: [
      link("trustFunds", "Explore the schedules in the UN Digital Library"),
    ],
    bullets: [
      "Trust funds are one part of extrabudgetary resources; other extrabudgetary resources are not shown.",
      INCLUDED_ENTITIES_NOTE,
      "An entity’s amount here can be lower than the extrabudgetary expenditure in the programme budget.",
      "Transfers between funds can appear in more than one account.",
    ],
  },
  "trust-fund-contributors": {
    anchor: "secretariat-trust-funds",
    credit:
      "The UN Secretariat reports contributions in the schedules that come with its Volume I financial statements.",
    explore: [
      link("trustFunds", "Explore the schedules in the UN Digital Library"),
    ],
    bullets: [
      "Contributions and transfers are separate measures.",
      "Refunds retain the sign shown in the schedule.",
    ],
  },
};

export function secretariatPageFooter(
  page: SecretariatFooterPage,
  /** The download of the contributors page has no separate entity rows. */
  { separateEntityRows = true }: { separateEntityRows?: boolean } = {},
): PageFooter {
  const entry = SECRETARIAT_FOOTERS[page];
  const additional =
    SHOW_ADDITIONAL_TRUST_FUNDS &&
    separateEntityRows &&
    (page === "trust-funds" || page === "trust-fund-contributors");
  return {
    page: `secretariat-${page}`,
    ...entry,
    extracted: page !== "overview" && page !== "peace-operations",
    // The separate entity figures belong with the note on which entities
    // are included, so the page keeps at most four reading notes.
    bullets: additional
      ? entry.bullets.map((bullet) =>
          bullet === INCLUDED_ENTITIES_NOTE
            ? `${bullet.slice(0, -1)}; separate entity figures come from the reports cited beside them.`
            : bullet,
        )
      : entry.bullets,
  };
}

export const POOLED_FUNDS_PAGE_FOOTER: PageFooter = {
  page: "system-pooled-funds",
  anchor: "pooled-funds-methodology",
  extracted: false,
  credit:
    "The Multi-Partner Trust Fund Office publishes fund accounts and project reports. OCHA publishes contributions and allocations of the humanitarian pooled funds by project and sector.",
  explore: [
    link("mptf", "Explore the MPTF Office Gateway"),
    link("ocha", "Explore the OCHA Pooled Funds Data Hub"),
  ],
  bullets: [
    "The two portfolios overlap. Adding their totals can count the same funds twice.",
    "Deposits, transfers, allocations and expenditure measure different stages of funding.",
  ],
};

export const ACTIVITIES_PAGE_FOOTER: PageFooter = {
  page: "system-activities",
  anchor: "iati-methodology",
  extracted: false,
  credit:
    "WFP, UNHCR, UNICEF, UNDP, WHO and FAO publish their activities in the format of the International Aid Transparency Initiative (IATI).",
  explore: [link("iati", "Read about IATI")],
  bullets: [
    "Each organization decides what one activity is, so activities cannot be compared between organizations.",
    "Amounts are expenditure in nominal US dollars, as the organizations publish it. Later releases can change them.",
    "An activity can have several sectors. The list names the one with the largest share.",
    "These amounts are already part of the expenditure on other pages. Do not add them.",
  ],
};
