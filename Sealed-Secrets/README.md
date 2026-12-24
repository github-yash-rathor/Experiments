# Sealed-Secrets Viewer

Next.js app that reads SDM/kube contexts from your kubeconfig (like `kubectl config get-contexts | grep kube`), lists pods, shows referenced Secrets (volumes, env, imagePullSecrets, ServiceAccount), and can **Reveal** + copy decoded values.

## Prerequisites

- Node 22+ (local) or Docker
- StrongDM (`sdm`) authenticated on the host
- Kubeconfig entries for your SDM Kubernetes resources

## Quick start (Docker)

1. Connect the SDM resource(s) you want to browse:

```bash
sdm connect aws-dev-tools-use1-kube-write
kubectl config get-contexts | grep kube
```

2. Run the viewer (bound to localhost only):

```bash
cd Experiments/Sealed-Secrets
# optional: export APP_TOKEN=change-me
docker compose up --build
```

3. Open [http://localhost:3080](http://localhost:3080).

Compose mounts `~/.kube` read-only and rewrites `127.0.0.1` / `localhost` cluster endpoints to `host.docker.internal` so the container can reach the SDM local proxy.

## Local development

```bash
cd Experiments/Sealed-Secrets
cp .env.example .env.local   # optional
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## API

| Endpoint | Description |
|----------|-------------|
| `GET /api/cluster?probe=1` | Reports `authRequired` without kube access |
| `GET /api/cluster` | Lists kube contexts (`?context=`) |
| `GET /api/pods` | List pods with secret refs (`?context=`, `?onlyWithSecrets=`, `?limit=`) |
| `GET /api/pods/:ns/:name/secrets` | Pod secret refs + ServiceAccount enrichment |
| `GET /api/secrets/:ns/:name` | Decoded Secret data |

When `APP_TOKEN` is set, send `X-App-Token: <token>` (or `Authorization: Bearer <token>`).

## Environment

| Variable | Purpose |
|----------|---------|
| `KUBE_CONTEXT` | Optional preferred default context |
| `KUBECONFIG` | Path to kubeconfig (optional) |
| `APP_TOKEN` | Optional gate for API + UI unlock |
| `KUBE_REWRITE_LOCALHOST` | `true` in Docker to reach host SDM proxy |
| `KUBE_DOCKER_HOST` | Host alias (default `host.docker.internal`) |

## Notes

- Context list filters names containing `kube`.
- You still need `sdm connect <context>` before API calls to that cluster succeed.
- Port bind is `127.0.0.1:3080` so the UI is not exposed on the LAN by default.
- Binary secret values are shown as base64 instead of corrupted UTF-8.
