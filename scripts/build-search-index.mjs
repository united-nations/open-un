// Build the omni-search index from the static datasets.
//
//   node scripts/build-search-index.mjs          write public/data/search-index.json
//   node scripts/build-search-index.mjs --check  fail if the committed file is stale
//
// Each record names its targets as [drawer, value, years(, label)] or
// ["page", path, label]; src/lib/deepLinks.ts turns them into links. Every
// target is a drawer or page that is enabled in the `extended` profile. `years`
// lists the calendar years in which the page can open the value
// (peacekeeping: the year in which the July–June cycle ends), e.g.
// "2011-2025" or "2019,2021-2025". Values never carry a year: search opens
// the reader's global year. The browser drops targets that its build
// profile disables.
//
// Joins are exact: Member States by name, the aliases in
// src/lib/search/member-states.json and ISO3. Nothing is matched by a guess.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const OUTPUT = "public/data/search-index.json";

process.env.NEXT_PUBLIC_SITE_VARIANT = "extended";

function read(file) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
}

/** Short names that people type; search aliases only, never a data join. */
const COMMON_NAMES = {
  "Bolivia (Plurinational State of)": ["Bolivia"],
  "Côte d'Ivoire": ["Ivory Coast"],
  "Democratic People's Republic of Korea": ["North Korea", "DPRK"],
  "Democratic Republic of the Congo": ["DR Congo", "DRC"],
  "Iran (Islamic Republic of)": ["Iran"],
  "Lao People's Democratic Republic": ["Laos"],
  "Micronesia (Federated States of)": ["Micronesia"],
  "Republic of Korea": ["South Korea"],
  "Republic of Moldova": ["Moldova"],
  "Russian Federation": ["Russia"],
  "Syrian Arab Republic": ["Syria"],
  Türkiye: ["Turkey"],
  "United Kingdom of Great Britain and Northern Ireland": ["UK"],
  "United Republic of Tanzania": ["Tanzania"],
  "United States of America": ["United States", "USA", "US"],
  "Venezuela (Bolivarian Republic of)": ["Venezuela"],
};

/**
 * Other names of a Secretariat entity code; search aliases only, never a
 * data join. The resident coordinator system (RCS, as the budget names the
 * unit) includes the Development Coordination Office.
 */
const SECRETARIAT_SEARCH_ALIASES = {
  RCS: ["DCO", "Development Coordination Office"],
};

/** Pages that the nav lists only as aliases of a tab. */
const SUBPAGE_LABELS = {
  "/system/contributors/assessments": "Assessed contributions",
  "/secretariat/programme-budget/contributors": "Programme budget contributors",
  "/secretariat/peacekeeping-budget/contributors":
    "Peacekeeping budget contributors",
  "/secretariat/peacekeeping-budget/peace-operations": "Peace operations",
  "/secretariat/trust-funds/contributors": "Trust fund contributors",
};

/** What people call a page; search aliases only. */
const PAGE_ALIASES = {
  "/system/contributors/assessments": [
    "assessments",
    "assessed contributions",
    "outstanding assessments",
    "arrears",
    "unpaid assessments",
    "liquidity",
  ],
  "/system/pooled-funds": [
    "pooled funds",
    "MPTF",
    "Multi-Partner Trust Fund Office",
    "joint programmes",
    "OCHA pooled funds",
    "humanitarian pooled funds",
    "country-based pooled funds",
    "CBPF",
    "CERF",
  ],
  "/system/activities": [
    "activities",
    "projects",
    "IATI",
    "International Aid Transparency Initiative",
  ],
  "/secretariat/programme-budget": ["regular budget", "PPB"],
  "/secretariat/programme-budget/contributors": [
    "regular budget assessments",
    "assessments",
    "honour roll",
    "honor roll",
    "outstanding contributions",
    "arrears",
    "unpaid assessments",
    "liquidity",
    "scale of assessments",
  ],
  "/secretariat/peacekeeping-budget/contributors": [
    "peacekeeping assessments",
    "assessments",
    "arrears",
  ],
  "/secretariat/trust-funds": ["extrabudgetary", "XB"],
  // The menu calls this page "Methodology".
  "/about": ["methodology", "sources", "data sources", "disclaimer"],
};

function uniq(values) {
  return [...new Set(values.filter(Boolean))];
}

export async function buildSearchIndex() {
  const { moduleAt } = await import("../src/lib/tests/moduleAt.mjs");
  const cwd = process.cwd();
  process.chdir(ROOT);
  let navigation, functions, deepLinks, searchLib, aliasLib, personnelLib;
  try {
    navigation = await moduleAt("src/lib/navigation.ts");
    functions = await moduleAt("src/lib/functions.ts");
    deepLinks = await moduleAt("src/lib/deepLinks.ts");
    searchLib = await moduleAt("src/lib/search/index.ts");
    aliasLib = await moduleAt("src/lib/search/aliases.ts");
    personnelLib = await moduleAt("src/lib/personnel.ts");
  } finally {
    process.chdir(cwd);
  }
  const {
    isRouteEnabled,
    SYSTEM_NAV,
    SECRETARIAT_NAV,
    SYSTEM_CONTRIBUTOR_NAV,
  } = navigation;
  const { personnelValue, staffCountryValue } = deepLinks;
  const { compactYears, fold } = searchLib;
  const { describedAcronyms, hasAcronymWord, nameInitials } = aliasLib;

  const manifest = read("public/data/manifest.json");
  const yearsOf = (dataset) => {
    const years = manifest[dataset]?.years;
    if (!Array.isArray(years) || !years.length)
      throw new Error(`manifest: no years for ${dataset}`);
    return [...years].sort((a, b) => a - b);
  };
  const inputs = {};
  const readInput = (file, dataset) => {
    inputs[file] = dataset;
    return read(file);
  };
  const loadStatic = (file) => readInput(file, "static");
  /**
   * One dataset over all its years. `items(data, year)` yields [value, info]; the
   * result maps each value to the calendar years with it (peacekeeping:
   * `shift` 1, the year in which the cycle ends) and the info of its
   * latest year.
   */
  const across = (dataset, stem, items, { shift = 0, years } = {}) => {
    const out = new Map();
    for (const year of years ?? yearsOf(dataset)) {
      const data = readInput(`public/data/${stem}-${year}.json`, dataset);
      for (const [value, info] of items(data, year)) {
        const entry = out.get(value) ?? { years: new Set() };
        entry.years.add(year + shift);
        entry.info = info;
        out.set(value, entry);
      }
    }
    return out;
  };
  /** Union of several `across` results (budget stages). */
  const merged = (...maps) => {
    const out = new Map();
    for (const map of maps)
      for (const [value, { years, info }] of map) {
        const entry = out.get(value) ?? { years: new Set() };
        for (const year of years) entry.years.add(year);
        // The latest stage file wins for the label.
        if (!entry.info || Math.max(...years) >= entry.latest) {
          entry.info = info;
          entry.latest = Math.max(...years);
        }
        out.set(value, entry);
      }
    return out;
  };
  const target = (drawer, value, years, label) =>
    label
      ? [drawer, value, compactYears(years), label]
      : [drawer, value, compactYears(years)];

  // The displayed short names of Secretariat entities (VRA -> OVRA); the
  // old forms stay searchable as aliases.
  const SHORT_NAMES = loadStatic(
    "data/secretariat-taxonomies.json",
  ).entity_short_names;
  const shortName = (code) => SHORT_NAMES[code] ?? code;
  const oldForms = (short) =>
    short
      ? Object.keys(SHORT_NAMES).filter((code) => SHORT_NAMES[code] === short)
      : [];

  const records = new Map();
  const add = (record) => {
    if (records.has(record.id)) throw new Error(`duplicate id ${record.id}`);
    records.set(record.id, record);
    return record;
  };
  /**
   * Acronyms that a description gives in parentheses and that fit the
   * label become aliases ("CRAF" for the Complex Risk Analytics Fund). With
   * `initials`, a record without a known acronym gets the initials of its
   * label as an exact-only alias.
   */
  const addDerivedAliases = (
    record,
    description,
    { initials = false } = {},
  ) => {
    const acronyms = description
      ? describedAcronyms(description, record.label)
      : [];
    const known = new Set(
      [record.label, record.code, ...(record.aliases ?? [])]
        .filter(Boolean)
        .map(fold),
    );
    const added = acronyms.filter((acronym) => !known.has(fold(acronym)));
    if (added.length)
      record.aliases = uniq([...(record.aliases ?? []), ...added]);
    if (!initials || acronyms.length || hasAcronymWord(record.label)) return;
    const letters = nameInitials(record.label);
    if (letters && !known.has(fold(letters))) record.exactAliases = [letters];
  };

  // ---- Member States ---------------------------------------------------
  const crosswalk = loadStatic(
    "src/lib/search/member-states.json",
  ).memberStates;
  const stateByName = new Map();
  for (const state of crosswalk) {
    const record = add({
      id: `ms:${state.iso3}`,
      type: "memberState",
      label: state.name,
      code: state.iso3,
      aliases: uniq([
        state.iso2,
        ...state.aliases,
        ...(COMMON_NAMES[state.name] ?? []),
      ]),
      context: "Member State",
      targets: [],
    });
    for (const name of [state.name, ...state.aliases])
      stateByName.set(name, record);
  }
  for (const name of Object.keys(COMMON_NAMES))
    if (!stateByName.has(name)) throw new Error(`COMMON_NAMES: ${name}`);

  // ---- UN System organizations ----------------------------------------
  const entities = new Map(
    loadStatic("public/data/entities.json").map((e) => [e.entity, e]),
  );
  const organizations = merged(
    across("entitySpending", "entity-spending", (rows) =>
      rows.map((row) => [row.entity, null]),
    ),
    across("entityRevenue", "entity-revenue", (data) =>
      Object.keys(data).map((entity) => [entity, null]),
    ),
  );
  const staffOrgs = across("personnel", "personnel", (data) =>
    data.organizations.map((row) => [row.org, null]),
  );
  const orgRecords = new Map();
  for (const [code, { years }] of organizations) {
    const entity = entities.get(code);
    const long = entity?.entity_long;
    const record = add({
      id: `org:${code}`,
      type: "organization",
      label: long && long !== code ? long : code,
      code: long && long !== code ? code : undefined,
      context: entity?.system_grouping ?? undefined,
      targets: [target("organization", code, years)],
    });
    addDerivedAliases(record, entity?.entity_description);
    const staff = staffOrgs.get(code);
    if (staff)
      record.targets.push(
        target("personnel", personnelValue(code), staff.years),
      );
    orgRecords.set(code, record);
  }

  // ---- Secretariat entities ---------------------------------------------
  // Reviewed codes of one entity: budget editions and the overview spell
  // some codes differently. The overview aliases name the budget form; the
  // site's short names (VRA and OVRA, MICT and IRMCT) join the rest.
  const codeAliases = loadStatic(
    "data/secretariat-overview-classification.json",
  ).aliases;
  const sameCode = (code) => codeAliases[code] ?? shortName(code);
  /** The entity that a budget node is the budget of (not a section owner). */
  const entityOf = (node) =>
    node.entity?.acronym && node.entity.relationship !== "section_owner"
      ? node.entity
      : null;
  const ppbStages = [
    ["budgetPpb", "budget-ppb-expenditure"],
    ["budgetPpbApproved", "budget-ppb-approved"],
    ["budgetPpbProposed", "budget-ppb-proposed"],
  ];
  // Each node id split by the entity it is the budget of (an id can name
  // different entities in different budgets): per slice, the stages (index
  // in ppbStages) per year and the node of the latest year.
  const ppbSlices = new Map();
  const ppbNodes = merged(
    ...ppbStages.map(([dataset, stem], stage) =>
      across(dataset, stem, (data, year) => {
        const byId = new Map(data.nodes.map((node) => [node.id, node]));
        return data.nodes.map((node) => {
          const slices = ppbSlices.get(node.id) ?? new Map();
          const key = sameCode(entityOf(node)?.acronym ?? "");
          const slice = slices.get(key) ?? { stages: new Map(), year };
          slice.stages.set(
            year,
            (slice.stages.get(year) ?? new Set()).add(stage),
          );
          if (year >= slice.year) Object.assign(slice, { node, byId, year });
          slices.set(key, slice);
          ppbSlices.set(node.id, slices);
          return [node.id, { node, byId }];
        });
      }),
    ),
  );
  // Each year shows the fund title printed in that year (decision C7); the
  // record takes the latest title and finds the fund by the earlier ones.
  const trustFundTitles = new Map();
  const trustFundNodes = across(
    "budgetTrustFunds",
    "budget-trust-funds",
    (data) =>
      data.nodes.map((node) => {
        trustFundTitles.set(
          node.id,
          (trustFundTitles.get(node.id) ?? new Set()).add(node.label),
        );
        return [node.id, { node }];
      }),
  );
  /** The node of each entity acronym (latest year) in a budget. */
  const entityNodes = (nodes, isUnit) => {
    const out = new Map();
    for (const [id, entry] of nodes) {
      const code = isUnit(entry.info.node);
      if (!code) continue;
      const current = out.get(code);
      if (!current || Math.max(...entry.years) > Math.max(...current.years))
        out.set(code, { id, years: entry.years });
    }
    return out;
  };
  const ppbEntity = entityNodes(ppbNodes, (node) =>
    node.kind === "entity" && node.entity?.acronym
      ? sameCode(node.entity.acronym)
      : null,
  );
  const trustFundEntity = entityNodes(trustFundNodes, (node) =>
    node.tier === "budget_unit" && node.kind === "entity" && node.code
      ? sameCode(node.code)
      : null,
  );
  const matchedUnits = new Set();
  const secretariat = across(
    "secretariatOverview",
    "secretariat-overview",
    (data) => data.entities.map((entity) => [entity.code, entity]),
  );
  const actorRecords = new Map(orgRecords);
  for (const [code, { years, info: entity }] of secretariat) {
    const targets = [target("secretariatEntity", code, years)];
    for (const [drawer, units] of [
      ["budget", ppbEntity],
      ["trustFund", trustFundEntity],
    ]) {
      const unit = units.get(sameCode(code));
      if (!unit) continue;
      matchedUnits.add(unit.id);
      targets.push(target(drawer, unit.id, unit.years));
    }
    const org = orgRecords.get(code) ?? orgRecords.get(sameCode(code));
    if (org) {
      // Reports to CEB on its own and is part of the Secretariat overview.
      org.targets.push(...targets);
      if (fold(code) !== fold(org.code ?? org.label))
        org.aliases = uniq([...(org.aliases ?? []), code]);
      continue;
    }
    const short = shortName(code);
    const record = add({
      id: `sec:${code}`,
      type: "secretariatEntity",
      label: entity.name && entity.name !== short ? entity.name : short,
      code: entity.name && entity.name !== short ? short : undefined,
      aliases:
        short !== code || SECRETARIAT_SEARCH_ALIASES[code]
          ? uniq([
              ...(short !== code ? [code] : []),
              ...(SECRETARIAT_SEARCH_ALIASES[code] ?? []),
            ])
          : undefined,
      context: entity.primary_priority ?? undefined,
      targets,
    });
    addDerivedAliases(record, entities.get(code)?.entity_description);
    actorRecords.set(code, record);
  }

  // Organizations with staff data only (CEB, ICJ, JIU, UNJSPF, …): the
  // staff target joins the Secretariat entity record when there is one;
  // otherwise a record with the staff target alone. Profiles without the
  // staff drawer drop that target (and a record without another target).
  for (const [code, { years }] of staffOrgs) {
    if (orgRecords.has(code)) continue;
    const staffTarget = target("personnel", personnelValue(code), years);
    const actor = actorRecords.get(code);
    if (actor) {
      actor.targets.push(staffTarget);
      continue;
    }
    const entity = entities.get(code);
    const placed = personnelLib.STAFF_ORGANIZATION_GROUPS[code];
    const long = entity?.entity_long ?? placed?.name;
    const record = add({
      id: `org:${code}`,
      type: "organization",
      label: long && long !== code ? long : code,
      code: long && long !== code ? code : undefined,
      context: entity?.system_grouping ?? placed?.group,
      targets: [staffTarget],
    });
    addDerivedAliases(record, entity?.entity_description);
    actorRecords.set(code, record);
  }

  // ---- Contributors -------------------------------------------------------
  // UN entities that also make contributions: explicit names only.
  const contributorEntities = loadStatic(
    "src/lib/search/contributor-entities.json",
  ).contributors;
  const actorOf = (name) => {
    const code = contributorEntities[name];
    if (code === undefined) return undefined;
    const record = actorRecords.get(code);
    if (!record) throw new Error(`contributor-entities: no entity ${code}`);
    return record;
  };
  // One record per contributor name, whatever its letter case ("THE END
  // FUND" in CEB, "The End Fund" in the trust-fund schedules).
  const contributors = new Map();
  const contributorRecord = (name, context) => {
    const key = name.toLowerCase();
    let record = contributors.get(key);
    if (!record) {
      record = add({
        id: `contributor:${name}`,
        type: "contributor",
        label: name,
        context,
        targets: [],
      });
      contributors.set(key, record);
    }
    return record;
  };
  const AGGREGATE_CONTEXT = {
    reported_aggregate: "Contributor group reported by CEB",
    calculated_balance: "Calculated balance of a contributor category",
  };
  const donors = across("donors", "donors", (data) =>
    Object.entries(data).map(([name, donor]) => [name, donor]),
  );
  for (const [name, { years, info: donor }] of donors) {
    const state = stateByName.get(name);
    if (donor.status === "member" && !state)
      throw new Error(`CEB member ${name} is not in member-states.json`);
    const kind = donor.record_kind ?? "reported_named";
    if (kind !== "reported_named") {
      const context =
        name === "Unattributed"
          ? "Part of organization revenue not covered by contributor detail"
          : AGGREGATE_CONTEXT[kind];
      if (!context) throw new Error(`donors: record_kind ${kind} (${name})`);
      contributorRecord(name, context).targets.push(
        target("donor", name, years),
      );
      continue;
    }
    const actor = !state && actorOf(name);
    (state ?? actor ?? contributorRecord(name)).targets.push(
      target(
        "donor",
        name,
        years,
        actor ? "Contributions made to UN System organizations" : undefined,
      ),
    );
  }

  // As CEB_ASSESSMENT_DETAIL_YEARS (src/lib/cebAssessments.ts).
  const assessmentYears = yearsOf("cebAssessments").filter((year) =>
    [2024, 2025].includes(year),
  );
  for (const [id, { years, info: row }] of across(
    "cebAssessments",
    "ceb-assessments",
    (data) => data.contributors.map((row) => [row.id, row]),
    { years: assessmentYears },
  )) {
    const state =
      stateByName.get(row.name) ??
      row.aliases?.map((alias) => stateByName.get(alias)).find(Boolean);
    if (state) state.targets.push(target("assessment", id, years));
  }

  const names = (data) => data.contributors.map((row) => [row.name, row]);
  for (const [name, { years }] of across(
    "regularBudgetContributors",
    "regular-budget-contributors",
    names,
  )) {
    const state = stateByName.get(name);
    if (!state) throw new Error(`RB contributor ${name} not matched`);
    state.targets.push(target("regularBudgetContributor", name, years));
  }
  for (const [name, { years }] of across(
    "peacekeepingContributors",
    "peacekeeping-contributors",
    names,
    { shift: 1 },
  )) {
    const state = stateByName.get(name);
    if (!state) throw new Error(`PKO contributor ${name} not matched`);
    state.targets.push(target("peacekeepingContributor", name, years));
  }
  // Trust fund contributors are free-text names in the source; the export
  // gives one name per contributor in all years (decision C6). Every name is
  // searched in every year in which it contributes.
  for (const [name, { years }] of across(
    "trustFundContributors",
    "trust-fund-contributors",
    names,
  )) {
    const state = stateByName.get(name);
    const actor = !state && actorOf(name);
    (state ?? actor ?? contributorRecord(name)).targets.push(
      target(
        "trustFundContributor",
        name,
        years,
        actor ? "Contributions made to Secretariat trust funds" : undefined,
      ),
    );
  }

  // ---- Countries and areas ------------------------------------------------
  const stateByIso3 = new Map(crosswalk.map((s) => [s.iso3, s]));
  const countryRecord = (iso3, name, context) =>
    stateByIso3.has(iso3)
      ? records.get(`ms:${iso3}`)
      : (records.get(`country:${iso3}`) ??
        add({
          id: `country:${iso3}`,
          type: "country",
          label: name,
          code: iso3,
          context,
          targets: [],
        }));
  for (const [iso3, { years, info: country }] of across(
    "countryExpenses",
    "country-expenses",
    (rows) => rows.map((row) => [row.iso3, row]),
  ))
    countryRecord(iso3, country.name, country.region).targets.push(
      target("country", iso3, years),
    );
  for (const [iso3, { years, info: row }] of across(
    "personnel",
    "personnel",
    (data) => data.dutyStations.map((row) => [row.iso3, row]),
  )) {
    if (!iso3) continue;
    countryRecord(iso3, row.country, row.region).targets.push(
      target("staffInCountry", staffCountryValue(iso3), years),
    );
  }

  // A contributor that is a country or area (not a Member State) joins the
  // country record: by an entry in contributor-places.json, or by the same
  // folded name. One result per place, with the contributor targets.
  const contributorPlaces = loadStatic(
    "src/lib/search/contributor-places.json",
  ).contributors;
  for (const [name, iso3] of Object.entries(contributorPlaces)) {
    if (!contributors.has(name.toLowerCase()))
      throw new Error(`contributor-places: no contributor ${name}`);
    if (!records.has(`country:${iso3}`))
      throw new Error(`contributor-places: no country ${iso3} (${name})`);
  }
  const countryByName = new Map();
  for (const record of records.values())
    if (record.type === "country")
      countryByName.set(fold(record.label), record);
  for (const [key, record] of contributors) {
    const name = record.label;
    const iso3 = contributorPlaces[name];
    const place = iso3
      ? records.get(`country:${iso3}`)
      : countryByName.get(fold(name));
    if (!place) continue;
    place.targets.push(...record.targets);
    if (fold(name) !== fold(place.label))
      place.aliases = uniq([...(place.aliases ?? []), name]);
    records.delete(record.id);
    contributors.delete(key);
  }

  // ---- Programme budget: parts, sections, subprogrammes, units ----------
  // One record per budget line. Node ids change between budget years
  // (renamed or renumbered subprogrammes, special political missions that
  // moved from budget units to subprogrammes): such ids are merged into one
  // record with one target per id, never two ids for the same year.
  const sectionOf = (node, byId) => {
    let current = node;
    while (current && current.tier !== "section")
      current = byId.get(current.parentId);
    return current;
  };
  const maxYear = (item) => Math.max(...item.years);
  const minYear = (item) => Math.min(...item.years);
  /** > 0 if item a is newer: later last year, later first year, then id. */
  const newer = (a, b) =>
    maxYear(a) - maxYear(b) ||
    minYear(a) - minYear(b) ||
    (a.id > b.id ? 1 : -1);
  const latestOf = (items) => items.reduce((a, b) => (newer(b, a) > 0 ? b : a));
  /**
   * Budget targets of several node ids: each year opens one id, that of the
   * page's default stage (expenditure, then approved, then proposed), then
   * that of the newer id.
   */
  const budgetTargets = (items) => {
    const chosen = new Map();
    for (const item of items)
      for (const [year, stages] of item.stages) {
        const stage = Math.min(...stages);
        const current = chosen.get(year);
        if (
          !current ||
          stage < current.stage ||
          (stage === current.stage && newer(item, current.item) > 0)
        )
          chosen.set(year, { item, stage });
      }
    const yearsById = new Map();
    for (const [year, { item }] of chosen)
      yearsById.set(item, [...(yearsById.get(item) ?? []), year]);
    return [...yearsById]
      .sort(([a], [b]) => newer(b, a))
      .map(([item, years]) => target("budget", item.id, years));
  };
  /** Stage-years of an item, e.g. "0:2021". */
  const stageYears = (item) =>
    [...item.stages].flatMap(([year, stages]) =>
      [...stages].map((stage) => `${stage}:${year}`),
    );
  const CONTENT_STOP = new Set(["and", "for", "the", "of", "on", "in", "to"]);
  const contentWords = (label) =>
    new Set(
      fold(label)
        .split(" ")
        .filter((word) => word.length > 1 && !CONTENT_STOP.has(word)),
    );
  /** Renamed: equal, one contains the other, or half the words shared. */
  const similarLabels = (a, b) => {
    const fa = ` ${fold(a)} `;
    const fb = ` ${fold(b)} `;
    if (fa.includes(fb) || fb.includes(fa)) return true;
    const wa = contentWords(a);
    const wb = contentWords(b);
    const shared = [...wa].filter((word) => wb.has(word)).length;
    return shared * 2 >= new Set([...wa, ...wb]).size;
  };

  /**
   * Two subprogrammes of a section are one line if their years meet and
   * they have the same name, or the same unit and number and a similar
   * name. The caller checks that they are never in the same budget.
   */
  const sameLine = (a, b) =>
    minYear(a) <= maxYear(b) + 1 &&
    minYear(b) <= maxYear(a) + 1 &&
    (fold(a.node.label) === fold(b.node.label) ||
      (a.unit === b.unit &&
        a.node.code &&
        a.node.code === b.node.code &&
        similarLabels(a.node.label, b.node.label)));

  const ppbItems = [];
  for (const [id, slices] of ppbSlices)
    for (const { stages, node, byId } of slices.values()) {
      const years = new Set(stages.keys());
      const item = { id, years, stages, node, section: sectionOf(node, byId) };
      if (node.kind === "part" || node.kind === "section")
        ppbItems.push({ ...item, kind: node.kind });
      else if (node.kind === "subprogramme") {
        const parent = byId.get(node.parentId);
        const unit = byId.get(parent?.parentId);
        ppbItems.push({
          ...item,
          kind: "subprogramme",
          entity: entityOf(node),
          unit:
            unit?.kind === "entity"
              ? (unit.entity?.acronym ?? unit.label)
              : null,
          // The line above, e.g. "Conference management, Geneva": tells
          // apart lines of the same name.
          group: parent?.tier === "detail" ? parent.label : null,
        });
      } else if (node.tier === "budget_unit" && !matchedUnits.has(id))
        // A budget unit of the Entities view that is not a Secretariat entity.
        ppbItems.push({ ...item, kind: "unit", entity: entityOf(node) });
      else if (node.tier === "detail" && entityOf(node))
        // A line of an entity, e.g. a discontinued mission: a target of the
        // entity's record only.
        ppbItems.push({ ...item, kind: "line", entity: entityOf(node) });
    }
  // Groups: an entity's lines in all years; the subprogrammes of a section
  // that are one line (sameLine) and never in the same budget; otherwise
  // one node.
  const ppbGroups = new Map();
  const renamed = new Map();
  for (const item of ppbItems) {
    if (item.entity) {
      const key = `entity:${sameCode(item.entity.acronym)}`;
      ppbGroups.set(key, [...(ppbGroups.get(key) ?? []), item]);
    } else if (item.kind === "subprogramme" && item.section) {
      const key = item.section.code;
      renamed.set(key, [...(renamed.get(key) ?? []), item]);
    } else if (item.kind === "section") {
      // A renumbered section (29G "Administration, Nairobi" became 29D).
      const key = `section:${fold(item.node.label)}`;
      renamed.set(key, [...(renamed.get(key) ?? []), item]);
    } else ppbGroups.set(`id:${item.id}`, [item]);
  }
  const sameLabel = (a, b) =>
    minYear(a) <= maxYear(b) + 1 &&
    minYear(b) <= maxYear(a) + 1 &&
    fold(a.node.label) === fold(b.node.label);
  for (const [key, items] of renamed) {
    const groups = [];
    for (const item of [...items].sort(
      (a, b) => minYear(a) - minYear(b) || (a.id < b.id ? -1 : 1),
    )) {
      const own = new Set(stageYears(item));
      const open = groups.filter(
        (group) =>
          !group.some((other) =>
            stageYears(other).some((year) => own.has(year)),
          ),
      );
      // A line of the same name before a line of a similar name.
      const group =
        open.find((group) => group.some((other) => sameLabel(item, other))) ??
        (item.kind === "subprogramme"
          ? open.find((group) => group.some((other) => sameLine(item, other)))
          : undefined);
      if (group) group.push(item);
      else groups.push([item]);
    }
    groups.forEach((group, index) =>
      ppbGroups.set(`renamed:${key}#${index}`, group),
    );
  }
  const sameName = new Map();
  for (const group of ppbGroups.values()) {
    const listed = group.filter((item) => item.kind !== "line");
    if (!listed.length) continue;
    const latest = latestOf(listed);
    const { node, section } = latest;
    const targets = budgetTargets(group);
    const sectionText = section && `Section ${section.code}`;
    const numbers = uniq(
      listed
        .filter((item) => item.kind === "subprogramme")
        .map((item) => item.node.code),
    );
    const subprogramme =
      numbers.length === 1 ? `Subprogramme ${numbers[0]}` : "Subprogramme";
    let record;
    if (latest.kind === "part")
      record = {
        label: node.label,
        code: `Part ${node.code}`,
        aliases: [`Part ${node.code}`],
        context: "Part of the programme budget",
      };
    else if (latest.kind === "section")
      record = {
        label: node.label,
        code: `Section ${node.code}`,
        aliases: [`Section ${node.code}`],
        context: "Section of the programme budget",
      };
    else if (latest.kind === "subprogramme")
      record = {
        label: latest.entity?.name ?? node.label,
        code: latest.entity?.acronym,
        context: uniq([
          subprogramme,
          sectionText,
          latest.unit,
          section?.label,
        ]).join(" · "),
      };
    else
      record = {
        label: node.entity?.name ?? node.label,
        code: node.entity?.acronym ?? undefined,
        context: uniq(["Programme budget unit", sectionText]).join(" · "),
      };
    // Earlier names of the line stay searchable.
    const known = new Set(
      [record.label, record.code].filter(Boolean).map(fold),
    );
    const earlier = uniq(
      group.flatMap((item) => [
        item.node.label,
        ...(item.kind === "section" ? [`Section ${item.node.code}`] : []),
        item.entity?.acronym,
      ]),
    ).filter((label) => label && !known.has(fold(label)));
    const added = add({
      // An id that names two entities in different years: one record each.
      id: records.has(`ppb:${latest.id}`)
        ? `ppb:${latest.id}~${latest.entity?.acronym}`
        : `ppb:${latest.id}`,
      type: "budget",
      ...record,
      aliases: uniq([
        ...(record.aliases ?? []),
        ...earlier,
        ...oldForms(record.code),
      ]),
      targets,
    });
    const key = `${added.label}\u0000${added.context}`;
    sameName.set(key, [
      ...(sameName.get(key) ?? []),
      { record: added, group: latest.group, sectionLabel: section?.label },
    ]);
  }
  // Lines of the same name and context that are separate lines of the page
  // (e.g. Documentation services in New York, Geneva, Vienna and Nairobi):
  // the line above them tells them apart.
  for (const lines of sameName.values()) {
    if (lines.length < 2) continue;
    for (const { record, group, sectionLabel } of lines) {
      if (!group) continue;
      // In place of the section's name, which the section code gives.
      const parts = record.context.split(" · ");
      if (parts.at(-1) === sectionLabel) parts.pop();
      record.context = uniq([...parts, group]).join(" · ");
    }
  }

  // ---- Trust funds ------------------------------------------------------
  // Years without entity attribution (2017-2018) keep their funds in a
  // NOT_ATTRIBUTED group: those ids add a target to the fund's record from the
  // years with an entity, matched by fund code (or MPTF account), not a record.
  const NOT_ATTRIBUTED = /^trust-fund-entity:NOT_ATTRIBUTED:fund:(.+)$/;
  const unattributed = [];
  const fundKeyRecords = new Map();
  for (const [id, { years, info }] of trustFundNodes) {
    const { node } = info;
    if (node.detailGrouping && node.tier === "budget_unit") continue;
    if (node.tier === "detail" && NOT_ATTRIBUTED.test(id)) {
      unattributed.push([id, years, id.match(NOT_ATTRIBUTED)[1]]);
      continue;
    }
    if (node.tier === "detail") {
      const entity = id.match(/^trust-fund-entity:([^:]+):fund:/)?.[1];
      const earlier = [...trustFundTitles.get(id)].filter(
        (title) => title !== node.label,
      );
      const record = add({
        id: `tf:${id}`,
        type: "trustFund",
        label: node.label,
        aliases: earlier.length ? earlier : undefined,
        code: node.code ?? undefined,
        context: entity ? `Trust fund · ${shortName(entity)}` : "Trust fund",
        targets: [target("trustFund", id, years)],
      });
      // The description of the fund's latest year.
      addDerivedAliases(record, node.description, { initials: true });
      const fundKey = id.split(":fund:")[1];
      const known = fundKeyRecords.get(fundKey);
      if (!known || Math.max(...years) > Math.max(...known.years))
        fundKeyRecords.set(fundKey, { record, years });
    } else if (
      node.tier === "budget_unit" &&
      node.kind === "entity" &&
      !matchedUnits.has(id)
    ) {
      const short = node.entity?.acronym ?? node.code;
      add({
        id: `tf:${id}`,
        type: "trustFund",
        label: node.label,
        code: short && short !== node.label ? short : undefined,
        aliases: oldForms(short),
        context: "Trust funds of an entity",
        targets: [target("trustFund", id, years)],
      });
    }
  }

  for (const [id, years, fundKey] of unattributed) {
    const known = fundKeyRecords.get(fundKey);
    if (!known)
      throw new Error(`${id}: no fund record of a year with an entity`);
    known.record.targets.push(target("trustFund", id, years));
  }

  // ---- Peacekeeping missions -------------------------------------------
  const missions = merged(
    ...[
      ["budgetPko", "budget-pko-expenditure"],
      ["budgetPkoApproved", "budget-pko-approved"],
      ["budgetPkoProposed", "budget-pko-proposed"],
    ].map(([dataset, stem]) =>
      across(
        dataset,
        stem,
        (data) =>
          data.nodes
            // Accounts (support account, UNSOH, a mission in liquidation)
            // open on the same page, with the same hash.
            .filter(
              (node) => node.kind === "mission" || node.kind === "account",
            )
            .map((node) => [node.id, node]),
        // Years are the calendar years in which the July–June cycle ends.
        { shift: 1 },
      ),
    ),
  );
  for (const [id, { years, info: node }] of missions)
    add({
      id: `pko:${id}`,
      type: "peacekeepingMission",
      label: node.label,
      code: node.code ?? id,
      context: "Peacekeeping budget",
      targets: [target("peacekeepingMission", id, years)],
    });

  // ---- Pooled funds -------------------------------------------------------
  const mptfYears = across("pooledFunds", "pooled-funds", (data) =>
    Object.keys(data.funds).map((id) => [id, null]),
  );
  for (const fund of Object.values(
    loadStatic("public/data/pooled-funds.json").funds,
  )) {
    const entry = mptfYears.get(fund.id);
    // "-" is the source placeholder for rows without a fund (review M-11):
    // the amounts stay in the totals, but it is not a fund to search for.
    if (!entry || fund.id === "-") continue;
    const record = add({
      id: `fund:${fund.id}`,
      type: "pooledFund",
      label: fund.name,
      code: fund.id,
      context: uniq([
        "Pooled fund",
        "Multi-Partner Trust Fund Office",
        fund.category,
      ]).join(" · "),
      targets: [target("pooledFund", fund.id, entry.years)],
    });
    addDerivedAliases(record, fund.description, { initials: true });
  }
  const ochaYears = across("ochaFunds", "ocha-funds", (data) =>
    Object.keys(data.funds).map((id) => [id, null]),
  );
  const OCHA_FUND_TYPES = {
    CBPF: "Country-based pooled fund",
    CERF: "Central Emergency Response Fund",
  };
  for (const fund of Object.values(
    loadStatic("public/data/ocha-funds.json").funds,
  )) {
    const entry = ochaYears.get(fund.id);
    if (!entry) continue;
    const kind = OCHA_FUND_TYPES[fund.type];
    if (!kind) throw new Error(`ocha-funds: type ${fund.type}`);
    add({
      id: `ocha:${fund.id}`,
      type: "pooledFund",
      label: fund.type === "CBPF" ? `${fund.name} pooled fund` : fund.name,
      code: fund.type,
      aliases: fund.type === "CBPF" ? [fund.name] : undefined,
      context: `Pooled fund · Managed by OCHA · ${kind}`,
      targets: [target("ochaFund", fund.id, entry.years)],
    });
  }

  // ---- Goals and functions ------------------------------------------------
  const sdgYears = new Set(yearsOf("sdgExpenses"));
  for (const year of sdgYears)
    readInput(`public/data/sdg-expenses-${year}.json`, "sdgExpenses");
  for (const goal of loadStatic("public/data/sdgs.json")) {
    add({
      id: `sdg:${goal.number}`,
      type: "goal",
      label: `Goal ${goal.number}: ${goal.shortTitle}`,
      aliases: [`SDG ${goal.number}`, `SDG${goal.number}`, goal.shortTitle],
      targets: [target("goal", String(goal.number), sdgYears)],
    });
  }
  const functionYears = new Map();
  for (const row of loadStatic("public/data/function-expenses.json").data)
    for (const key of Object.keys(row.functions)) {
      const years = functionYears.get(key) ?? new Set();
      years.add(row.year);
      functionYears.set(key, years);
    }
  for (const item of functions.UN_FUNCTIONS) {
    const years = functionYears.get(item.key);
    if (!years) continue;
    add({
      id: `function:${item.key}`,
      type: "function",
      label: item.label,
      context: "UN System function",
      targets: [target("function", item.key, years)],
    });
  }

  // ---- Chart groups -------------------------------------------------------
  // Secretariat priority areas and UN System groupings: each opens its page
  // zoomed into that group of the treemap (`?group=`, src/lib/zoomParam.ts).
  const groupRecords = [
    [
      new Set(
        [...secretariat.values()]
          .map(({ info }) => info.primary_priority)
          .filter(Boolean),
      ),
      "priority",
      "/secretariat",
      "Secretariat overview",
      "UN Secretariat priority area",
      ["priority area", "priority areas"],
    ],
    [
      new Set(
        [...entities.values()]
          .filter((entity) => orgRecords.has(entity.entity))
          .map((entity) => entity.system_grouping)
          .filter(Boolean),
      ),
      "grouping",
      "/system/organizations",
      "Organizations",
      "UN System Chart grouping",
      ["UN System grouping", "UN System Chart"],
    ],
  ];
  for (const [
    names,
    prefix,
    path,
    pageLabel,
    context,
    aliases,
  ] of groupRecords) {
    for (const name of [...names].sort()) {
      add({
        id: `${prefix}:${name}`,
        type: "group",
        label: name,
        aliases,
        context,
        targets: [
          ["page", `${path}?group=${encodeURIComponent(name)}`, pageLabel],
        ],
      });
    }
  }

  // ---- Pages and questions ------------------------------------------------
  const pages = [
    ...SYSTEM_NAV.map((item) => [item.href, item.label, "UN System"]),
    ...SYSTEM_CONTRIBUTOR_NAV.filter(
      (item) => item.href.split("/").length > 3,
    ).map((item) => [item.href, item.label, "UN System · Contributors"]),
    ...SECRETARIAT_NAV.map((item) => [item.href, item.label, "UN Secretariat"]),
    ...Object.entries(SUBPAGE_LABELS).map(([href, label]) => [
      href,
      label,
      href.startsWith("/system") ? "UN System" : "UN Secretariat",
    ]),
    ["/about", "About the data", "Sources and method"],
    ["/about/faq", "Questions and answers", "Sources and method"],
  ];
  for (const [href, label, context] of pages) {
    if (records.has(`page:${href}`)) continue;
    add({
      id: `page:${href}`,
      type: "page",
      label,
      aliases: PAGE_ALIASES[href],
      context,
      targets: [["page", href, label]],
    });
  }
  const notes = loadStatic("src/lib/notes/generated/notes.json");
  for (const note of Object.values(notes)) {
    if (note.kind !== "faq") continue;
    add({
      id: `faq:${note.id}`,
      type: "question",
      label: note.question,
      aliases: note.aliases?.length ? note.aliases : undefined,
      context: "Question",
      targets: [["page", `/about/faq#faq-${note.id}`, "Answer"]],
    });
  }

  // ---- Finish: only enabled targets; drop records without one ----------
  const enabled = (target) =>
    isRouteEnabled(
      target[0] === "page"
        ? target[1].split("#")[0]
        : deepLinks.DRAWERS[target[0]].route,
    );
  for (const href of Object.keys(PAGE_ALIASES))
    if (!records.has(`page:${href}`)) throw new Error(`PAGE_ALIASES: ${href}`);
  // Trust funds whose id changed between years: one record, one target
  // per id. The browser opens the id of the reader's year. (Programme
  // budget lines are merged above, never two lines of the same budget.)
  const byName = new Map();
  for (const record of records.values()) {
    if (record.type !== "trustFund") continue;
    const key = `${record.type}\u0000${record.label}\u0000${record.context}`;
    const first = byName.get(key);
    if (!first) {
      byName.set(key, record);
      continue;
    }
    first.targets.push(...record.targets);
    for (const key of ["aliases", "exactAliases"])
      if (record[key])
        first[key] = uniq([...(first[key] ?? []), ...record[key]]);
    records.delete(record.id);
  }
  // Initials only where they name one record: not shared with another
  // record's initials, and not another record's code, alias or name.
  const initialsCount = new Map();
  const otherNames = new Map();
  for (const record of records.values()) {
    for (const name of record.exactAliases ?? [])
      initialsCount.set(fold(name), (initialsCount.get(fold(name)) ?? 0) + 1);
    for (const name of [record.label, record.code, ...(record.aliases ?? [])])
      if (name)
        otherNames.set(
          fold(name),
          (otherNames.get(fold(name)) ?? new Set()).add(record.id),
        );
  }
  for (const record of records.values())
    if (record.exactAliases)
      record.exactAliases = record.exactAliases.filter(
        (name) =>
          initialsCount.get(fold(name)) === 1 &&
          [...(otherNames.get(fold(name)) ?? [])].every(
            (id) => id === record.id,
          ),
      );
  const out = [];
  for (const record of records.values()) {
    record.targets = record.targets.filter(enabled);
    if (!record.targets.length) continue;
    for (const key of ["aliases", "exactAliases"])
      if (record[key] && !record[key].length) delete record[key];
    for (const key of ["code", "context"])
      if (record[key] === undefined || record[key] === "") delete record[key];
    out.push(record);
  }
  out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return {
    inputs: Object.fromEntries(
      Object.entries(inputs).sort(([a], [b]) => (a < b ? -1 : 1)),
    ),
    records: out,
  };
}

export function serialize(index) {
  return JSON.stringify(index) + "\n";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = serialize(await buildSearchIndex());
  const file = path.join(ROOT, OUTPUT);
  if (process.argv.includes("--check")) {
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== text) {
      console.error(
        `${OUTPUT} is stale. Run node scripts/build-search-index.mjs`,
      );
      process.exit(1);
    }
    console.log(`${OUTPUT} is fresh.`);
  } else {
    fs.writeFileSync(file, text);
    console.log(`Wrote ${OUTPUT}`);
  }
}
