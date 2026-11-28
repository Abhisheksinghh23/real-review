// Browser end-to-end test. Needs Playwright: `npm i playwright` and a static server on PORT.
// Usage: node test/e2e.mjs http://localhost:8123/  [screenshot-dir]
import { chromium } from "playwright";
import { exercises } from "../js/exercises.js";
import { parseDiff, resolveAnchor } from "../js/diff.js";
import assert from "node:assert/strict";

const url = process.argv[2] || "http://localhost:8123/";
const shots = process.argv[3];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const errors = [];
page.on("pageerror", e => errors.push(String(e)));
page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
await page.goto(url);

for (const ex of exercises) {
  await page.click(`#list .ex:has-text("${ex.title}")`);
  const files = parseDiff(ex.diff);
  // 1. full-marks run: comment on each finding line with the reference text
  for (const f of ex.findings) {
    const n = resolveAnchor(files, f.path, f.anchor);
    const sel = `#diff tr.line[data-path="${f.path}"][data-n="${n}"]:not([data-type="del"])`;
    await page.click(sel);
    await page.locator(sel + " + tr.cmt textarea").fill(f.comment);
  }
  await page.click("text=Submit review");
  const score = await page.textContent("#result .score");
  assert.equal(score, "100/100", `${ex.id} full-marks`);
  const refRows = await page.locator("#diff tr.ref").count();
  assert.equal(refRows, ex.findings.length, `${ex.id} reference rows`);
  if (shots && ex.id === "foreach") await page.screenshot({ path: `${shots}/result.png`, fullPage: true });
  // 2. empty run
  await page.click("text=Try again");
  await page.click("text=Submit review");
  const s0 = await page.textContent("#result .score");
  assert.equal(s0, ex.findings.length === 0 ? "100/100" : "0/100", `${ex.id} empty`);
}

// 3. wrong-place comment on the clean exercise costs points
await page.click('#list .ex:has-text("Extract a helper")');
await page.click("#diff tr.line.add >> nth=0");
await page.locator("#diff textarea").last().fill("this looks wrong");
await page.click("text=Submit review");
assert.equal(await page.textContent("#result .score"), "75/100");

// 4. location-only comment gives partial credit, remove button works, best score persisted
await page.click('#list .ex:has-text("Order history")');
await page.click("#diff tr.line.add >> nth=3");
await page.locator("#diff textarea").last().fill("hmm");
await page.click("#diff .cmt button");
assert.equal(await page.locator("#diff .cmt").count(), 0);
await page.click("#diff tr.line.add >> nth=3");
await page.locator("#diff textarea").last().fill("hmm");
await page.click("text=Submit review");
const partial = await page.textContent("#result .score");
assert.ok(parseInt(partial) > 0 && parseInt(partial) < 100, "partial " + partial);
if (shots) await page.screenshot({ path: `${shots}/partial.png`, fullPage: true });
await page.reload();
assert.ok((await page.textContent("#list")).includes("best"), "best persisted");

// 5. mobile layout does not overflow horizontally
await page.setViewportSize({ width: 390, height: 800 });
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
assert.ok(overflow <= 1, "horizontal overflow " + overflow);
if (shots) await page.screenshot({ path: `${shots}/mobile.png` });

assert.deepEqual(errors, [], "console errors");
await browser.close();
console.log("e2e ok");
