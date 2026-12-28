import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";

// The index lists targets that are enabled in the `extended` profile.
process.env.NEXT_PUBLIC_SITE_VARIANT = "extended";
const { moduleAt } = await import("./moduleAt.mjs");
const { buildSearchIndex, serialize, OUTPUT } =
  await import("../../../scripts/build-search-index.mjs");
const { isRouteEnabled } = await moduleAt("src/lib/navigation.ts");
const { DRAWERS, DRAWER_KINDS, deepLinkHref } = await moduleAt(
  "src/lib/deepLinks.ts",
);
const {
  compactYears,
  expandYears,
  fold,
  prepare,
  search,
  targetYears,
  toLinkTarget,
  SEARCH_TYPES,
} = await moduleAt("src/lib/search/index.ts");

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const committedText = fs.readFileSync(OUTPUT, "utf8");
const index = JSON.parse(committedText);
const manifest = read("public/data/manifest.json");

test("the committed index is fresh and the build is deterministic", async () => {
  const first = serialize(await buildSearchIndex());
  const second = serialize(await buildSearchIndex());
  assert.equal(first, second);
  assert.equal(
    first,
    committedText,
    "Run node scripts/build-search-index.mjs and commit the result",
  );
});

test("the index stays small and ids are unique", () => {
  assert.ok(index.records.length <= 2500, `${index.records.length} records`);
  // Loaded on the first open of the search dialog only.
  const gzip = gzipSync(committedText, { level: 9 }).length;
  // Decision C6: every trust-fund contributor name is searchable (+7 KiB).
  assert.ok(gzip <= 90 * 1024, `${gzip} bytes gzip`);
  const ids = index.records.map((record) => record.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const record of index.records) {
    assert.ok(record.type in SEARCH_TYPES, record.id);
    assert.ok(record.label.trim(), record.id);
    assert.ok(record.targets.length > 0, record.id);
  }
  // 193 Member States, each with at least one data view.
  assert.equal(
    index.records.filter((record) => record.type === "memberState").length,
    193,
  );
});

/** Components reachable from a page through @/components imports. */
function reachableComponents(route) {
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file) || !fs.existsSync(file)) return;
    seen.add(file);
    const source = fs.readFileSync(file, "utf8");
    for (const [, name] of source.matchAll(
      /from "@\/components\/([A-Za-z/]+)"/g,
    ))
      visit(`src/components/${name}.tsx`);
  };
  visit(`src/app${route}/page.tsx`);
  return [...seen];
}

/** Hashes that components read through a constant: [file, constant]. */
const HASH_CONSTANTS = {
  "pko-mission": ["src/lib/peacekeepingBudget.ts", "PEACEKEEPING_SIDEBAR_HASH"],
  assessment: ["src/lib/cebAssessments.ts", "CEB_ASSESSMENTS_HASH"],
};

test("every drawer kind is a hash that a component of its page reads", () => {
  for (const kind of DRAWER_KINDS) {
    const { route, hash } = DRAWERS[kind];
    assert.ok(
      fs.existsSync(`src/app${route}/page.tsx`),
      `${kind}: no page at ${route}`,
    );
    assert.ok(isRouteEnabled(route), `${kind}: ${route} disabled in full`);
    const literal = new RegExp(`hashPrefix(: |=)"${hash}"`);
    const found = reachableComponents(route).some((file) => {
      const source = fs.readFileSync(file, "utf8");
      return (
        literal.test(source) ||
        (HASH_CONSTANTS[hash] &&
          fs
            .readFileSync(HASH_CONSTANTS[hash][0], "utf8")
            .includes(`${HASH_CONSTANTS[hash][1]} = "${hash}"`) &&
          new RegExp(`hashPrefix: ${HASH_CONSTANTS[hash][1]}\\b`).test(source))
      );
    });
    assert.ok(found, `${kind}: no component of ${route} reads #${hash}=`);
  }
});

/**
 * Independent check that the page can open each value in a year: the value
 * is in that year's data file. Peacekeeping years are the calendar years
 * in which the cycle ends (data file key: year - 1).
 */
function resolvers() {
  const cache = new Map();
  const file = (stem, year) => {
    const name = `public/data/${stem}-${year}.json`;
    if (!cache.has(name)) cache.set(name, read(name));
    return cache.get(name);
  };
  const tryFile = (stem, year) =>
    fs.existsSync(`public/data/${stem}-${year}.json`) ? file(stem, year) : null;
  const names = (data) => new Set(data.contributors.map((row) => row.name));
  const nodeIn = (stems, year, id) =>
    stems.some((stem) =>
      tryFile(stem, year)?.nodes.some((node) => node.id === id),
    );
  const goals = new Set(
    read("public/data/sdgs.json").map((g) => String(g.number)),
  );
  const functionRows = read("public/data/function-expenses.json").data;
  const ochaFunds = read("public/data/ocha-funds.json").funds;
  return {
    organization: (v, y) =>
      file("entity-spending", y).some((row) => row.entity === v) ||
      Object.hasOwn(file("entity-revenue", y), v),
    personnel: (v, y) => {
      const match = v.match(/^org\|(.+)\|all$/);
      return (
        Boolean(match) &&
        file("personnel", y).organizations.some((row) => row.org === match[1])
      );
    },
    staffInCountry: (v, y) => {
      const match = v.match(/^duty\|([A-Z]{3})\|all$/);
      return (
        Boolean(match) &&
        file("personnel", y).dutyStations.some((row) => row.iso3 === match[1])
      );
    },
    donor: (v, y) => Object.hasOwn(file("donors", y), v),
    assessment: (v, y) =>
      file("ceb-assessments", y).contributors.some((row) => row.id === v),
    country: (v, y) =>
      file("country-expenses", y).some((row) => row.iso3 === v),
    goal: (v, y) => goals.has(v) && manifest.sdgExpenses.years.includes(y),
    function: (v, y) =>
      functionRows.some((row) => row.year === y && v in row.functions),
    pooledFund: (v, y) => Object.hasOwn(file("pooled-funds", y).funds, v),
    ochaFund: (v, y) =>
      Object.hasOwn(ochaFunds, v) &&
      Object.hasOwn(file("ocha-funds", y).funds, v),
    activity: (v, y) =>
      file("iati-activities", y).activities.some(([id]) => id === v),
    secretariatEntity: (v, y) =>
      file("secretariat-overview", y).entities.some((e) => e.code === v),
    budget: (v, y) =>
      nodeIn(
        [
          "budget-ppb-expenditure",
          "budget-ppb-approved",
          "budget-ppb-proposed",
        ],
        y,
        v,
      ),
    regularBudgetContributor: (v, y) =>
      names(file("regular-budget-contributors", y)).has(v),
    peacekeepingMission: (v, y) =>
      nodeIn(
        [
          "budget-pko-expenditure",
          "budget-pko-approved",
          "budget-pko-proposed",
        ],
        y - 1,
        v,
      ),
    peacekeepingContributor: (v, y) =>
      names(file("peacekeeping-contributors", y - 1)).has(v),
    trustFund: (v, y) => nodeIn(["budget-trust-funds"], y, v),
    trustFundContributor: (v, y) =>
      names(file("trust-fund-contributors", y)).has(v),
  };
}

test("every target resolves to an enabled page and opens in its years", () => {
  const resolve = resolvers();
  const faqs = read("src/lib/notes/generated/notes.json");
  assert.deepEqual(Object.keys(resolve).sort(), [...DRAWER_KINDS].sort());
  for (const record of index.records) {
    for (const target of record.targets) {
      const link = toLinkTarget(target);
      const href = deepLinkHref(link);
      const route = href.split(/[?#]/)[0];
      assert.ok(href.startsWith("/") && route.endsWith("/"), href);
      assert.ok(isRouteEnabled(route), `${record.id}: ${route} disabled`);
      assert.ok(
        fs.existsSync(path.join("src/app", route, "page.tsx")),
        `${record.id}: no page for ${href}`,
      );
      if ("page" in link) {
        if (link.anchor) {
          const id = link.anchor.replace(/^faq-/, "");
          assert.equal(faqs[id]?.kind, "faq", `${record.id}: ${href}`);
        }
        continue;
      }
      const years = targetYears(target);
      assert.equal(compactYears(years), target[2], `${record.id}: years`);
      // The first and the latest year of each view.
      for (const year of new Set([years[0], years.at(-1)]))
        assert.ok(
          resolve[link.drawer](link.value, year),
          `${record.id}: ${link.drawer} cannot open ${link.value} in ${year}`,
        );
    }
  }
});

test("years: compact form and back", () => {
  assert.equal(
    compactYears([2025, 2019, 2021, 2022, 2023]),
    "2019,2021-2023,2025",
  );
  assert.deepEqual(expandYears("2019,2021-2023"), [2019, 2021, 2022, 2023]);
  assert.throws(() => expandYears("2023-2021"));
});

test("one record for an actor: OCHA with its budgets and its contributions", () => {
  const ocha = index.records.find((record) => record.id === "sec:OCHA");
  const drawers = new Set(ocha.targets.map((target) => target[0]));
  for (const drawer of [
    "secretariatEntity",
    "budget",
    "trustFund",
    "donor",
    "trustFundContributor",
  ])
    assert.ok(drawers.has(drawer), drawer);
  assert.ok(
    !index.records.some((record) => record.id === "contributor:UN OCHA"),
  );
});

test("deepLinkHref keeps the trailing slash and puts the year in ?year=", () => {
  assert.equal(
    deepLinkHref({ drawer: "organization", value: "WFP", year: 2025 }),
    "/system/organizations/?year=2025#entity=WFP",
  );
  assert.equal(
    deepLinkHref({
      drawer: "regularBudgetContributor",
      value: "Côte d'Ivoire",
    }),
    "/secretariat/programme-budget/contributors/#regular-budget-contributor=C%C3%B4te%20d'Ivoire",
  );
  assert.equal(
    deepLinkHref({ page: "/about/faq", anchor: "faq-total-un-cost" }),
    "/about/faq/#faq-total-un-cost",
  );
  assert.equal(
    deepLinkHref({ drawer: "secretariatEntity", value: "DPO", year: 2024 }),
    "/secretariat/?year=2024#secretariat-entity=DPO",
  );
});

const prepared = prepare(index.records);
const top = (query) => search(prepared, query)[0]?.records[0];

test("matcher: acronym, diacritics, section numbers and ISO codes", () => {
  assert.equal(fold("Côte d’Ivoire"), "cote divoire");
  assert.equal(top("WFP")?.id, "org:WFP");
  assert.equal(top("wfp")?.id, "org:WFP");
  assert.equal(top("cote")?.label, "Côte d'Ivoire");
  assert.equal(top("Section 3")?.id, "ppb:section-3");
  assert.equal(top("DEU")?.id, "ms:DEU");
  assert.equal(top("germ")?.id, "ms:DEU");
  assert.equal(top("SDG 4")?.id, "sdg:4");
  assert.equal(top("united kingdom")?.id, "ms:GBR");
  assert.deepEqual(search(prepared, "   "), []);
});

test("matcher ranks exact code over prefix over word start over substring", () => {
  const records = [
    { id: "a", type: "page", label: "Xylophone fund", targets: [] },
    { id: "b", type: "page", label: "Fund for xylo", targets: [] },
    { id: "c", type: "page", label: "Big funds", code: "XY", targets: [] },
    { id: "d", type: "page", label: "Paxylo", targets: [] },
  ];
  const order = search(prepare(records), "xyl")[0].records.map((r) => r.id);
  assert.deepEqual(order, ["a", "b", "d"]);
  const code = search(prepare(records), "xy")[0].records.map((r) => r.id);
  assert.deepEqual(code, ["c", "a", "b"]);
});

test("pages answer common words; questions never outrank real items", () => {
  assert.equal(top("pooled funds")?.id, "page:/system/pooled-funds");
  assert.equal(
    top("honour roll")?.id,
    "page:/secretariat/programme-budget/contributors",
  );
  assert.equal(top("regular budget")?.id, "page:/secretariat/programme-budget");
  assert.equal(top("arrears")?.type, "page");
  const ocha = search(prepared, "OCHA pooled funds").flatMap((g) => g.records);
  assert.equal(ocha[0]?.id, "page:/system/pooled-funds");
  assert.equal(top("CERF")?.id, "ocha:cerf");
  for (const query of ["regular budget", "pooled", "assessments", "trust"]) {
    const groups = search(prepared, query);
    assert.notEqual(groups[0].type, "question", query);
  }
});

test("inside-word matches need 3 characters", () => {
  const records = prepare([
    { id: "a", type: "page", label: "Paxylo", targets: [] },
  ]);
  assert.deepEqual(search(records, "xy"), []);
  assert.equal(search(records, "xyl")[0].records[0].id, "a");
});

const { describedAcronyms, fitsName, nameInitials } = await moduleAt(
  "src/lib/search/aliases.ts",
);

test("aliases: acronyms in descriptions must stand for the name", () => {
  const craf =
    "Underlying the Complex Risk Analytics Fund (CRAF’d) is an integrated ecosystem.";
  assert.deepEqual(describedAcronyms(craf, "Complex Risk Analytics Fund"), [
    "CRAF",
    "CRAF’d",
  ]);
  // Lower-case letters continue a word.
  assert.ok(fitsName("LoGIC", "Local Government Initiative on Climate Change"));
  assert.ok(!fitsName("UNDP", "Complex Risk Analytics Fund"));
  // The acronym of a predecessor whose name is not the record's name.
  const untmis =
    "The United Nations Transitional Assistance Mission in Somalia (UNTMIS) succeeded the United Nations Assistance Mission in Somalia (UNSOM).";
  assert.deepEqual(
    describedAcronyms(
      untmis,
      "United Nations Transitional Assistance Mission in Somalia",
    ),
    ["UNTMIS"],
  );
  // Generic acronyms, years and words are not aliases.
  assert.deepEqual(
    describedAcronyms(
      "Supports the Sustainable Development Goals (SDGs) in the Democratic Republic of the Congo (DRC) (2015-2020) (One Fund)",
      "DRC Sustainable Development Goals Fund",
    ),
    [],
  );
});

test("aliases: initials skip stop words and match exactly only", () => {
  assert.equal(nameInitials("Trust Fund for Peace in Colombia"), "TFPC");
  assert.equal(nameInitials("Fund of the Sea"), undefined);
  const records = prepare([
    {
      id: "a",
      type: "pooledFund",
      label: "Trust Fund for Peace in Colombia",
      exactAliases: ["TFPC"],
      targets: [],
    },
    { id: "b", type: "pooledFund", label: "TFPCX fund", targets: [] },
  ]);
  assert.deepEqual(
    search(records, "tfpc")[0].records.map((r) => r.id),
    ["a", "b"],
  );
  // Not by prefix or inside a word.
  assert.deepEqual(
    search(records, "tfp")[0].records.map((r) => r.id),
    ["b"],
  );
});

test("CRAF finds the Complex Risk Analytics Fund", () => {
  for (const query of ["craf", "CRAF"]) {
    const funds = search(prepared, query).find((g) => g.type === "pooledFund");
    assert.equal(funds?.records[0].id, "fund:CRA00", query);
  }
});

test("one Programme budget record per entity", () => {
  const unama = search(prepared, "unama").find((g) => g.type === "budget");
  assert.equal(unama.total, 1);
  const [record] = unama.records;
  assert.equal(
    record.label,
    "United Nations Assistance Mission in Afghanistan",
  );
  assert.equal(record.code, "UNAMA");
  assert.match(record.context, /^Subprogramme · Section 3/);
  // Every year with a UNAMA budget line opens it; one id per year.
  const years = record.targets.flatMap((target) => targetYears(target));
  assert.equal(new Set(years).size, years.length);
  assert.deepEqual(
    [...years].sort(),
    Array.from({ length: 9 }, (_, index) => 2019 + index),
  );
  // No budget code is a bare subprogramme number.
  for (const item of index.records)
    if (item.type === "budget")
      assert.ok(!/^Subprogramme/.test(item.code ?? ""), item.id);
});

test("every programme budget part, section and subprogramme stays a target", () => {
  const targets = new Set(
    index.records.flatMap((record) =>
      record.targets
        .filter((target) => target[0] === "budget")
        .map((target) => target[1]),
    ),
  );
  const stems = [
    ["budgetPpb", "budget-ppb-expenditure"],
    ["budgetPpbApproved", "budget-ppb-approved"],
    ["budgetPpbProposed", "budget-ppb-proposed"],
  ];
  const missing = new Set();
  for (const [dataset, stem] of stems)
    for (const year of manifest[dataset].years)
      for (const node of read(`public/data/${stem}-${year}.json`).nodes)
        if (["part", "section", "subprogramme"].includes(node.kind))
          if (!targets.has(node.id)) missing.add(node.id);
  assert.deepEqual([...missing], []);
  // Lines of the same name in one budget stay apart and can be told apart.
  const docs = index.records.filter(
    (record) =>
      record.type === "budget" && record.label === "Documentation services",
  );
  assert.equal(docs.length, 4);
  assert.equal(new Set(docs.map((record) => record.context)).size, 4);
});

test("initials name one record only", () => {
  const names = new Map();
  for (const record of index.records)
    for (const name of [
      record.label,
      record.code,
      ...(record.aliases ?? []),
      ...(record.exactAliases ?? []),
    ])
      if (name)
        names.set(
          fold(name),
          (names.get(fold(name)) ?? new Set()).add(record.id),
        );
  for (const record of index.records)
    for (const name of record.exactAliases ?? [])
      assert.deepEqual([...names.get(fold(name))], [record.id], name);
});

test("staff-only organizations open the staff drawer in the extended profile", () => {
  for (const code of [
    "CEB",
    "ICJ",
    "ICSC",
    "ITCILO",
    "JIU",
    "UNICC",
    "UNJSPF",
  ]) {
    const record = index.records.find(
      (item) =>
        (item.id === `org:${code}` || item.id === `sec:${code}`) &&
        item.targets.some(
          (target) =>
            target[0] === "personnel" && target[1] === `org|${code}|all`,
        ),
    );
    assert.ok(record, code);
  }
  const jiu = top("JIU");
  assert.ok(
    jiu.targets.some((target) => target[0] === "personnel"),
    JSON.stringify(jiu),
  );
});

test("one record per place: no country and contributor share a name or ISO3", () => {
  const places = index.records.filter((record) =>
    ["memberState", "country", "contributor"].includes(record.type),
  );
  const seen = new Map();
  for (const record of places) {
    const keys = [record.label, ...(record.aliases ?? [])].map(
      (name) => `name:${fold(name)}`,
    );
    if (/^[A-Z]{3}$/.test(record.code ?? "")) keys.push(`iso3:${record.code}`);
    for (const key of new Set(keys)) {
      assert.ok(!seen.has(key), `${key}: ${seen.get(key)} and ${record.id}`);
      seen.set(key, record.id);
    }
  }
  const vatican = index.records.find((record) => record.id === "country:VAT");
  assert.ok(vatican.targets.some((target) => target[1] === "Holy See"));
});
