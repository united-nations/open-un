/** Table builder for /secretariat/programme-budget. */
import { BUDGET_FUNDING_SOURCES } from "@/lib/budgetGroupings";
import { budgetNoteText } from "@/lib/budgetDisclosures";
import { withPrintedLabels } from "@/lib/budgetLabels";
import type { BudgetStage } from "@/lib/globalYear";
import { SEPARATE_BUDGET_SECTIONS } from "@/lib/separateBudgets";
import {
  checkControl,
  routeStageYears,
  singlePage,
  STAGES,
  sum,
} from "@/lib/downloads/secretariatCommon";
import {
  cents,
  ROW_TYPE_COLUMN,
  type Column,
  type DownloadBuilder,
  type Row,
  type RowType,
} from "@/lib/downloads/types";
import type {
  BudgetData,
  BudgetFundingSource,
  BudgetNode,
  BudgetNodeSource,
} from "@/types";

const ROUTE = "/secretariat/programme-budget";

/**
 * Entities that the source names without a figure. They are not rows. A new
 * entry stops the build, so that the README note stays true.
 */
const KNOWN_OMISSIONS: Record<string, readonly string[]> = {
  "expenditure-2025": [
    "Extraordinary Chambers in the Courts of Cambodia",
    "Residual Special Court for Sierra Leone",
  ],
};

/**
 * Root minus the sum of its parts that the source prints (USD). The 2025
 * expenditure total in A/81/6 is 100 USD more than the sum of its parts.
 */
const KNOWN_ROOT_DIFFERENCES: Record<string, number> = {
  "expenditure-2025": 100,
};

const PROGRAMME_BUDGET_COLUMNS: readonly Column[] = [
  {
    key: "stage",
    type: "text",
    description:
      "Budget stage: proposed, approved or expenditure. Each stage comes from a different budget document.",
  },
  {
    key: "budget_year",
    type: "year",
    description: "Calendar year of the budget or the expenditure.",
  },
  {
    key: "source_edition",
    type: "year",
    description:
      "Edition of the proposed programme budget that prints the figure: the edition of the same year for proposed figures, the next edition for approved figures and the edition two years later for expenditure.",
  },
  {
    key: "source_document",
    type: "text",
    description: "Symbol of the budget document, for example A/81/6.",
  },
  {
    key: "node_id",
    type: "text",
    description:
      "Identifier of the row in the budget tree for this stage and year.",
  },
  {
    key: "parent_id",
    type: "text",
    description: "node_id of the row one level up. Empty for the whole budget.",
  },
  {
    key: "level",
    type: "text",
    description:
      "Level in the tree: whole, part, section, budget_unit or detail. Each level already includes the amounts of the level below.",
  },
  {
    key: "kind",
    type: "text",
    description:
      "What the budget document calls the row: whole, part, section, entity, programme, component, subprogramme or allocation (a section-wide or unitemized amount).",
  },
  {
    key: "part_code",
    type: "text",
    description:
      "Code of the budget part that contains the row, for example VI.",
  },
  {
    key: "section_code",
    type: "text",
    description: "Number of the budget section that contains the row.",
  },
  {
    key: "code",
    type: "text",
    description:
      "Code that the budget document prints for the row, if it has one.",
  },
  { key: "label", type: "text", description: "Name of the row." },
  {
    key: "path",
    type: "text",
    description:
      "Names of the row and of all rows above it, separated by “ > ”. Rows are in tree order.",
  },
  {
    key: "is_leaf",
    type: "boolean",
    description: "True if the row has no rows below it.",
  },
  {
    key: "entity",
    type: "text",
    description:
      "Acronym (or name) of the organization that the budget data links to the row, if any.",
  },
  {
    key: "entity_relationship",
    type: "text",
    description:
      "Why the row has this entity: direct_financial_entity (the document prints the entity as this row), section_owner (the entity owns the whole section) or organizational_unit.",
  },
  {
    key: "separate_budget",
    type: "text",
    description:
      "UN Women (section 17), UNHCR (section 25) or UNRWA (section 26), which have budgets of their own. The page can leave out their extrabudgetary expenditure.",
  },
  {
    key: "regular_budget_usd",
    type: "usd",
    description: "Regular budget amount in US dollars.",
  },
  {
    key: "other_assessed_usd",
    type: "usd",
    description:
      "Other assessed expenditure in US dollars. Expenditure stage only.",
  },
  {
    key: "extrabudgetary_usd",
    type: "usd",
    description:
      "Extrabudgetary expenditure in US dollars, including the US dollar equivalent of amounts printed in Swiss francs (see chf_amount). Expenditure stage only.",
  },
  {
    key: "all_sources_usd",
    type: "usd",
    description:
      "Expenditure from all funding sources, as the page shows it when all three sources are selected. Expenditure stage only.",
  },
  {
    key: "chf_amount",
    type: "chf",
    description:
      "The part of extrabudgetary_usd that the budget document prints in Swiss francs, given in CHF. It repeats at each level above an ITC row, so don’t sum it across levels. extrabudgetary_usd already includes it.",
  },
  {
    key: "chf_per_usd",
    type: "rate",
    description:
      "Rate (CHF per US dollar) used to convert chf_amount to US dollars: the rate that the budget document applies to the same year’s expenditure.",
  },
  {
    key: "chf_rate_source",
    type: "text",
    description: "Document and page that print the rate.",
  },
  ...(
    [
      ["regular_budget", "regular budget"],
      ["other_assessed", "other assessed"],
      ["extrabudgetary", "extrabudgetary"],
    ] as const
  ).flatMap(([source, name]): Column[] => [
    {
      key: `${source}_children_sum_usd`,
      type: "usd",
      description: `Sum of the ${name} amounts of the rows one level down, where it can be checked. Empty for rows that have no rows below them or no ${name} amount.`,
    },
    {
      key: `${source}_children_difference_usd`,
      type: "usd",
      description: `${source}_usd minus ${source}_children_sum_usd. Where this is not 0, either the printed totals in the source do not add up or the source does not itemize part of the amount.`,
    },
  ]),
  ...(
    [
      ["regular_budget", "regular budget"],
      ["other_assessed", "other assessed"],
      ["extrabudgetary", "extrabudgetary"],
    ] as const
  ).flatMap(([source, name]): Column[] => [
    {
      key: `${source}_source`,
      type: "text",
      description: `Document and PDF page that print the ${name} amount, for example “A/81/6 (Sect. 24), page 50”. Where the amount is calculated from several printed figures, all their documents and pages, separated by “; ”. Empty if the row has no ${name} amount.`,
    },
    {
      key: `${source}_source_url`,
      type: "text",
      description: `Link to each document in ${source}_source, at the first page cited, separated by spaces.`,
    },
  ]),
  {
    key: "all_sources_basis",
    type: "text",
    description:
      "Where all_sources_usd comes from: printed (the budget document prints the total of all funding sources), sum_of_funding_sources (the document prints no such total, so it is the sum of the funding-source amounts) or includes_chf_conversion (the sum includes an amount converted from Swiss francs, see chf_amount). Expenditure stage only.",
  },
  {
    key: "notes",
    type: "text",
    description:
      "Note on the figure, as the detail panel shows it: for example a reviewed correction of the source or what a printed amount includes.",
  },
  {
    ...ROW_TYPE_COLUMN,
    description:
      "reported_named if every funding-source amount in the row is a single printed figure, derived_total if one of them is a sum of printed figures, and calculated_balance if one of them is a calculated remainder. The columns ending in _source give the documents and pages of these figures.",
  },
];

const ROLE_SUFFIXES: Record<string, string> = {
  "supporting row for calculated total": "part of a calculated total",
  "supporting reference for calculated remainder":
    "part of a calculated remainder",
  "printed in CHF": "printed in CHF",
};

/** The role of a reference, from its label ("regular budget — …"). */
function referenceRole(source: BudgetNodeSource): string {
  const suffix = source.label?.split(" — ")[1];
  if (suffix === undefined) return "printed figure";
  const role = ROLE_SUFFIXES[suffix];
  if (!role) throw new Error(`Unknown reference label: ${source.label}`);
  return role;
}

/** The row type of a node, from the roles of the references of its amounts. */
function nodeRowType(roles: readonly string[]): RowType {
  if (roles.includes("part of a calculated remainder"))
    return "calculated_balance";
  if (roles.includes("part of a calculated total")) return "derived_total";
  return "reported_named";
}

function buildStageYear(
  data: BudgetData,
  stage: BudgetStage,
  year: number,
  rows: Row[],
): number {
  const key = `${stage}-${year}`;
  const { meta } = data;
  if (meta.stream !== "ppb" || meta.measure !== stage || meta.year !== year)
    throw new Error(
      `budget-ppb-${key}: meta says ${meta.stream} ${meta.measure} ${meta.year}`,
    );
  const metric = meta.metrics?.[stage];
  if (!metric) throw new Error(`budget-ppb-${key}: no metrics.${stage}`);

  const omitted = (meta.omitted ?? []).map((item) => item.label).sort();
  const expectedOmitted = [...(KNOWN_OMISSIONS[key] ?? [])].sort();
  if (JSON.stringify(omitted) !== JSON.stringify(expectedOmitted))
    throw new Error(
      `budget-ppb-${key}: omitted entities changed (${omitted.join(", ") || "none"}); update the README note`,
    );
  for (const item of meta.omitted ?? [])
    if (Object.keys(item.values).length)
      throw new Error(`budget-ppb-${key}: omitted ${item.label} has figures`);

  const children = new Map<string, BudgetNode[]>();
  let root: BudgetNode | undefined;
  for (const node of data.nodes) {
    if (node.parentId === null) {
      if (root) throw new Error(`budget-ppb-${key}: two roots`);
      root = node;
    } else {
      const list = children.get(node.parentId) ?? [];
      list.push(node);
      children.set(node.parentId, list);
    }
  }
  if (!root) throw new Error(`budget-ppb-${key}: no root`);

  const values = (node: BudgetNode) => node.metricValues?.[stage] ?? {};
  const hasFigures = (node: BudgetNode) =>
    Object.values(values(node)).some((value) => value !== undefined);
  const allSources = (node: BudgetNode) =>
    node.allSourcesAmount ??
    sum(Object.values(values(node)).filter((value) => value !== undefined));

  // Control: the whole equals the sum of its parts, for each funding source.
  const parts = children.get(root.id) ?? [];
  if (parts.some((part) => part.tier !== "part"))
    throw new Error(`budget-ppb-${key}: a child of the root is not a part`);
  const rootValues = values(root);
  for (const source of BUDGET_FUNDING_SOURCES) {
    const total = rootValues[source];
    if (total === undefined) continue;
    const partsSum = sum(parts.map((part) => values(part)[source] ?? 0));
    const known = source === "regular_budget" ? KNOWN_ROOT_DIFFERENCES[key] : 0;
    checkControl(
      `budget-ppb-${key} ${source}: parts`,
      partsSum + (known ?? 0),
      total,
      1,
    );
  }
  if (stage === "expenditure") {
    checkControl(
      `budget-ppb-${key}: all sources, parts`,
      sum(parts.map(allSources)) + (KNOWN_ROOT_DIFFERENCES[key] ?? 0),
      allSources(root),
      1,
    );
    checkControl(`budget-ppb-${key}: meta.total`, allSources(root), meta.total);
  } else {
    checkControl(
      `budget-ppb-${key}: meta.total`,
      rootValues.regular_budget ?? NaN,
      meta.total,
    );
  }

  let skipped = 0;
  const visit = (
    node: BudgetNode,
    labels: string[],
    partCode: string | null,
    sectionCode: string | null,
  ) => {
    const path = [...labels, node.label];
    const part = node.tier === "part" ? node.code : partCode;
    const section = node.tier === "section" ? node.code : sectionCode;
    const kids = children.get(node.id) ?? [];
    const nodeValues = values(node);
    for (const source of Object.keys(nodeValues))
      if (!BUDGET_FUNDING_SOURCES.includes(source as BudgetFundingSource))
        throw new Error(`budget-ppb-${key}: unknown funding source ${source}`);
    if (
      stage !== "expenditure" &&
      Object.keys(nodeValues).some((source) => source !== "regular_budget")
    )
      throw new Error(
        `budget-ppb-${key} ${node.id}: ${stage} has a funding source other than the regular budget`,
      );

    if (!hasFigures(node)) {
      // The source prints no figure for this row at this stage. The page
      // draws nothing for it.
      if (kids.some(hasFigures))
        throw new Error(
          `budget-ppb-${key} ${node.id}: no figures, but rows below it have figures`,
        );
      skipped += 1;
    } else {
      const roles: string[] = [];
      const sourceColumns: Row = {};
      for (const source of BUDGET_FUNDING_SOURCES) {
        if (nodeValues[source] === undefined) continue;
        const references = node.metricSources?.[stage]?.[source] ?? [];
        if (!references.length)
          throw new Error(
            `budget-ppb-${key} ${node.id}: no reference for ${source}`,
          );
        for (const reference of references)
          roles.push(referenceRole(reference));
        Object.assign(sourceColumns, citationColumns(source, references));
      }

      const breakdown = node.breakdowns?.regular_budget;
      if (kids.length && nodeValues.regular_budget !== undefined && !breakdown)
        throw new Error(
          `budget-ppb-${key} ${node.id}: no regular-budget breakdown`,
        );
      const chf = node.chf;
      if (chf && stage !== "expenditure")
        throw new Error(
          `budget-ppb-${key} ${node.id}: CHF outside expenditure`,
        );
      const chfPerUsd = chf ? Number(chf.chfPerUsd) : null;
      if (chfPerUsd !== null && !(chfPerUsd > 0))
        throw new Error(`budget-ppb-${key} ${node.id}: bad CHF rate`);
      const entity = node.entity;
      rows.push({
        stage,
        budget_year: year,
        source_edition: metric.sourceEdition ?? meta.sourceEdition ?? null,
        source_document: metric.sourceDocument ?? meta.sourceDocument ?? null,
        node_id: node.id,
        parent_id: node.parentId,
        level: node.tier,
        kind: node.kind,
        part_code: part,
        section_code: section,
        code: node.code,
        label: node.label,
        path: path.join(" > "),
        is_leaf: kids.length === 0,
        entity: entity ? (entity.acronym ?? entity.name) : null,
        entity_relationship: entity?.relationship ?? null,
        separate_budget:
          section !== null ? (SEPARATE_BUDGET_SECTIONS[section] ?? null) : null,
        regular_budget_usd: cents(nodeValues.regular_budget),
        other_assessed_usd: cents(nodeValues.other_assessed),
        extrabudgetary_usd: cents(nodeValues.extrabudgetary),
        all_sources_usd:
          stage === "expenditure" ? cents(allSources(node)) : null,
        chf_amount: chf ? cents(chf.amount) : null,
        chf_per_usd: chfPerUsd,
        chf_rate_source: chf
          ? `${chf.rateSource.symbol}, page ${singlePage(chf.rateSource) ?? "?"}: ${chf.rateSource.columnHeader} (${chf.rateSource.url})`
          : null,
        ...childrenColumns(node, kids.length > 0, nodeValues),
        ...BUDGET_FUNDING_SOURCES.reduce<Row>(
          (columns, source) => ({
            ...columns,
            [`${source}_source`]: sourceColumns[`${source}_source`] ?? null,
            [`${source}_source_url`]:
              sourceColumns[`${source}_source_url`] ?? null,
          }),
          {},
        ),
        all_sources_basis:
          stage === "expenditure" ? allSourcesBasis(node, key) : null,
        notes:
          [budgetNoteText(node.note), node.basisNote?.text]
            .filter(Boolean)
            .join(" ") || null,
        row_type: nodeRowType(roles),
      });
    }
    for (const kid of kids) visit(kid, path, part, section);
  };
  visit(root, [], null, null);
  return skipped;
}

const ALL_SOURCES_BASES: Record<string, string> = {
  printed: "printed",
  derived: "sum_of_funding_sources",
  derived_available_funding_sum: "sum_of_funding_sources",
  usd_equivalent_with_chf_budget_rate_conversion: "includes_chf_conversion",
};

/** Where the all-sources amount comes from, in plain words. */
function allSourcesBasis(node: BudgetNode, key: string): string {
  const basis = ALL_SOURCES_BASES[node.basis];
  if (!basis)
    throw new Error(`budget-ppb-${key} ${node.id}: basis ${node.basis}`);
  return basis;
}

/**
 * Document and pages of one funding-source amount, one entry per document in
 * the order of the references, and a link to each at its first page.
 */
function citationColumns(
  source: BudgetFundingSource,
  references: readonly BudgetNodeSource[],
): Row {
  const documents = new Map<string, { url: string; pages: number[] }>();
  for (const reference of references) {
    const url = reference.url?.split("#")[0];
    if (!reference.symbol || !url)
      throw new Error(`Reference without document: ${reference.label}`);
    const entry = documents.get(reference.symbol) ?? { url, pages: [] };
    if (entry.url !== url) throw new Error(`Two links for ${reference.symbol}`);
    const page = singlePage(reference);
    if (page !== null && !entry.pages.includes(page)) entry.pages.push(page);
    documents.set(reference.symbol, entry);
  }
  const cited = [...documents].map(([symbol, { url, pages }]) => {
    const sorted = [...pages].sort((a, b) => a - b);
    return {
      text: sorted.length
        ? `${symbol}, ${sorted.length > 1 ? "pages" : "page"} ${sorted.join(", ")}`
        : symbol,
      url: sorted.length ? `${url}#page=${sorted[0]}` : url,
    };
  });
  return {
    [`${source}_source`]: cited.map(({ text }) => text).join("; "),
    [`${source}_source_url`]: cited.map(({ url }) => url).join(" "),
  };
}

/** Children sum and difference of each funding source that the row has. */
function childrenColumns(
  node: BudgetNode,
  hasChildren: boolean,
  nodeValues: Partial<Record<BudgetFundingSource, number>>,
): Row {
  const row: Row = {};
  for (const source of BUDGET_FUNDING_SOURCES) {
    const breakdown =
      hasChildren && nodeValues[source] !== undefined
        ? node.breakdowns?.[source]
        : undefined;
    if (hasChildren && nodeValues[source] !== undefined && !breakdown)
      throw new Error(`${node.id}: no ${source} breakdown`);
    row[`${source}_children_sum_usd`] = breakdown
      ? cents(breakdown.childAmount)
      : null;
    row[`${source}_children_difference_usd`] = breakdown
      ? cents(breakdown.difference)
      : null;
  }
  return row;
}

export const programmeBudget: DownloadBuilder = {
  route: ROUTE,
  notes: [
    "The rows form a tree, and each level already includes the amounts of the level below. To get a total, take the row one level up or add the rows of a single level. Don’t add rows from different levels or stages.",
    "The “By entity” view on the page is a regrouping of these rows by entity, and this file doesn’t include it.",
    "Proposed and approved figures cover the regular budget only. The budget documents also print other assessed and extrabudgetary estimates, but these files carry them for expenditure only.",
    "Each stage comes from a different edition of the proposed programme budget: proposed figures from the edition of the budget year, approved figures from the next edition and expenditure from the edition two years later. The column source_edition says which.",
    "The budget documents print some extrabudgetary expenditure of the International Trade Centre (ITC) in Swiss francs (CHF). This amount is divided by the rate that the same budget document applies to that year’s expenditure: a footnote to the ITC resource table gives the United Nations share of the expenditure in CHF and in US dollars (for 2025, SwF 18,725,200 equal to $22,500,100, a rate of 0.8322). The result is in extrabudgetary_usd. The printed CHF figure and the rate are in chf_amount and chf_per_usd. These are US dollar equivalents, not US dollar amounts that the source reports.",
    "The file leaves out rows for which the source prints no figure at a given stage. The 2025 expenditure document gives no separate figures for the Extraordinary Chambers in the Courts of Cambodia and the Residual Special Court for Sierra Leone; their expenditure is in one combined row in section 8 (“… (combined expenditure)”).",
    "In the 2025 expenditure (A/81/6), the printed regular budget total is 100 US dollars higher than the sum of the printed parts. The file keeps both figures.",
    "The columns regular_budget_source, other_assessed_source and extrabudgetary_source give the document and PDF page of each figure.",
  ],
  build(reader) {
    const rows: Row[] = [];
    const releases = new Set<string>();
    for (const stage of STAGES) {
      for (const year of routeStageYears(ROUTE, stage)) {
        const data = withPrintedLabels(
          reader.json<BudgetData>(`budget-ppb-${stage}-${year}.json`),
        );
        releases.add(data.meta.source.release);
        buildStageYear(data, stage, year, rows);
      }
    }
    return {
      tables: [
        {
          name: "programme_budget",
          description:
            "One row of the programme budget tree (whole, part, section, budget unit or detail) for one stage and year.",
          columns: PROGRAMME_BUDGET_COLUMNS,
          rows,
        },
      ],
      sourceDates: [...releases].map((value) => ({
        label: "Programme budget data release",
        value,
      })),
    };
  },
};
