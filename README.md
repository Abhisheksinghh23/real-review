# Real Review

**Live demo:** https://abhisheksinghh23.github.io/real-review/

Practise code review. Read a pull request diff, click lines to leave comments, submit, then compare against a reference review. Everything runs in the browser with no build step and no backend.

## How it works

- `js/diff.js` parses unified diffs (multi-file, multi-hunk) and gives every line a new-side line number.
- `js/exercises.js` holds six exercises: five with planted defects (SQL injection, non-awaited `forEach`, `=` versus `===`, empty effect dependencies, weak password reset, double-charge on retry) and one clean change, where the right review is approval. Findings are anchored to a code snippet, not a hard-coded line number.
- `js/grade.js` grades a review. A finding is **found** when a comment is in the same file within two lines and contains the key idea and reads like a sentence (at least 5 words, 1 of them an ordinary function word, so a pile of keywords earns nothing; keyword groups are ANDed, alternatives within a group are ORed). A comment in the right place without the idea counts as half. Comments matching no finding cost 10 points each, up to 40, so spraying comments does not pay. On the clean exercise, no comments scores 100.
- Best scores are stored in `localStorage`.

## Data and rights

The original idea was to replay real merged pull requests and compare with the real reviewers' comments. The reuse terms for public review comments are unresolved, so this version uses **original exercises and original reference comments written for this project**. No third-party review text is included. `js/exercises.js` is the only place data lives, so a licensed dataset can be added later.

## Limits

Grading is keyword and proximity based, not semantic. A correct comment worded unusually can score as "right place, reason not stated", and a fluent sentence that happens to contain the keywords but is wrong would still be credited. It is a practice tool, not an assessment. The six exercises are a small set. Reference reviews are one careful reading, not the only valid one.

## Tests

```
node --test test/            # parser, grading rules, exercise integrity
npm i playwright && python3 -m http.server 8123 &
node test/e2e.mjs            # full browser run: every exercise, partial credit, mobile layout
```
