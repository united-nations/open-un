// After a build: the central FAQ has an anchor for each public FAQ, data
// pages show their page FAQ, and no internal note id or text is in out/.
//   SITE_VARIANT=full node scripts/check-notes-export.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildNotes } from "./build-notes.mjs";
import { noteTexts, outputText } from "./notes-text.mjs";
import { PAGES } from "../content/pages.ts";
import profiles from "../config/features.json" with { type: "json" };

const variant = process.env.SITE_VARIANT ?? "public";
// A note gated by a feature (e.g. staff) is absent where the feature is off.
const enabled = (id) =>
  profiles.notes[id] === undefined || profiles[variant][profiles.notes[id]];
const { notes } = buildNotes();
const all = [...notes.values()];
const internal = all.filter((note) => note.audience === "internal");

function files(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return files(full);
    return /\.(html|js|txt|json)$/.test(entry.name) ? [full] : [];
  });
}

// Data files in out/data come from public/data, not from the registry.
const output = files("out").filter(
  (file) => !file.startsWith(path.join("out", "data") + path.sep),
);
const leaks = [];
const needles = internal.map((note) => [note, noteTexts(note)]);
for (const file of output) {
  const raw = fs.readFileSync(file, "utf8");
  const text = outputText(raw);
  for (const [note, texts] of needles) {
    if (raw.includes(`"${note.id}"`) || raw.includes(`faq-${note.id}`))
      leaks.push(`${file}: id ${note.id}`);
    for (const needle of texts)
      if (text.includes(needle)) leaks.push(`${file}: text of ${note.id}`);
  }
}
assert.deepEqual(leaks, [], "internal notes in out/");

if (variant === "landing") {
  assert.ok(!fs.existsSync("out/about"), "public has no About or FAQ");
  console.log(`Notes export checks passed (public, ${output.length} files).`);
  process.exit(0);
}

const faqHtml = fs.readFileSync("out/about/faq/index.html", "utf8");
const faqs = all.filter(
  (note) =>
    note.kind === "faq" &&
    note.audience === "public" &&
    note.status === "current",
);
const aboutHtml = fs.readFileSync("out/about/index.html", "utf8");
// Questions are on their own About tab, not on Methodology.
for (const faq of faqs) {
  assert.equal(
    faqHtml.includes(`id="faq-${faq.id}"`),
    enabled(faq.id),
    `anchor faq-${faq.id}`,
  );
  assert.ok(
    !aboutHtml.includes(`id="faq-${faq.id}"`),
    `Methodology: no faq-${faq.id}`,
  );
}

for (const [page, entry] of Object.entries(PAGES)) {
  const file = path.join("out", entry.path, "index.html");
  if (!fs.existsSync(file)) continue; // route disabled in this variant
  const html = fs.readFileSync(file, "utf8");
  // Home expands its own questions in place and links to all questions.
  if (entry.path === "/") {
    for (const id of entry.faq)
      assert.equal(
        html.includes(`id="faq-${id}"`),
        enabled(id),
        `home: faq-${id}`,
      );
    for (const faq of faqs)
      if (!entry.faq.includes(faq.id))
        assert.ok(!html.includes(`id="faq-${faq.id}"`), `home: faq-${faq.id}`);
    assert.ok(html.includes(`/about/faq/"`), "home: link to all questions");
    continue;
  }
  // Every enabled data page has About the data; the questions block shows
  // only on pages with enabled questions, after the credit.
  const hasQuestions = entry.faq.some(enabled);
  assert.equal(
    html.includes("data-page-faq"),
    hasQuestions,
    `${page}: questions block`,
  );
  const block = html.match(
    /<section[^>]*aria-labelledby="about-the-data"[^>]*>([\s\S]*?)<\/section>/,
  );
  assert.ok(block, `${page}: About the data`);
  if (hasQuestions)
    assert.ok(
      html.indexOf(block[0]) < html.indexOf("data-page-faq"),
      `${page}: credit before FAQ`,
    );
  assert.match(block[1], /href="https:\/\//, `${page}: source owner link`);
  // The reading notes only; the CEB notes are a separate list.
  const readingNotes = block[1].match(
    /<ul[^>]*data-reading-notes[^>]*>([\s\S]*?)<\/ul>/,
  );
  assert.ok(readingNotes, `${page}: reading notes list`);
  const bulletCount = (readingNotes[1].match(/<li>/g) ?? []).length;
  assert.ok(bulletCount >= 2 && bulletCount <= 4, `${page}: reading notes`);
  // The disclaimer is its own box at the bottom (ChartDataDisclaimer).
  assert.ok(
    html.includes('aria-label="Data disclaimer"'),
    `${page}: disclaimer`,
  );
  for (const [, anchor] of html.matchAll(/href="[^"]*\/about\/#([^"]+)"/g))
    assert.ok(
      aboutHtml.includes(`id="${anchor}"`),
      `${page}: missing About section ${anchor}`,
    );
  for (const id of entry.faq)
    assert.equal(
      html.includes(`id="faq-${id}"`),
      enabled(id),
      `${page}: faq-${id}`,
    );
  // Only the questions that relate to the page.
  for (const faq of faqs)
    if (!entry.faq.includes(faq.id))
      assert.ok(!html.includes(`id="faq-${faq.id}"`), `${page}: faq-${faq.id}`);
}
console.log(
  `Notes export checks passed (${variant}: ${faqs.length} FAQs, ${output.length} files).`,
);
