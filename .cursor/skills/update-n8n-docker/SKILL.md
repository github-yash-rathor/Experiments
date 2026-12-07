---
name: update-n8n-docker
description: >-
  Bump or apply a pinned n8n Docker image version in N8N/docker-compose.yaml and
  recreate the container. Use when the user asks to update n8n, upgrade the image,
  apply compose changes, or sync to a new release tag.
---

# Update n8n (Docker Compose)

## Preconditions

- Compose file: `N8N/docker-compose.yaml`
- Workdir for commands: `N8N/`
- Image pattern: `n8nio/n8n:<version>` (or `docker.n8n.io/n8nio/n8n:<version>`)

## 1. Set the version

Edit `image:` and the comment to the target semver (e.g. `3.4.1`). Confirm release notes for breaking changes: [n8n releases](https://github.com/n8n-io/n8n/releases).

## 2. Backup (recommended)

```bash
cd N8N
cp -a ./n8n-data "./n8n-data-backup-$(date +%Y%m%d)"
```

## 3. Pull and recreate

Per [n8n Docker Compose update](https://docs.n8n.io/deploy/host-n8n/install-options/install-with-docker):

```bash
cd N8N
docker compose pull
docker compose down
docker compose up -d
```

If pull fails with Docker Hub `EOF`, switch image to `docker.n8n.io/n8nio/n8n:<version>` and retry.

## 4. Verify

```bash
docker compose exec n8n n8n --version
docker compose logs n8n --since 2m
```

Do not stop the container while logs show migrations in progress.

## 5. Optional cleanup

After confirming UI and workflows: `docker image prune` (frees old n8n image layers).

## Rollback

Stop stack, restore `n8n-data` backup, revert `image:` tag, `docker compose up -d`. Large version jumps may require DB restore if migrations are not reversible.