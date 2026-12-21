// Notes registry: the six rules of the FAQ design, plus freshness of the
// generated files. Node runs the TypeScript sources by type stripping.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  buildNotes,
  formatOutput,
  OUTPUTS,
} from "../../../scripts/build-notes.mjs";
import { loadNotes } from "../notes/loader.mts";
import { DATASET_IDS } from "../../../content/datasets.ts";
import { CHART_IDS } from "../../../content/charts.ts";
import { GENERAL_FAQ, PAGES } from "../../../content/pages.ts";
import { moduleAt } from "./moduleAt.mjs";
import { noteTexts, outputText } from "../../../scripts/notes-text.mjs";

const LISTS = { datasets: DATASET_IDS, charts: CHART_IDS };
const { notes, files } = buildNotes();
const all = [...notes.values()];
const internal = all.filter((note) => note.audience === "internal");
const published = all.filter(
  (note) => note.audience === "public" && note.status === "current",
);

function sourceFiles(directory, extensions = [".ts", ".tsx"]) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory())
      return entry.name === "tests" || entry.name === "generated"
        ? []
        : sourceFiles(full, extensions);
    return extensions.some((ext) => entry.name.endsWith(ext)) ? [full] : [];
  });
}

function withNotes(entries, run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "notes-"));
  try {
    for (const [file, text] of Object.entries(entries)) {
      const full = path.join(root, "content/notes", file);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, text);
    }
    return run(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function note(id, fields = "") {
  return `---\nid: ${id}\nkind: method\naudience: public\ndatasets: [site]\nshort: "A short text."\nowner: test\nlast_checked: 2026-12-06\nstatus: current\n${fields}---\nBody.\n`;
}

test("1. every note passes the schema; ids are unique and equal the file name", () => {
  assert.ok(all.length >= 40, "registry is loaded");
  for (const item of all)
    assert.equal(item.id, path.basename(item.file, ".md"), item.file);
  assert.throws(
    () => withNotes({ "a/x.md": note("y") }, (root) => loadNotes(root, LISTS)),
    /must equal the file name/,
  );
  assert.throws(
    () =>
      withNotes({ "a/x.md": note("x"), "b/x.md": note("x") }, (root) =>
        loadNotes(root, LISTS),
      ),
    /also in/,
  );
  assert.throws(
    () =>
      withNotes({ "a/x.md": note("x", "status: final\n") }, (root) =>
        loadNotes(root, LISTS),
      ),
    /status/,
  );
  assert.throws(
    () =>
      withNotes(
        {
          "a/x.md": note("x").replace(
            /short: .*\n/,
            `short: "${"a".repeat(201)}"\n`,
          ),
        },
        (root) => loadNotes(root, LISTS),
      ),
    /short/,
  );
});

test("notes have one body and reject the retired detail marker", () => {
  assert.throws(
    () =>
      withNotes({ "x.md": note("x") + "<!-- more -->\nMore." }, (root) =>
        loadNotes(root, LISTS),
      ),
    /use a single answer/,
  );
});

test("2. every id used in src and content exists and is current", () => {
  const used = new Map();
  const add = (id, where) => used.set(id, [...(used.get(id) ?? []), where]);
  const patterns = [
    /<Term[^>]*\bid="([^"]+)"/g,
    /\bget(?:Note|Faq)\("([^"]+)"\)/g,
    /<PageFaq[^>]*\bids=\{\[([^\]]*)\]/g,
  ];
  for (const file of sourceFiles("src")) {
    const text = fs.readFileSync(file, "utf8");
    for (const pattern of patterns)
      for (const match of text.matchAll(pattern))
        for (const id of match[1].match(/[a-z0-9-]+/g) ?? []) add(id, file);
  }
  for (const [page, entry] of Object.entries(PAGES))
    for (const id of entry.faq) add(id, `content/pages.ts ${page}`);
  for (const item of all) for (const id of item.uses) add(id, item.file);
  for (const [id, where] of used) {
    const target = notes.get(id) ?? (CHART_IDS.includes(id) ? "chart" : null);
    assert.ok(target, `unknown note or chart "${id}" in ${where.join(", ")}`);
    if (target !== "chart")
      assert.equal(target.status, "current", `${id} used in ${where}`);
  }
});

test("3. no leak: pages, charts and public notes reference only public notes", async () => {
  const { CHARTS } = await import("../../../content/charts.ts");
  const referenced = [
    ...Object.values(PAGES).flatMap((entry) => entry.faq),
    ...Object.values(CHARTS).flatMap((entry) => entry.notes),
    ...published.flatMap((item) => item.uses),
  ];
  for (const id of referenced)
    assert.equal(notes.get(id).audience, "public", id);
  assert.throws(
    () =>
      withNotes(
        {
          "a/x.md": note("x", "uses: [y]\n"),
          "a/y.md": note("y").replace("audience: public", "audience: internal"),
        },
        (root) => loadNotes(root, LISTS),
      ),
    /public note uses internal note/,
  );
});

test("3. no leak: generated public files hold no internal id or text", () => {
  assert.ok(internal.length > 0, "the registry has internal notes");
  const bundles = [files[OUTPUTS.notes], files[OUTPUTS.shorts]];
  const publicTypes = files[OUTPUTS.ids].split("InternalNoteId")[0];
  for (const item of internal) {
    for (const bundle of bundles) {
      assert.ok(!bundle.includes(`"${item.id}"`), `${item.id} in bundle`);
      const text = outputText(bundle);
      for (const needle of noteTexts(item))
        assert.ok(!text.includes(needle), `${item.id} text: ${needle}`);
    }
    assert.ok(!publicTypes.includes(`"${item.id}"`), `${item.id} public type`);
  }
  // App code imports only the generated bundles, never the loader or notes.
  for (const file of sourceFiles("src").filter(
    (f) => !f.includes("notes/loader"),
  ))
    assert.doesNotMatch(
      fs.readFileSync(file, "utf8"),
      /from\s+["'][^"']*(?:notes\/loader|content\/notes)/,
      file,
    );
});

test("4. every FAQ has a question and a place; every definition has a term", () => {
  const onPages = new Set(Object.values(PAGES).flatMap((entry) => entry.faq));
  for (const item of all.filter((n) => n.kind === "faq")) {
    assert.ok(item.question, item.file);
    if (item.audience === "public")
      assert.ok(item.group || onPages.has(item.id), `${item.file} is nowhere`);
  }
  for (const item of all.filter((n) => n.kind === "definition"))
    assert.ok(item.term, item.file);
  for (const [page, entry] of Object.entries(PAGES)) {
    assert.ok(entry.faq.length <= 5, page);
    const file = path.join("src/app", entry.path, "page.tsx");
    assert.ok(fs.existsSync(file), `${page}: no route ${entry.path}`);
  }
});

test("page questions relate to the page; general questions are not on data pages", () => {
  const faqs = published.filter((n) => n.kind === "faq");
  for (const id of GENERAL_FAQ)
    assert.equal(notes.get(id)?.kind, "faq", `general question ${id}`);
  for (const [page, entry] of Object.entries(PAGES)) {
    if (page === "home") continue;
    for (const id of entry.faq)
      assert.ok(!GENERAL_FAQ.includes(id), `${page} lists general ${id}`);
  }
  // Every public question has a place: a page or the general list (About
  // lists all of them in any case).
  const placed = new Set([
    ...GENERAL_FAQ,
    ...Object.values(PAGES).flatMap((entry) => entry.faq),
  ]);
  for (const faq of faqs) assert.ok(placed.has(faq.id), `${faq.id} unplaced`);
});

test("5. every dataset and chart value is in the fixed lists", () => {
  for (const item of all) {
    for (const id of item.datasets) assert.ok(DATASET_IDS.includes(id), id);
    for (const id of item.charts) assert.ok(CHART_IDS.includes(id), id);
  }
  assert.throws(
    () =>
      withNotes({ "a/x.md": note("x").replace("[site]", "[nope]") }, (root) =>
        loadNotes(root, LISTS),
      ),
    /unknown dataset/,
  );
});

test("leak checks compare full texts, not prefixes", () => {
  const item = {
    short: "A **secret** residual of $44.1m.",
    body: "- First open item, still unexplained.\n- Second item.",
  };
  const texts = noteTexts(item);
  assert.ok(texts.includes("A secret residual of $44.1m."));
  assert.ok(texts.includes("First open item, still unexplained."));
  assert.ok(
    outputText("<p>A <strong>secret</strong> residual of $44.1m.</p>").includes(
      texts[0],
    ),
  );
  assert.ok(
    outputText('[\\"A secret residual of $44.1m.\\"]').includes(texts[0]),
  );
});

// Internal or retired terms. Public text uses plain names instead.
const DENIED = [
  /\bARWO\b/,
  /\bE06\b/,
  /\bXB\b/,
  /\bPPB\b/,
  /\bPlanned\b/,
  /\bAdministered\b/,
  /\bspending\b/i,
];
// Write these out in public answers.
const WRITE_OUT = [
  /\bITC\b/,
  /\bIRMCT\b/,
  /\bMINUSMA\b/,
  /\bUNTSO\b/,
  /\bUNMOGIP\b/,
  /\baccrual\b/i,
  /support account/i,
  /service centres?/i,
];

function publicText(item) {
  return [
    item.question ?? "",
    item.term ?? "",
    item.short,
    item.body,
    ...item.aliases,
    ...item.see.map((link) => link.label),
  ].join("\n");
}

test("deny list: no internal terms in public notes or content/*.ts", () => {
  const texts = [
    ...published.map((item) => [item.file, publicText(item)]),
    ...fs
      .readdirSync("content")
      .filter((name) => name.endsWith(".ts"))
      .map((name) => [
        `content/${name}`,
        fs.readFileSync(`content/${name}`, "utf8"),
      ]),
  ];
  for (const [file, text] of texts)
    for (const pattern of DENIED) assert.doesNotMatch(text, pattern, file);
  for (const item of published)
    for (const pattern of WRITE_OUT)
      assert.doesNotMatch(publicText(item), pattern, item.file);
  assert.doesNotMatch(
    fs.readFileSync("content/charts.ts", "utf8"),
    WRITE_OUT[0],
  );
});

test("FAQ shorts: one plain sentence without abbreviations", () => {
  for (const item of published.filter((n) => n.kind === "faq")) {
    const abbreviations = (item.short.match(/\b[A-Z][A-Z-]+\b/g) ?? []).filter(
      (word) => word !== "UN",
    );
    assert.deepEqual(abbreviations, [], `${item.id}: ${item.short}`);
    assert.doesNotMatch(item.short, /[.!?]\s+\S/, `${item.id}: one sentence`);
  }
});

test("6. warnings: stale notes and long literals in components", () => {
  const yearAgo = new Date(Date.now() - 365 * 24 * 3600 * 1000);
  const stale = all.filter((item) => new Date(item.last_checked) < yearAgo);
  if (stale.length)
    console.warn(`notes not checked for 12 months: ${stale.map((n) => n.id)}`);
  const long = sourceFiles("src/components", [".tsx"]).filter((file) =>
    /"[^"\n]{121,}"/.test(fs.readFileSync(file, "utf8")),
  );
  if (long.length)
    console.warn(
      `${long.length} component files have string literals over 120 characters (move prose to notes)`,
    );
});

test("generated files are fresh (run pnpm notes)", () => {
  for (const [file, text] of Object.entries(files))
    assert.equal(fs.readFileSync(file, "utf8"), formatOutput(file, text), file);
});

test("FAQ answers render; links to other routes go through see:", () => {
  for (const item of published.filter((n) => n.kind === "faq")) {
    const bundle = JSON.parse(files[OUTPUTS.notes])[item.id];
    assert.ok(bundle.html.startsWith("<"), item.id);
    for (const link of item.see) assert.match(link.href, /^\/[a-z]/, item.id);
  }
});

test("FAQ filter folds case and diacritics and needs every word", async () => {
  const { faqMatches, foldText } = await moduleAt("src/lib/notes/filter.ts");
  assert.equal(foldText("Côte d’Ivoire"), "cote d’ivoire");
  const faq = {
    question: "Are UNHCR and UNRWA counted twice?",
    short: "No.",
    aliases: ["UN-Women"],
  };
  assert.ok(faqMatches(faq, ""));
  assert.ok(faqMatches(faq, "unhcr twice"));
  assert.ok(faqMatches(faq, "un-women"));
  assert.ok(!faqMatches(faq, "unhcr payments"));
});

test("every FAQ filter example finds a published question", async () => {
  const { faqMatches, FAQ_FILTER_EXAMPLES } = await moduleAt(
    "src/lib/notes/filter.ts",
  );
  const faqs = published.filter((note) => note.kind === "faq");
  for (const example of FAQ_FILTER_EXAMPLES) {
    assert.ok(
      faqs.some((note) =>
        faqMatches(
          {
            question: note.question,
            short: note.short,
            aliases: note.aliases ?? [],
          },
          example,
        ),
      ),
      `No FAQ matches the filter example "${example}"`,
    );
  }
});
