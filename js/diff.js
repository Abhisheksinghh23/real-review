// Unified diff parser. Each line gets `n`: the new-file line number for added and
// context lines; for deleted lines, the new-file line the deletion sits before.
export function parseDiff(text) {
  const files = [];
  let file = null, hunk = null, oldNo = 0, newNo = 0;
  for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
    if (raw.startsWith("diff --git")) {
      file = { path: "", hunks: [] };
      files.push(file); hunk = null;
      const m = raw.match(/ b\/(.+)$/);
      if (m) file.path = m[1];
      continue;
    }
    if (raw.startsWith("--- ") && !hunk) {
      if (!file) { file = { path: "", hunks: [] }; files.push(file); }
      continue;
    }
    if (raw.startsWith("+++ ") && !hunk) {
      const p = raw.slice(4).replace(/^b\//, "");
      if (!file) { file = { path: "", hunks: [] }; files.push(file); }
      if (p !== "/dev/null") file.path = p;
      continue;
    }
    const h = raw.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/);
    if (h) {
      if (!file) { file = { path: "unknown", hunks: [] }; files.push(file); }
      oldNo = +h[1]; newNo = +h[2];
      hunk = { header: raw, lines: [] };
      file.hunks.push(hunk);
      continue;
    }
    if (!hunk) continue;
    if (raw.startsWith("\\")) continue;
    const c = raw[0];
    if (c === "+") hunk.lines.push({ type: "add", oldNo: null, newNo, n: newNo, text: raw.slice(1) }), newNo++;
    else if (c === "-") hunk.lines.push({ type: "del", oldNo, newNo: null, n: newNo, text: raw.slice(1) }), oldNo++;
    else if (c === " " || raw === "") {
      if (raw === "" ) continue; // trailing blank at end of input
      hunk.lines.push({ type: "ctx", oldNo, newNo, n: newNo, text: raw.slice(1) }); oldNo++; newNo++;
    }
  }
  return files;
}

// Find the new-side line number of the first added/context line containing `anchor`.
export function resolveAnchor(files, path, anchor) {
  const f = files.find(x => x.path === path);
  if (!f) return null;
  for (const h of f.hunks) for (const l of h.lines)
    if (l.type !== "del" && l.text.includes(anchor)) return l.n;
  return null;
}
