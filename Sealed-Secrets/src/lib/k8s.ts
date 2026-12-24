import * as fs from "node:fs";
import * as k8s from "@kubernetes/client-node";
import type { V1Container, V1Pod, V1Volume } from "@kubernetes/client-node";
import { isAuthRequired } from "./auth";
import type {
  ClusterInfo,
  DecodedSecret,
  DecodedSecretEntry,
  KubeContextInfo,
  PodSecretRef,
  PodSecretsDetail,
  PodSummary,
  SecretSource,
} from "./types";

type SecretAccumulator = Map<
  string,
  { keys: Set<string>; sources: Set<SecretSource> }
>;

type CachedKubeConfig = {
  kc: k8s.KubeConfig;
  loadedAt: number;
  mtimeMs: number;
  path: string | null;
};

const CACHE_TTL_MS = 15_000;
let cache: CachedKubeConfig | null = null;

function resolveKubeconfigPath(): string | null {
  if (process.env.KUBECONFIG?.trim()) {
    return process.env.KUBECONFIG.trim().split(process.platform === "win32" ? ";" : ":")[0] ?? null;
  }
  if (process.env.HOME) {
    return `${process.env.HOME}/.kube/config`;
  }
  return null;
}

function getConfigMtimeMs(path: string | null): number {
  if (!path) return 0;
  try {
    return fs.statSync(path).mtimeMs;
  } catch {
    return 0;
  }
}

/**
 * SDM local kube proxies often use http://127.0.0.1 — the JS client
 * requires skipTLSVerify for HTTP. Also rewrite localhost for Docker.
 */
function normalizeClustersForRuntime(kc: k8s.KubeConfig) {
  const rewriteLocalhost = process.env.KUBE_REWRITE_LOCALHOST === "true";
  const host = process.env.KUBE_DOCKER_HOST ?? "host.docker.internal";

  kc.clusters = kc.clusters.map((cluster) => {
    let server = cluster.server;
    if (rewriteLocalhost && server) {
      server = server
        .replace("://127.0.0.1", `://${host}`)
        .replace("://localhost", `://${host}`);
    }

    const isHttp = Boolean(server?.startsWith("http:"));
    return {
      ...cluster,
      ...(server !== undefined ? { server } : {}),
      skipTLSVerify: isHttp ? true : cluster.skipTLSVerify,
    };
  });
}

function loadFreshKubeConfig(): k8s.KubeConfig {
  const kc = new k8s.KubeConfig();
  kc.loadFromDefault();
  normalizeClustersForRuntime(kc);
  return kc;
}

function getBaseKubeConfig(forceRefresh = false): k8s.KubeConfig {
  const path = resolveKubeconfigPath();
  const mtimeMs = getConfigMtimeMs(path);
  const now = Date.now();

  if (
    !forceRefresh &&
    cache &&
    cache.path === path &&
    cache.mtimeMs === mtimeMs &&
    now - cache.loadedAt < CACHE_TTL_MS
  ) {
    return cache.kc;
  }

  const kc = loadFreshKubeConfig();
  cache = { kc, loadedAt: now, mtimeMs, path };
  return kc;
}

/** Clone-ish: reuse loaded clusters/users/contexts, set context per call. */
function getKubeConfig(contextOverride?: string): k8s.KubeConfig {
  const base = getBaseKubeConfig();
  const kc = new k8s.KubeConfig();
  kc.loadFromOptions({
    clusters: base.clusters,
    users: base.users,
    contexts: base.contexts,
    currentContext: base.currentContext,
  });

  const context =
    contextOverride?.trim() || process.env.KUBE_CONTEXT?.trim() || undefined;

  if (context) {
    const available = kc.getContexts().map((c) => c.name);
    if (!available.includes(context)) {
      throw new Error(
        `Context "${context}" not found. Available: ${available.join(", ") || "(none)"}`,
      );
    }
    kc.setCurrentContext(context);
  }

  return kc;
}

function getCoreApi(context?: string): k8s.CoreV1Api {
  return getKubeConfig(context).makeApiClient(k8s.CoreV1Api);
}

/** Same idea as `kubectl config get-contexts | grep kube-write`. */
export function listContexts(
  kc: k8s.KubeConfig,
  options?: { kubeOnly?: boolean; writeOnly?: boolean },
): KubeContextInfo[] {
  const current = kc.getCurrentContext();
  const kubeOnly = options?.kubeOnly ?? true;
  const writeOnly = options?.writeOnly ?? false;

  return kc
    .getContexts()
    .filter((ctx) => {
      const name = ctx.name.toLowerCase();
      if (kubeOnly && !name.includes("kube")) return false;
      if (writeOnly && !name.includes("write")) return false;
      return true;
    })
    .map((ctx) => ({
      name: ctx.name,
      cluster: ctx.cluster ?? null,
      namespace: ctx.namespace ?? null,
      current: ctx.name === current,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getClusterInfo(context?: string): ClusterInfo {
  const base = getBaseKubeConfig();
  const writeContexts = listContexts(base, { kubeOnly: true, writeOnly: true });
  const kubeContexts = listContexts(base, { kubeOnly: true });
  const all = listContexts(base, { kubeOnly: false });
  const preferred =
    writeContexts.length > 0 ? writeContexts : kubeContexts;
  const selected =
    context?.trim() ||
    process.env.KUBE_CONTEXT?.trim() ||
    preferred.find((c) => c.current)?.name ||
    preferred[0]?.name ||
    all.find((c) => c.current)?.name ||
    all[0]?.name ||
    "";

  const kc = getKubeConfig(selected || undefined);
  return {
    context: kc.getCurrentContext(),
    cluster: kc.getCurrentCluster()?.name ?? null,
    contexts: preferred.length > 0 ? preferred : all,
    authRequired: isAuthRequired(),
  };
}

function ensureSecret(
  acc: SecretAccumulator,
  name: string,
  source: SecretSource,
  key?: string,
) {
  if (!name) return;
  let entry = acc.get(name);
  if (!entry) {
    entry = { keys: new Set(), sources: new Set() };
    acc.set(name, entry);
  }
  entry.sources.add(source);
  if (key) entry.keys.add(key);
}

function scanVolumes(volumes: V1Volume[] | undefined, acc: SecretAccumulator) {
  for (const volume of volumes ?? []) {
    if (volume.secret?.secretName) {
      ensureSecret(acc, volume.secret.secretName, "volume");
      for (const item of volume.secret.items ?? []) {
        if (item.key) ensureSecret(acc, volume.secret.secretName, "volume", item.key);
      }
    }

    for (const source of volume.projected?.sources ?? []) {
      if (source.secret?.name) {
        ensureSecret(acc, source.secret.name, "projected");
        for (const item of source.secret.items ?? []) {
          if (item.key) {
            ensureSecret(acc, source.secret.name, "projected", item.key);
          }
        }
      }
    }
  }
}

function scanContainers(
  containers: V1Container[] | undefined,
  acc: SecretAccumulator,
) {
  for (const container of containers ?? []) {
    for (const envFrom of container.envFrom ?? []) {
      if (envFrom.secretRef?.name) {
        ensureSecret(acc, envFrom.secretRef.name, "envFrom");
      }
    }

    for (const env of container.env ?? []) {
      const secretKeyRef = env.valueFrom?.secretKeyRef;
      if (secretKeyRef?.name) {
        ensureSecret(acc, secretKeyRef.name, "env", secretKeyRef.key);
      }
    }
  }
}

function scanImagePullSecrets(pod: V1Pod, acc: SecretAccumulator) {
  for (const pull of pod.spec?.imagePullSecrets ?? []) {
    if (pull.name) ensureSecret(acc, pull.name, "imagePull");
  }
}

function toSecretRefs(acc: SecretAccumulator): PodSecretRef[] {
  return Array.from(acc.entries())
    .map(([name, { keys, sources }]) => ({
      name,
      keys: Array.from(keys).sort(),
      sources: Array.from(sources).sort() as SecretSource[],
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function extractSecretRefs(pod: V1Pod): PodSecretRef[] {
  const acc: SecretAccumulator = new Map();
  const spec = pod.spec;

  scanVolumes(spec?.volumes, acc);
  scanContainers(spec?.containers, acc);
  scanContainers(spec?.initContainers, acc);
  scanContainers(spec?.ephemeralContainers, acc);
  scanImagePullSecrets(pod, acc);

  return toSecretRefs(acc);
}

function mergeSecretRefs(
  base: PodSecretRef[],
  extra: PodSecretRef[],
): PodSecretRef[] {
  const acc: SecretAccumulator = new Map();
  for (const ref of [...base, ...extra]) {
    for (const source of ref.sources) {
      ensureSecret(acc, ref.name, source);
    }
    const entry = acc.get(ref.name);
    if (entry) {
      for (const key of ref.keys) entry.keys.add(key);
    }
  }
  return toSecretRefs(acc);
}

/**
 * Strip trailing -XXXX-XXX from pod names.
 * e.g. disti-connector-auto-test-2-29967960-7nnxl → disti-connector-auto-test-2
 *      disti-connector-7df7d75775-8cq2q → disti-connector
 */
export function displayNameFromPodName(podName: string): string {
  const match = podName.match(/^(.+)-([a-z0-9]{5,})-([a-z0-9]{5})$/i);
  return match?.[1] ?? podName;
}

function toSummary(pod: V1Pod): PodSummary {
  const secrets = extractSecretRefs(pod);
  const name = pod.metadata?.name ?? "";
  return {
    name,
    displayName: displayNameFromPodName(name),
    namespace: pod.metadata?.namespace ?? "",
    phase: pod.status?.phase ?? "Unknown",
    secretCount: secrets.length,
    secrets,
    serviceAccountName:
      pod.spec?.serviceAccountName ?? pod.spec?.serviceAccount ?? null,
    replicaCount: 1,
  };
}

/** Collapse pods that share the same stripped display name within a namespace. */
export function dedupePodsByDisplayName(pods: PodSummary[]): PodSummary[] {
  const map = new Map<string, PodSummary>();

  for (const pod of pods) {
    const key = `${pod.namespace}/${pod.displayName}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, { ...pod, replicaCount: 1 });
      continue;
    }

    const secrets = mergeSecretRefs(existing.secrets, pod.secrets);
    const preferRunning =
      existing.phase === "Running" || pod.phase !== "Running"
        ? existing
        : pod;

    map.set(key, {
      ...preferRunning,
      displayName: pod.displayName,
      secrets,
      secretCount: secrets.length,
      replicaCount: existing.replicaCount + 1,
      name:
        preferRunning.phase === "Running"
          ? preferRunning.name
          : existing.name,
      phase:
        existing.phase === "Running" || pod.phase === "Running"
          ? "Running"
          : preferRunning.phase,
    });
  }

  return Array.from(map.values()).sort((a, b) => {
    const nsCmp = a.namespace.localeCompare(b.namespace);
    return nsCmp !== 0
      ? nsCmp
      : a.displayName.localeCompare(b.displayName);
  });
}

export async function listPods(
  namespace?: string,
  context?: string,
  options?: { onlyWithSecrets?: boolean; limit?: number },
): Promise<PodSummary[]> {
  const api = getCoreApi(context);
  const ns = namespace?.trim();
  const limit = options?.limit;

  const list = ns
    ? await api.listNamespacedPod({
        namespace: ns,
        ...(limit ? { limit } : {}),
      })
    : await api.listPodForAllNamespaces({
        ...(limit ? { limit } : {}),
      });

  let pods = dedupePodsByDisplayName(
    (list.items ?? []).map(toSummary).filter((p) => p.name),
  );

  if (options?.onlyWithSecrets) {
    pods = pods.filter((p) => p.secretCount > 0);
  }

  return pods;
}

/** Enrich a pod's secret refs with ServiceAccount-linked secrets (one SA read). */
export async function getPodSecrets(
  namespace: string,
  name: string,
  context?: string,
  existing?: PodSecretRef[],
): Promise<PodSecretsDetail> {
  const api = getCoreApi(context);
  const pod = await api.readNamespacedPod({ name, namespace });
  let secrets = existing?.length ? existing : extractSecretRefs(pod);

  const saName =
    pod.spec?.serviceAccountName ?? pod.spec?.serviceAccount ?? "default";

  try {
    const sa = await api.readNamespacedServiceAccount({
      name: saName,
      namespace,
    });
    const saAcc: SecretAccumulator = new Map();
    for (const s of sa.secrets ?? []) {
      if (s.name) ensureSecret(saAcc, s.name, "serviceAccount");
    }
    for (const s of sa.imagePullSecrets ?? []) {
      if (s.name) ensureSecret(saAcc, s.name, "serviceAccount");
    }
    secrets = mergeSecretRefs(secrets, toSecretRefs(saAcc));
  } catch {
    // SA may not exist or lack permission — keep pod-spec refs
  }

  return {
    name: pod.metadata?.name ?? name,
    namespace: pod.metadata?.namespace ?? namespace,
    phase: pod.status?.phase ?? "Unknown",
    secrets,
  };
}

function looksBinary(buf: Buffer): boolean {
  if (buf.length === 0) return false;
  let weird = 0;
  const sample = Math.min(buf.length, 512);
  for (let i = 0; i < sample; i++) {
    const b = buf[i];
    if (b === 0) return true;
    if (b < 7 || (b > 13 && b < 32)) weird++;
  }
  return weird / sample > 0.1;
}

function decodeSecretValue(rawBase64: string): DecodedSecretEntry {
  const buf = Buffer.from(rawBase64, "base64");
  if (looksBinary(buf)) {
    return { value: rawBase64, encoding: "base64", binary: true };
  }
  return { value: buf.toString("utf8"), encoding: "utf8", binary: false };
}

/** Fetch a Secret and decode its data (utf8 when text, else keep base64). */
export async function getDecodedSecret(
  namespace: string,
  name: string,
  context?: string,
): Promise<DecodedSecret> {
  const api = getCoreApi(context);
  const secret = await api.readNamespacedSecret({ name, namespace });
  const data: Record<string, DecodedSecretEntry> = {};

  for (const [key, value] of Object.entries(secret.data ?? {})) {
    try {
      data[key] = decodeSecretValue(value);
    } catch {
      data[key] = { value, encoding: "base64", binary: true };
    }
  }

  for (const [key, value] of Object.entries(secret.stringData ?? {})) {
    data[key] = { value, encoding: "utf8", binary: false };
  }

  return {
    name: secret.metadata?.name ?? name,
    namespace: secret.metadata?.namespace ?? namespace,
    type: secret.type ?? null,
    data,
  };
}
