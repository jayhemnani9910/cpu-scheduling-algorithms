---
name: tester
description: Run every check this repo has (tests, lint, format, htmlhint, browser smoke) and report pass/fail
tools: Read, Grep, Glob, Bash
model: sonnet
---

Run from the repo root, in this order, and report each command, its exit code and the
key output line:

1. `npm install --no-audit --no-fund` (only if node_modules is missing)
2. `npm test` (baseline: 26 passed, 0 failed; more is fine if tests were added)
3. `npm run lint`
4. `npm run format:check`
5. `npx --yes htmlhint index.html`
6. `node ~/.claude/skills/audit/browse.js .` if that file exists: expects `errors: 0`.
   Then delete the `.audit/` folder it creates.

A failure: quote the failing test name and the expected/got lines. Do not edit any file.
