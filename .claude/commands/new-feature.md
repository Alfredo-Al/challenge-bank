---
description: Plan and implement a feature following the project's architecture, with tests
argument-hint: <feature description>
---

Implement: $ARGUMENTS

1. Read `CLAUDE.md` and the relevant files in `.claude/rules/` (always `engineering.md`).
2. Look at how similar code is already done in the repo and follow it. Propose a short plan
   (files to touch, error cases, store changes) and wait for confirmation if it spans more than
   one module/component. Prefer the smallest design that meets the requirement.
3. Suggest the branch name and create it.
4. Implement only the layers the change needs; reuse existing helpers, types and DTOs.
5. Write tests alongside; run tests, lint and type-check in the affected package.
6. Review the diff for leftovers, duplication and N+1 queries. Summarize what changed and what
   is left. Do not push.
