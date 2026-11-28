// Original review exercises written for this project. Every diff, description and
// reference comment here is original work; no third-party review text is used.
// Findings are anchored by a snippet of the changed line, not by a hard-coded number.

function hunkHeader(body, o, n) {
  let oc = 0, nc = 0;
  for (const l of body.split("\n")) { if (l[0] === "+") nc++; else if (l[0] === "-") oc++; else { oc++; nc++; } }
  return `@@ -${o},${oc} +${n},${nc} @@`;
}
export function buildDiff(files) {
  return files.map(f => {
    const body = f.body.replace(/^\n/, "").replace(/\n$/, "");
    return `diff --git a/${f.path} b/${f.path}\n--- a/${f.path}\n+++ b/${f.path}\n${hunkHeader(body, f.start[0], f.start[1])}\n${body}\n`;
  }).join("");
}

const E = [];

E.push({
  id: "pagination", title: "Order history pagination", lang: "JavaScript", difficulty: "Easy",
  description: "Adds paging and a customer filter to the order history endpoint of an Express app.",
  files: [{ path: "src/orders.js", start: [10, 10], body: `
 const PAGE_SIZE = 20;
 
-export async function listOrders(db, customerId) {
-  return db.query("SELECT * FROM orders WHERE customer_id = $1 ORDER BY id", [customerId]);
+export async function listOrders(db, customerId, page, status) {
+  const offset = page * PAGE_SIZE;
+  let sql = "SELECT * FROM orders WHERE customer_id = " + customerId;
+  if (status) sql += " AND status = '" + status + "'";
+  sql += " ORDER BY id LIMIT " + PAGE_SIZE + " OFFSET " + offset;
+  return db.query(sql);
 }
` }],
  findings: [
    { path: "src/orders.js", anchor: "AND status = '", severity: "critical", title: "SQL injection via status",
      keywords: [["inject", "sanitiz", "escape", "parameter", "prepared", "bind", "concatenat", "untrusted", "arbitrary sql", "break out", "user input", "user-controlled", "user controlled"]],
      comment: "status comes straight from the request and is concatenated into the SQL string. Anyone can send status=x' OR '1'='1 and read other customers' rows. Keep the $1 placeholder style and pass status as a bound parameter." },
    { path: "src/orders.js", anchor: "WHERE customer_id = \" + customerId", severity: "critical", title: "customerId also concatenated",
      keywords: [["inject", "parameter", "prepared", "bind", "concatenat", "interpolat", "placeholder", "untrusted", "escape", "user controlled", "user-controlled"]],
      comment: "The original code used a placeholder for customerId and this change removes it. Same injection risk, and the diff makes it worse than before." },
    { path: "src/orders.js", anchor: "const offset = page * PAGE_SIZE", severity: "major", title: "Page numbering and validation",
      keywords: [["page", "offset", "negative", "validate", "zero", "one-based", "1-based", "0-based", "nan", "integer"]],
      comment: "page is not validated. A negative or NaN page produces a bad OFFSET or a SQL error. Also decide whether pages start at 0 or 1 and document it; callers sending page=1 will skip the first 20 orders if this is zero-based." },
  ],
});

E.push({
  id: "retry", title: "Retry wrapper for payment calls", lang: "Python", difficulty: "Medium",
  description: "Adds a retry helper around a payment provider charge call.",
  files: [{ path: "billing/charge.py", start: [1, 1], body: `
 import time
 import requests
 
+def charge(order_id, amount_cents, retries=3, log=[]):
+    for attempt in range(retries):
+        try:
+            resp = requests.post(
+                "https://pay.example.test/v1/charges",
+                json={"order": order_id, "amount": amount_cents},
+            )
+            return resp.json()
+        except Exception:
+            log.append(attempt)
+            time.sleep(1)
+    return None
` }],
  findings: [
    { path: "billing/charge.py", anchor: "def charge(", severity: "major", title: "Mutable default argument",
      keywords: [["mutable", "default", "shared", "list"]],
      comment: "log=[] is created once and shared across every call, so the list grows for the life of the process and mixes attempts from different orders. Use log=None and create the list inside." },
    { path: "billing/charge.py", anchor: "json={\"order\"", severity: "critical", title: "Retrying a charge without an idempotency key",
      keywords: [["idempot", "duplicate", "double", "twice", "charged again", "double-charge", "double charge"]],
      comment: "If the first request reached the provider but the response was lost, the retry charges the customer twice. Send an idempotency key derived from order_id and reuse it on each attempt." },
    { path: "billing/charge.py", anchor: "resp = requests.post(", severity: "major", title: "No timeout",
      keywords: [["timeout", "hang", "block", "forever", "indefinite"]],
      comment: "requests.post has no timeout, so a stalled connection blocks the worker forever and the retry loop never gets a chance to run." },
    { path: "billing/charge.py", anchor: "except Exception:", severity: "major", title: "Swallowed errors and silent None",
      keywords: [["swallow", "broad", "bare", "silent", "none", "log", "raise", "status", "exception"]],
      comment: "Catching every Exception hides programming errors, and HTTP 4xx or 5xx responses are never checked, so a declined card is returned as if it succeeded. After all retries the function returns None and callers cannot tell why. Retry only on network errors and 5xx, check resp.status_code, and raise at the end." },
  ],
});

E.push({
  id: "foreach", title: "Bulk email notifier", lang: "JavaScript", difficulty: "Medium",
  description: "Sends a reminder email to every user with an unpaid invoice.",
  files: [{ path: "jobs/remind.js", start: [3, 3], body: `
 import { sendMail } from "../lib/mail.js";
 
+export async function remindUnpaid(users, invoices) {
+  const sent = [];
+  users.forEach(async (user) => {
+    const owed = invoices.filter(i => i.userId = user.id && !i.paid);
+    if (owed.length > 0) {
+      await sendMail(user.email, "Payment reminder", "You owe " + owed.length + " invoices");
+      sent.push(user.email);
+      console.log("sent to", user.email, "token", user.apiToken);
+    }
+  });
+  return sent;
+}
` }],
  findings: [
    { path: "jobs/remind.js", anchor: "users.forEach(async", severity: "critical", title: "forEach does not await",
      keywords: [["foreach", "await", "async", "promise", "empty", "before", "wait"]],
      comment: "forEach ignores the promises returned by the async callback. remindUnpaid returns sent while it is still empty, and any rejected sendMail becomes an unhandled rejection. Use a for...of loop with await, or Promise.allSettled over a map." },
    { path: "jobs/remind.js", anchor: "i.userId = user.id", severity: "critical", title: "Assignment instead of comparison",
      keywords: [["assign", "===", "==", "compar", "typo", "mutat", "overwrit"]],
      comment: "i.userId = user.id assigns. It overwrites userId on every invoice and the condition is almost always truthy, so every user is told they owe money. It should be ===, and wrapped so the paid check applies correctly." },
    { path: "jobs/remind.js", anchor: "user.apiToken", severity: "major", title: "Secret written to logs",
      keywords: [["token", "secret", "log", "credential", "leak", "sensitive", "pii"]],
      comment: "The user's API token is written to the log. Log the user id, never credentials." },
  ],
});

E.push({
  id: "effect", title: "Live search box (React)", lang: "TypeScript", difficulty: "Medium",
  description: "Fetches results as the user types in a search box.",
  files: [{ path: "src/Search.tsx", start: [5, 5], body: `
 export function Search({ api }: { api: Api }) {
   const [q, setQ] = useState("");
   const [results, setResults] = useState<Item[]>([]);
+
+  useEffect(() => {
+    api.search(q).then(r => setResults(r));
+  }, []);
 
   return (
     <div>
-      <input value={q} onChange={e => setQ(e.target.value)} />
+      <input value={q} onChange={e => { setQ(e.target.value); }} />
+      <ul>{results.map(r => <li>{r.name}</li>)}</ul>
     </div>
   );
 }
` }],
  findings: [
    { path: "src/Search.tsx", anchor: "}, []);", severity: "critical", title: "Empty dependency array",
      keywords: [["dependenc", "deps", "[]", "once", "mount", "first render", "never", "stale"]],
      comment: "The empty dependency array means the search runs once on mount with q = \"\" and never again. Typing does nothing. q must be in the dependency list." },
    { path: "src/Search.tsx", anchor: "api.search(q).then", severity: "major", title: "Out-of-order responses and no cleanup",
      keywords: [["race", "cancel", "abort", "cleanup", "out of order", "stale", "debounce", "unmount", "latest"]],
      comment: "Once q is a dependency, responses can arrive out of order and an older query can overwrite newer results. Add a cancelled flag or AbortController in the effect cleanup, and debounce so each keystroke does not hit the API. No error handling either." },
    { path: "src/Search.tsx", anchor: "results.map(r => <li>", severity: "minor", title: "Missing key",
      keywords: [["key"]],
      comment: "List items need a stable key, for example r.id." },
  ],
});

E.push({
  id: "login", title: "Password reset token check", lang: "Python", difficulty: "Hard",
  description: "Verifies a password reset token and sets a new password.",
  files: [{ path: "auth/reset.py", start: [1, 1], body: `
 import hashlib
 import random
 import string
 
+def make_token():
+    return "".join(random.choice(string.ascii_letters) for _ in range(8))
+
+def verify_and_reset(user, token, new_password):
+    if user.reset_token == token:
+        user.password_hash = hashlib.md5(new_password.encode()).hexdigest()
+        user.save()
+        return True
+    return False
` }],
  findings: [
    { path: "auth/reset.py", anchor: "random.choice(", severity: "critical", title: "Predictable, short token",
      keywords: [["secrets", "random", "predict", "entropy", "guess", "crypto", "short", "brute"]],
      comment: "random is not a cryptographic generator and 8 letters is only about 2^45 combinations. Use secrets.token_urlsafe(32)." },
    { path: "auth/reset.py", anchor: "user.reset_token == token", severity: "major", title: "Non-constant-time compare, no expiry",
      keywords: [["constant", "compare_digest", "timing", "expir", "expire", "ttl", "single", "invalidate", "one-time", "reuse"]],
      comment: "Use hmac.compare_digest instead of ==. The token also has no expiry and is not cleared after use, so the same link can reset the password again later." },
    { path: "auth/reset.py", anchor: "hashlib.md5", severity: "critical", title: "MD5 for passwords",
      keywords: [["md5", "bcrypt", "argon", "scrypt", "salt", "slow", "hash"]],
      comment: "Unsalted MD5 is trivially cracked. Use bcrypt, scrypt or argon2 through the project's existing password hasher." },
  ],
});

E.push({
  id: "clean", title: "Extract a helper (clean change)", lang: "JavaScript", difficulty: "Trap",
  description: "A tidy refactor. Sometimes the right review is a short approval.",
  files: [{ path: "src/format.js", start: [1, 1], body: `
-export function label(user) {
-  return user.first + " " + user.last;
-}
-
-export function greeting(user) {
-  return "Hello, " + user.first + " " + user.last + "!";
-}
+export function fullName(user) {
+  return \`\${user.first} \${user.last}\`;
+}
+
+export function label(user) {
+  return fullName(user);
+}
+
+export function greeting(user) {
+  return \`Hello, \${fullName(user)}!\`;
+}
` }],
  findings: [],
});

export const exercises = E.map(e => ({ ...e, diff: buildDiff(e.files) }));
