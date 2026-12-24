# Sealed-Secrets Viewer

Small Next.js app that reads all SDM/kube contexts from your kubeconfig (like `kubectl config get-contexts | grep kube`), lets you pick a cluster, lists pods, and shows which **Secret** resources each pod references. Secret **values are never displayed**.

## Prerequisites

- Node 22+ (local) or Docker
- StrongDM (`sdm`) authenticated on the host
- Kubeconfig entries for your SDM Kubernetes resources

## Quick start (Docker)

1. Connect the SDM resource(s) you want to browse:

```bash
sdm connect aws-dev-tools-use1-kube-write
# or whichever context you need
kubectl config get-contexts | grep kube
```

2. Run the viewer:

```bash
cd Experiments/Sealed-Secrets
docker compose up --build
```

3. Open [http://localhost:3080](http://localhost:3080) and pick a cluster from the dropdown.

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
| `GET /api/cluster` | Lists kube contexts + current selection (`?context=` optional) |
| `GET /api/pods` | List pods (`?context=` required for a specific cluster) |
| `GET /api/pods/:ns/:name/secrets` | Secret refs for one pod (`?context=`) |

## Environment

| Variable | Purpose |
|----------|---------|
| `KUBE_CONTEXT` | Optional preferred default context |
| `KUBECONFIG` | Path to kubeconfig (optional) |
| `KUBE_REWRITE_LOCALHOST` | `true` in Docker to reach host SDM proxy |
| `KUBE_DOCKER_HOST` | Host alias (default `host.docker.internal`) |

## Notes

- Context list filters names containing `kube` (same spirit as your `grep kube`).
- You still need `sdm connect <context>` for a cluster before API calls to it succeed.
- “Secrets inside a pod” means Secrets **referenced** by the pod spec—not decoded data. Decode-in-UI can be added later if you want that step automated.
