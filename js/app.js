import { parseDiff, resolveAnchor } from "./diff.js";
import { grade } from "./grade.js";
import { exercises } from "./exercises.js";

const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  for (const k of kids) e.append(k);
  return e;
};
const store = {
  get() { try { return JSON.parse(localStorage.getItem("real-review") || "{}"); } catch { return {}; } },
  set(v) { try { localStorage.setItem("real-review", JSON.stringify(v)); } catch {} },
};

let current = null;   // {ex, files, refs}
let comments = [];    // {path, n, text}
let submitted = false;

function renderList() {
  const best = store.get();
  const nav = $("#list"); nav.replaceChildren();
  for (const ex of exercises) {
    const b = el("button", { className: "ex", type: "button" },
      el("b", {}, ex.title),
      el("small", {}, `${ex.lang} · ${ex.difficulty}`));
    if (best[ex.id] != null) b.prepend(el("span", { className: "best" }, `best ${best[ex.id]}`));
    if (current && current.ex.id === ex.id) b.setAttribute("aria-current", "true");
    b.onclick = () => open(ex.id);
    nav.append(b);
  }
}

function open(id) {
  const ex = exercises.find(e => e.id === id);
  const files = parseDiff(ex.diff);
  const refs = ex.findings.map(f => ({ ...f, n: resolveAnchor(files, f.path, f.anchor) }));
  current = { ex, files, refs }; comments = []; submitted = false;
  renderList(); renderIntro(); renderDiff(); renderActions(); $("#result").replaceChildren();
  history.replaceState(null, "", "#" + id);
}

function renderIntro() {
  const { ex } = current;
  $("#intro").replaceChildren(
    el("h2", {}, ex.title),
    el("span", { className: "badge" }, ex.lang), el("span", { className: "badge" }, ex.difficulty),
    el("p", {}, ex.description + " Click any line to leave a comment, as you would on a pull request. When you are done, submit to see a reference review."));
}

const key = (p, n) => p + ":" + n;

function renderDiff() {
  const box = $("#diff"); box.replaceChildren();
  for (const f of current.files) {
    const wrap = el("div", { className: "file" }, el("div", { className: "fname" }, f.path));
    for (const h of f.hunks) {
      wrap.append(el("div", { className: "hunk" }, h.header));
      const t = el("table", { className: "code" });
      for (const l of h.lines) {
        const tr = el("tr", { className: "line " + l.type });
        tr.dataset.path = f.path; tr.dataset.n = l.n; tr.dataset.type = l.type;
        tr.append(el("td", { className: "no" }, String(l.newNo ?? l.oldNo ?? "")),
          el("td", { className: "sig" }, l.type === "add" ? "+" : l.type === "del" ? "-" : ""),
          el("td", { className: "tx" }, l.text));
        tr.tabIndex = 0;
        const go = () => { if (!submitted) toggleComment(tr, f.path, l); };
        tr.onclick = go; tr.onkeydown = e => { if (e.key === "Enter") go(); };
        t.append(tr);
      }
      wrap.append(t);
    }
    box.append(wrap);
  }
}

function toggleComment(tr, path, l) {
  const next = tr.nextElementSibling;
  if (next && next.classList.contains("cmt")) { next.querySelector("textarea").focus(); return; }
  const c = { path, n: l.n, text: "" };
  comments.push(c); tr.classList.add("flagged");
  const ta = el("textarea", { placeholder: "What is wrong here, and what would you change?" });
  const count = el("span", {}, "0 characters");
  ta.oninput = () => { c.text = ta.value; count.textContent = ta.value.length + " characters"; renderActions(); };
  const rm = el("button", { className: "s", type: "button" }, "Remove");
  rm.onclick = () => { comments = comments.filter(x => x !== c); row.remove(); tr.classList.remove("flagged"); renderActions(); };
  const row = el("tr", { className: "cmt" }, el("td", { colSpan: 3 }, ta, el("div", { className: "row" }, count, rm)));
  tr.after(row); ta.focus(); renderActions();
}

function renderActions() {
  const a = $("#actions"); a.replaceChildren();
  const filled = comments.filter(c => c.text.trim()).length;
  if (!submitted) {
    const b = el("button", { className: "p", type: "button" }, "Submit review");
    b.onclick = submit;
    a.append(b, el("span", { className: "hint" },
      current.refs.length === 0 ? `${filled} comment(s). Not every change has a problem.` : `${filled} comment(s) written.`));
  } else {
    const again = el("button", { className: "p", type: "button" }, "Try again");
    again.onclick = () => open(current.ex.id);
    const exp = el("button", { className: "s", type: "button" }, "Copy my review as Markdown");
    exp.onclick = async () => { try { await navigator.clipboard.writeText(toMarkdown()); exp.textContent = "Copied"; } catch { exp.textContent = "Copy failed"; } };
    a.append(again, exp);
  }
}

function toMarkdown() {
  const lines = [`# Review: ${current.ex.title}`, ""];
  for (const c of comments.filter(c => c.text.trim())) lines.push(`- \`${c.path}:${c.n}\` ${c.text.trim()}`);
  return lines.join("\n");
}

function submit() {
  submitted = true;
  const g = grade(comments, current.refs);
  document.querySelectorAll("#diff textarea").forEach(t => { t.readOnly = true; });
  document.querySelectorAll("#diff .cmt button").forEach(b => b.remove());
  // reveal references under their lines
  for (const r of g.results) {
    const tr = [...document.querySelectorAll("#diff tr.line")].find(x => x.dataset.path === r.ref.path && +x.dataset.n === r.ref.n && x.dataset.type !== "del");
    if (!tr) continue;
    const label = r.status === "found" ? ["hit", "Found"] : r.status === "located" ? ["near", "Right place, reason not stated"] : ["miss", "Missed"];
    const row = el("tr", { className: "ref sev-" + r.ref.severity }, el("td", { colSpan: 3 },
      el("div", {}, el("span", { className: "t" }, r.ref.title), " ", el("span", { className: "badge" }, r.ref.severity), el("span", { className: label[0] }, label[1])),
      el("div", {}, r.ref.comment)));
    // place after any user comment attached to this line
    let anchor = tr; if (anchor.nextElementSibling?.classList.contains("cmt")) anchor = anchor.nextElementSibling;
    anchor.after(row);
  }
  const res = $("#result"); res.replaceChildren();
  const sum = el("div", { className: "sum" }, el("div", { className: "score" }, `${g.score}/100`));
  if (g.total === 0) {
    sum.append(el("p", {}, g.commentCount === 0
      ? "This change is correct. Approving without invented problems is the right review."
      : `This change is correct, so ${g.stray.length} of your comments flagged problems that are not there. Check each against the code before raising it.`));
  } else {
    sum.append(el("ul", {},
      el("li", {}, `Found and explained: ${g.found} of ${g.total}`),
      el("li", {}, `Right line, but the reason was not stated: ${g.located}`),
      el("li", {}, `Missed: ${g.missed}`),
      el("li", {}, `Comments that matched no reference finding: ${g.stray.length}` + (g.stray.length ? " (each costs 10 points; they may still be valid style notes)" : ""))));
    sum.append(el("p", { className: "hint" }, "A finding counts as explained when your comment sits within two lines of it and uses the key idea. The reference review is one careful reading, not the only valid one."));
  }
  res.append(sum);
  const best = store.get(); if (best[current.ex.id] == null || g.score > best[current.ex.id]) { best[current.ex.id] = g.score; store.set(best); }
  renderList(); renderActions();
  res.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

open((location.hash || "").slice(1) && exercises.some(e => e.id === location.hash.slice(1)) ? location.hash.slice(1) : exercises[0].id);
