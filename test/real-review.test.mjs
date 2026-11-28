import test from "node:test";
import assert from "node:assert/strict";
import { parseDiff, resolveAnchor } from "../js/diff.js";
import { grade, explains } from "../js/grade.js";
import { exercises } from "../js/exercises.js";

test("parser: numbering, types, hunk header counts", () => {
  const d = parseDiff("diff --git a/x.js b/x.js\n--- a/x.js\n+++ b/x.js\n@@ -5,3 +5,3 @@\n a\n-b\n+c\n d\n");
  assert.equal(d.length, 1); assert.equal(d[0].path, "x.js");
  const l = d[0].hunks[0].lines;
  assert.deepEqual(l.map(x => [x.type, x.oldNo, x.newNo, x.n]),
    [["ctx", 5, 5, 5], ["del", 6, null, 6], ["add", null, 6, 6], ["ctx", 7, 7, 7]]);
});

test("parser: multiple files and hunks", () => {
  const t = "diff --git a/a b/a\n--- a/a\n+++ b/a\n@@ -1,1 +1,1 @@\n-x\n+y\n@@ -10,1 +10,2 @@\n k\n+z\ndiff --git a/b b/b\n--- a/b\n+++ b/b\n@@ -1,1 +1,1 @@\n-q\n+r\n";
  const d = parseDiff(t);
  assert.equal(d.length, 2); assert.equal(d[0].hunks.length, 2);
  assert.equal(d[0].hunks[1].lines[1].n, 11);
});

test("every exercise parses; every finding anchor resolves exactly once-ish", () => {
  for (const ex of exercises) {
    const files = parseDiff(ex.diff);
    assert.ok(files.length >= 1, ex.id);
    for (const h of files.flatMap(f => f.hunks)) {
      // header counts must match the body
      const m = h.header.match(/-(\d+),(\d+) \+(\d+),(\d+)/);
      const oc = h.lines.filter(l => l.type !== "add").length, nc = h.lines.filter(l => l.type !== "del").length;
      assert.equal(+m[2], oc, ex.id + " old count"); assert.equal(+m[4], nc, ex.id + " new count");
    }
    for (const f of ex.findings) {
      const n = resolveAnchor(files, f.path, f.anchor);
      assert.ok(n, `${ex.id}: anchor not found: ${f.anchor}`);
      assert.ok(f.keywords.length && f.comment && f.title && f.severity);
    }
  }
});

test("each reference comment satisfies its own keyword rule (rubric is consistent)", () => {
  for (const ex of exercises) for (const f of ex.findings)
    assert.ok(explains(f.comment, f.keywords), `${ex.id}/${f.title}`);
});

test("grading: perfect, location-only, stray, miss", () => {
  const ex = exercises.find(e => e.id === "foreach");
  const files = parseDiff(ex.diff);
  const refs = ex.findings.map(f => ({ ...f, n: resolveAnchor(files, f.path, f.anchor) }));
  const perfect = refs.map(r => ({ path: r.path, n: r.n, text: r.comment }));
  assert.equal(grade(perfect, refs).score, 100);
  const loc = refs.map(r => ({ path: r.path, n: r.n, text: "looks odd" }));
  const g = grade(loc, refs); assert.equal(g.located, 3); assert.equal(g.score, 50);
  assert.equal(grade([], refs).missed, 3);
  assert.equal(grade([], refs).score, 0);
  const stray = [...perfect, { path: "jobs/remind.js", n: 999, text: "rename this" }];
  const gs = grade(stray, refs); assert.equal(gs.stray.length, 1); assert.equal(gs.score, 90);
  assert.equal(grade(perfect.slice(0, 1), refs).found, 1);
});

test("grading: a comment cannot claim two findings; wrong file does not match", () => {
  const refs = [
    { path: "a", n: 10, keywords: [["xyz"]], title: "", comment: "", severity: "" },
    { path: "a", n: 11, keywords: [["xyz"]], title: "", comment: "", severity: "" }];
  const g = grade([{ path: "a", n: 10, text: "this is xyz and it should be fixed" }], refs);
  assert.equal(g.found, 1); assert.equal(g.missed, 1);
  assert.equal(grade([{ path: "b", n: 10, text: "this is xyz and it should be fixed" }], refs).found, 0);
});

test("grading: clean change rewards no comments, penalises invented issues", () => {
  assert.equal(grade([], []).score, 100);
  assert.equal(grade([{ path: "p", n: 1, text: "bug" }], []).score, 75);
});

test("keyword groups are ANDed", () => {
  assert.ok(explains("use secrets and be long", [["secrets"], ["long"]]));
  assert.ok(!explains("use secrets", [["secrets"], ["long"]]));
});

import { substantive } from "../js/grade.js";
const refsFor = id => { const ex = exercises.find(e => e.id === id); const f = parseDiff(ex.diff);
  return ex.findings.map(x => ({ ...x, n: resolveAnchor(f, x.path, x.anchor) })); };

test("keyword soup earns only location credit", () => {
  assert.ok(!substantive("md5 secrets compare_digest bcrypt"));
  assert.ok(substantive("This is not safe, use bcrypt instead of md5"));
  const refs = refsFor("login");
  const soup = refs.flatMap(r => r.keywords.flat()).join(" ");
  const g = grade(refs.map(r => ({ path: r.path, n: r.n, text: soup })), refs);
  assert.equal(g.found, 0); assert.equal(g.score, 50);
});

test("spraying keyword comments on every line scores low", () => {
  const refs = refsFor("login"); const cs = [];
  for (let n = 1; n <= 12; n++) cs.push({ path: "auth/reset.py", n, text: "md5 secrets compare_digest" });
  assert.ok(grade(cs, refs).score <= 40);
});

test("independently worded human reviews are credited", () => {
  const H = {
    pagination: [["AND status = '", "Whoever passes status can break out of the quotes here, use a prepared statement"],
      ["WHERE customer_id = \" + customerId", "customerId is user controlled and goes into the query unescaped"],
      ["const offset = page * PAGE_SIZE", "What if page is -1 or not a number? Also is page 0-based?"]],
    retry: [["def charge(", "The default list is shared between calls, classic python gotcha"],
      ["json={\"order\"", "If the request succeeded but we timed out, the retry will bill the customer a second time without an idempotency key"],
      ["resp = requests.post(", "Needs a timeout or this can hang forever"],
      ["except Exception:", "Catching everything hides real bugs and we never look at the status code, a 402 would look like success"]],
    foreach: [["users.forEach(async", "forEach won't wait for the async callback so sent is returned empty"],
      ["i.userId = user.id", "Typo: single equals assigns instead of comparing"],
      ["user.apiToken", "Please don't log the token, that is a secret"]],
    effect: [["}, []);", "With an empty deps array this only fires on first render, so typing does not trigger a search"],
      ["api.search(q).then", "Older requests can resolve after newer ones, so we need to cancel or ignore stale responses"],
      ["results.map(r => <li>", "each li needs a key prop here"]],
    login: [["random.choice(", "random is not secure for tokens, use the secrets module"],
      ["user.reset_token == token", "Use a constant time comparison, and the token should expire and be single use"],
      ["hashlib.md5", "MD5 is broken for passwords, use bcrypt or argon2 instead"]],
  };
  for (const [id, cases] of Object.entries(H)) {
    const refs = refsFor(id);
    const g = grade(cases.map(([a, t]) => ({ path: refs[0].path, n: refs.find(r => r.anchor === a).n, text: t })), refs);
    assert.equal(g.found, refs.length, id + " " + JSON.stringify(g.results.map(r => r.status)));
  }
});

test("comments placed on the wrong, distant line are not credited even if correct", () => {
  const refs = refsFor("login");
  const g = grade([{ path: refs[0].path, n: 1, text: refs[2].comment }], refs);
  assert.equal(g.found, 0);
});

test("adjacent findings: exact-line comment keeps its own finding", () => {
  const refs = refsFor("pagination");
  const c = refs.find(r => r.anchor.startsWith("WHERE customer_id"));
  const g = grade([{ path: c.path, n: c.n, text: "customerId is user controlled and goes into the query unescaped" }], refs);
  assert.equal(g.results.find(r => r.ref === refs.find(x => x === c) || r.ref.anchor === c.anchor).status, "found");
});
