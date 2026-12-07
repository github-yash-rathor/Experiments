---
name: n8n-skills-router
description: >-
  Entry point for building, editing, validating, or debugging n8n workflows in Cursor.
  Read this first on any n8n workflow, node, expression, Code node, AI agent, or automation
  task — then load the specialist skill from .cursor/skills/ (vendor pack from
  czlonkowski/n8n-skills). For Docker bumps on this repo, use update-n8n-docker instead.
---

# n8n skills router (Cursor)

Vendor skills live under **`.cursor/skills/`** (MIT, [czlonkowski/n8n-skills](https://github.com/czlonkowski/n8n-skills)). **Read the matching `SKILL.md` (and linked `*.md` in that folder) before configuring nodes or calling MCP tools.**

## MCP in this workspace

- **Official n8n MCP** — namespace `user-n8n` (`search_nodes`, `validate_workflow`, `create_workflow_from_code`, etc.). Discover tools with `GetDynamicTools` before `CallDynamicTool`.
- **`n8n-mcp-tools-expert`** skill describes the community **n8n-mcp** server (different tool names). Use it for *patterns* (validation profiles, short vs long `nodeType`); map actions to `user-n8n` when both exist.

## Non-negotiables

1. **Load the specialist skill** before expressions, node config, Code, or workflow design.
2. **Validate before activate** — run workflow validation; inspect connections after updates. Green runs can hide bad expressions (`null`).
3. **Secrets in credentials** — not Set nodes or compose committed to git. See `n8n-secrets` rule.

## Skill index (included in this repo)

| Skill folder | Use when |
| --- | --- |
| `n8n-workflow-patterns` | Designing flows (webhook, HTTP, DB, schedule, AI) |
| `n8n-expression-syntax` | `{{ }}`, `$json`, webhook `.body`, mapping between nodes |
| `n8n-node-configuration` | Any node params, dependencies, native nodes vs Code |
| `n8n-validation-expert` | Validation errors, false positives, review checklist |
| `n8n-mcp-tools-expert` | MCP discovery, validate profiles, node type forms |
| `n8n-code-javascript` | Code node (JS) — default over Python |
| `n8n-code-python` | Code node (Python) — only when asked |
| `n8n-code-tool` | AI Agent **Code Tool** (`toolCode`) — not the same as Code node |
| `n8n-error-handling` | Error outputs, retries, webhook 4xx/5xx, Error Trigger |
| `n8n-binary-and-data` | Files, `$binary`, attachments, agent file boundaries |
| `n8n-subworkflows` | Execute Workflow, reuse, large graphs |
| `n8n-agents` | AI Agent, tools, `$fromAI`, memory, RAG (pairs with Ollama in compose) |
| `n8n-self-hosting` | Production VM: Caddy, queue mode, backup/hardening |
| `update-n8n-docker` | **This repo:** pin image in `N8N/docker-compose.yaml`, pull/up |

**Not included:** `n8n-multi-instance` (needs community n8n-mcp multi-instance).

## Local deploy vs production deploy

| Goal | Skill |
| --- | --- |
| Update running container in `Experiments/N8N/` | `update-n8n-docker` |
| New production server / queue / TLS | `n8n-self-hosting` |

## Native node first

Prefer service nodes and native transform nodes over Code. See the job table in upstream `using-n8n-mcp-skills` (same rules in `n8n-node-configuration` / `n8n-code-javascript`).