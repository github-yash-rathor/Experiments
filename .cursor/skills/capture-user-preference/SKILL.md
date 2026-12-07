---
name: capture-user-preference
description: >-
  Persist a user's lasting format or process preference into this repo's
  .cursor/rules or .cursor/skills so they do not need to repeat it. Use when the
  user says they want things done a certain way going forward, asks to save a
  format/process as a rule or skill, or says "remember this process / don't make
  me repeat this".
---

# Capture user preference into rules or skills

## Goal

Turn a lasting “do it like this” preference into a durable artifact in this repo.

## Rule vs skill

| Prefer | When |
| --- | --- |
| **Rule** (`.cursor/rules/*.mdc`) | Always or when matching files are open: secrets, compose conventions, commit policy |
| **Skill** (`.cursor/skills/<name>/SKILL.md`) | Multi-step runbooks: update n8n, backup/restore, capture preference |

## Steps

1. **Extract** the preference in the user’s words.
2. **Search** `.cursor/rules/` and `.cursor/skills/` for overlap.
3. **Update** or **create** — rule frontmatter: `description`, `alwaysApply` or `globs`.
4. Keep templates concrete; do not invent process the user did not ask for.
5. Tell the user path(s) and one-line purpose.

## Rule file shape

```yaml
---
description: Short what/when
alwaysApply: true
---
```

Or file-scoped: `globs: N8N/**`, `alwaysApply: false`.

## Examples for this repo

- Pin n8n versions / update compose workflow → extend `n8n-docker.mdc` or `update-n8n-docker` skill
- Never commit `n8n-data` → `n8n-secrets.mdc`
- Commit only when asked → `git-commits.mdc`
- Bullet answers with counts when known → `capture-preferences.mdc`

## Anti-patterns

- One-off bugfix as a rule
- Duplicating an existing rule
- Secrets or paths under `n8n-data` in rules/skills