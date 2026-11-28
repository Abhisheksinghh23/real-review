// Grades a user's review against reference findings.
// comment: {path, n, text}   ref: {path, n, title, keywords: string[][], comment, severity}
// A comment "locates" a finding when it is in the same file within `tolerance` lines.
// It "explains" it when its text contains at least one word from every keyword group
// (groups are ANDed, words within a group are alternatives).
const STOP = new Set("the a an is are was to this it its use should of for and with but not can will be so if on in as that there here would could need needs because".split(" "));
// A comment must read like a sentence: at least 5 words, at least 1 of them common
// function words. This stops a bare pile of keywords from earning credit.
export function substantive(text) {
  const words = text.toLowerCase().match(/[a-z0-9_']+/g) || [];
  return words.length >= 5 && words.filter(w => STOP.has(w)).length >= 1;
}
export function explains(text, keywords) {
  const t = text.toLowerCase();
  return substantive(text) && keywords.every(group => group.some(w => t.includes(w.toLowerCase())));
}

export function grade(comments, refs, tolerance = 2) {
  const used = new Set();
  const results = refs.map(r => ({ ref: r, status: "missed", comment: null }));
  // a comment on the exact line wins, then an explaining comment, then the closest;
  // each comment claims at most one finding
  const pairs = [];
  results.forEach((res, ri) => comments.forEach((c, ci) => {
    if (c.path === res.ref.path && Math.abs(c.n - res.ref.n) <= tolerance && c.text.trim())
      pairs.push({ ri, ci, d: Math.abs(c.n - res.ref.n), exact: c.n === res.ref.n ? 0 : 1, ex: explains(c.text, res.ref.keywords) ? 0 : 1 });
  }));
  pairs.sort((a, b) => a.exact - b.exact || a.ex - b.ex || a.d - b.d);
  const doneRef = new Set();
  for (const p of pairs) {
    if (doneRef.has(p.ri) || used.has(p.ci)) continue;
    doneRef.add(p.ri); used.add(p.ci);
    results[p.ri].comment = comments[p.ci];
    results[p.ri].status = p.ex === 0 ? "found" : "located";
  }
  const stray = comments.filter((c, i) => c.text.trim() && !used.has(i));
  const found = results.filter(r => r.status === "found").length;
  const located = results.filter(r => r.status === "located").length;
  const total = refs.length;
  const nonEmpty = comments.filter(c => c.text.trim()).length;
  const score = total === 0
    ? Math.max(0, 100 - stray.length * 25)
    : Math.max(0, Math.round(((found + 0.5 * located) / total) * 100 - Math.min(40, stray.length * 10)));
  return { results, stray, found, located, missed: total - found - located, total, score, commentCount: nonEmpty };
}
