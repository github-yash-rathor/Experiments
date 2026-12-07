# DISTI_SUPPORT_TASKS — speed optimizations (2026-12-07)

## Backup

- Pre-change export: `backups/DISTI_SUPPORT_TASKS-pre-optimize-2026-12-07.json`
- Repo source of truth for Code nodes: `code/*.js`

## VM branch

| Change | Effect |
|--------|--------|
| **Create tab only on sheet branch** — removed `Has tickets?` → `Create`; `Skip sheet on manual?` [write] → `Create` → `Read` | Skips Google Sheets create on manual runs; avoids failed create when tab exists on Jira path |
| **Jira retries** 3→2, wait 2s→1.5s | Slightly faster failure/recovery |
| **executeOnce** on `VM · Build VM summary` | One Slack VM payload per run |

VM + DD still fan out from `DD · Time window` (Jira ∥ 4× Datadog HTTP).

## DD branch

| Change | Effect |
|--------|--------|
| **`Parse` → `Aggregate` → Slack** (removed `Sheet output` → `Aggregate`) | DD Slack no longer waits for sheet read/dedupe/append |
| **`Ensure today tab` → `Read today tab`** (removed parallel `Parse` → `Read`) | Avoids read-before-tab-exists retries |
| **executeOnce** on `DD · Aggregate for Slack` and `DD · Sheet output` | Less duplicate work |
| **HTTP retries** 3→2 for all four Datadog nodes | Faster on transient errors |

## Workflow settings

- `saveDataSuccessExecution: none` — less I/O on successful runs (manual executions still listed).

## Not split into sub-workflows

Single workflow keeps one schedule, shared `DD · Time window` context, and two Slack posts. Sub-workflows add orchestration overhead on a single n8n instance.

## Restore pre-optimize

Import `backups/DISTI_SUPPORT_TASKS-pre-optimize-2026-12-07.json` in n8n UI or diff against current workflow.