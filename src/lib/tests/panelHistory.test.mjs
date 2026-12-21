import assert from "node:assert/strict";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const {
  closeHistoryAction,
  decodePanelValue,
  endPanelLanding,
  isPanelLanding,
  markPanelLanding,
  isPanelHash,
  nextHistoryAction,
  PANEL_HISTORY_KEY,
  panelFocusPath,
  panelHash,
  panelHashValue,
  withoutPanelMarker,
} = await moduleAt("src/lib/panelHistory.ts");

test("opening a panel pushes, so Back closes it", () => {
  assert.equal(nextHistoryAction("", "#entity=WFP"), "push");
  // A plain anchor is not a panel.
  assert.equal(nextHistoryAction("#faq-totals", "#entity=WFP"), "push");
});

test("selecting another item while a panel is open replaces", () => {
  assert.equal(nextHistoryAction("#entity=WFP", "#entity=UNICEF"), "replace");
  // Another panel type also replaces.
  assert.equal(nextHistoryAction("#entity=WFP", "#donor=Germany"), "replace");
});

test("the same hash does nothing", () => {
  assert.equal(nextHistoryAction("#entity=WFP", "#entity=WFP"), "none");
});

test("only a user close of a pushed panel goes Back", () => {
  assert.equal(closeHistoryAction("#entity=WFP", true, true), "back");
  // Opened from a shared link: there is no entry of ours to go back to.
  assert.equal(closeHistoryAction("#entity=WFP", false, true), "replace");
  // Programmatic close (year change, view toggle): replace at once.
  assert.equal(closeHistoryAction("#entity=WFP", true, false), "replace");
  assert.equal(closeHistoryAction("", true, true), "none");
  assert.equal(closeHistoryAction("#faq-totals", true, true), "none");
});

test("a malformed hash value is no selection and is reported", (t) => {
  const errors = t.mock.method(console, "error", () => {});
  assert.equal(panelHashValue("#donor=100%", "donor"), null);
  assert.equal(decodePanelValue("%E0%A4%A"), null);
  assert.equal(errors.mock.callCount(), 2);
  // Reported once per value, even when renders read it again.
  assert.equal(panelHashValue("#donor=100%", "donor"), null);
  assert.equal(errors.mock.callCount(), 2);
  assert.equal(decodePanelValue("100%25"), "100%");
});

test("one open-switch-close cycle leaves the history as it was", () => {
  // Simulate the browser history stack with the policy.
  const stack = [{ hash: "", pushed: false }];
  const current = () => stack.at(-1);
  const open = (hash) => {
    const action = nextHistoryAction(current().hash, hash);
    if (action === "push") stack.push({ hash, pushed: true });
    if (action === "replace") stack[stack.length - 1] = { ...current(), hash };
  };
  const close = () => {
    const action = closeHistoryAction(current().hash, current().pushed, true);
    if (action === "back") stack.pop();
    if (action === "replace")
      stack[stack.length - 1] = { hash: "", pushed: false };
  };
  open(panelHash("entity", "WFP"));
  open(panelHash("entity", "UNICEF"));
  open(panelHash("entity", "UNDP"));
  assert.equal(stack.length, 2, "one entry for the whole panel visit");
  close();
  assert.deepEqual(stack, [{ hash: "", pushed: false }]);
});

test("panel hashes are parsed and encoded", () => {
  assert.equal(
    panelHash("donor", "Côte d'Ivoire"),
    "#donor=C%C3%B4te%20d'Ivoire",
  );
  assert.equal(
    panelHashValue("#donor=C%C3%B4te%20d'Ivoire", "donor"),
    "Côte d'Ivoire",
  );
  assert.equal(panelHashValue("#donor=X", "entity"), null);
  assert.equal(
    panelHashValue("#personnel=duty%7CKEN%7Call", "personnel"),
    "duty|KEN|all",
  );
  assert.ok(isPanelHash("#regular-budget-contributor=France"));
  assert.ok(!isPanelHash("#main-content"));
  assert.ok(!isPanelHash(""));
});

test("a new entry for a year change does not copy the panel marker", () => {
  const next = { __NA: true, tree: ["x"] };
  assert.deepEqual(
    withoutPanelMarker({ ...next, [PANEL_HISTORY_KEY]: true }),
    next,
  );
  assert.equal(withoutPanelMarker({ [PANEL_HISTORY_KEY]: true }), null);
  assert.equal(withoutPanelMarker(null), null);
  // Without a marker, the state is passed on as it is.
  assert.equal(withoutPanelMarker(next), next);
});

test("panel, year change, close: the panel closes and Back undoes the year", () => {
  // Browser history: each entry has a URL and a state.
  const stack = [{ search: "", hash: "", state: null }];
  const current = () => stack.at(-1);
  const pushed = () => current().state?.[PANEL_HISTORY_KEY] === true;
  const open = (hash) => {
    if (nextHistoryAction(current().hash, hash) === "push")
      stack.push({ ...current(), hash, state: { [PANEL_HISTORY_KEY]: true } });
  };
  // writeParams(…, "push") in globalYear.ts.
  const setYear = (year) =>
    stack.push({
      ...current(),
      search: `?year=${year}`,
      state: withoutPanelMarker(current().state),
    });
  // The close button of the panel (a user action).
  const close = () => {
    const action = closeHistoryAction(current().hash, pushed(), true);
    if (action === "back") stack.pop();
    if (action === "replace")
      stack[stack.length - 1] = { ...current(), hash: "" };
  };
  open(panelHash("entity", "WFP"));
  setYear(2022);
  close();
  assert.equal(current().hash, "", "the panel is closed");
  assert.equal(current().search, "?year=2022", "the year stays");
  stack.pop(); // Back
  assert.deepEqual(current(), {
    search: "",
    hash: "#entity=WFP",
    state: { [PANEL_HISTORY_KEY]: true },
  });
});

test("panel focus: the owner is the child of the page body", () => {
  const node = (tagName, parentElement) => ({ tagName, parentElement });
  const main = node("MAIN", null);
  const column = node("DIV", main);
  const body = node("SECTION", column);
  const chart = node("DIV", body);
  const inner = node("SECTION", chart);
  const anchor = node("SPAN", inner);
  assert.deepEqual(panelFocusPath(anchor, main), {
    owner: chart,
    path: [body, column, main],
  });
  // A panel outside a page body (PanelHosts) does not dim the page.
  assert.equal(panelFocusPath(node("SPAN", column), main), null);
  // An anchor that is itself a child of the page body has no owning chart.
  assert.equal(panelFocusPath(node("SPAN", body), main), null);
  // Not inside main at all.
  assert.equal(panelFocusPath(node("SPAN", null), main), null);
});

test("a landing matches its panel in any encoding until it ends", () => {
  markPanelLanding("#donor=C%C3%B4te%20d'Ivoire");
  assert.ok(isPanelLanding("#donor=C%C3%B4te%20d%27Ivoire"));
  assert.ok(!isPanelLanding("#donor=France"));
  assert.ok(!isPanelLanding("#entity=C%C3%B4te%20d'Ivoire"));
  markPanelLanding("#faq-totals");
  assert.ok(!isPanelLanding("#faq-totals"));
  markPanelLanding("#entity=WFP");
  endPanelLanding();
  assert.ok(!isPanelLanding("#entity=WFP"));
});
