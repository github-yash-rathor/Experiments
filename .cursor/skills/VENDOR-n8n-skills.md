# Vendored n8n skills

Source: [czlonkowski/n8n-skills](https://github.com/czlonkowski/n8n-skills) @ `main` (MIT — `n8n-skills-vendor-LICENSE.txt`).

## Included (12 packs)

| Folder | ~lines SKILL.md |
| --- | --- |
| n8n-expression-syntax | 709 |
| n8n-workflow-patterns | 551 |
| n8n-node-configuration | 559 |
| n8n-validation-expert | 523 |
| n8n-mcp-tools-expert | 496 |
| n8n-code-javascript | 428 |
| n8n-agents | 312 |
| n8n-code-tool | 338 |
| n8n-error-handling | 284 |
| n8n-binary-and-data | 249 |
| n8n-subworkflows | 251 |
| n8n-code-python | 213 |
| n8n-self-hosting | 189 |

Each pack includes supporting `*.md` files referenced from `SKILL.md`.

## Not copied

- `using-n8n-mcp-skills` — replaced by **`n8n-skills-router`** (Cursor + `user-n8n` MCP).
- `n8n-multi-instance` — only for community n8n-mcp multi-instance accounts.

## Repo-specific (not from vendor)

- `update-n8n-docker` — `N8N/docker-compose.yaml` upgrades.
- `capture-user-preference` — persist Cursor rules/skills.

## Refresh from upstream

```bash
git clone --depth 1 https://github.com/czlonkowski/n8n-skills.git /tmp/n8n-skills
# copy same folder list as in VENDOR doc, then re-apply n8n-self-hosting local-dev patch
```