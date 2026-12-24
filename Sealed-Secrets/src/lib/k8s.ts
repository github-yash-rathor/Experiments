import * as k8s from "@kubernetes/client-node";
import type { V1Container, V1Pod, V1Volume } from "@kubernetes/client-node";
import type {
  ClusterInfo,
  DecodedSecret,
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
      // Required by @kubernetes/client-node for plain HTTP endpoints
      skipTLSVerify: isHttp ? true : cluster.skipTLSVerify,
    };
  });
}

function getKubeConfig(contextOverride?: string): k8s.KubeConfig {
  const kc = new k8s.KubeConfig();
  kc.loadFromDefault();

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

  normalizeClustersForRuntime(kc);
  return kc;
}

function getCoreApi(context?: string): k8s.CoreV1Api {
  return getKubeConfig(context).makeApiClient(k8s.CoreV1Api);
}

/** Same idea as `kubectl config get-contexts | grep kube` — keep SDM kube contexts. */
export function listContexts(options?: {
  kubeOnly?: boolean;
}): KubeContextInfo[] {
  const kc = getKubeConfig();
  const current = kc.getCurrentContext();
  const kubeOnly = options?.kubeOnly ?? true;

  return kc
    .getContexts()
    .filter((ctx) => (kubeOnly ? ctx.name.toLowerCase().includes("kube") : true))
    .map((ctx) => ({
      name: ctx.name,
      cluster: ctx.cluster ?? null,
      namespace: ctx.namespace ?? null,
      current: ctx.name === current,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getClusterInfo(context?: string): ClusterInfo {
  const contexts = listContexts({ kubeOnly: true });
  const all = listContexts({ kubeOnly: false });
  const selected =
    context?.trim() ||
    process.env.KUBE_CONTEXT?.trim() ||
    all.find((c) => c.current)?.name ||
    contexts[0]?.name ||
    all[0]?.name ||
    "";

  const kc = getKubeConfig(selected || undefined);
  return {
    context: kc.getCurrentContext(),
    cluster: kc.getCurrentCluster()?.name ?? null,
    contexts: contexts.length > 0 ? contexts : all,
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

export function extractSecretRefs(pod: V1Pod): PodSecretRef[] {
  const acc: SecretAccumulator = new Map();
  const spec = pod.spec;

  scanVolumes(spec?.volumes, acc);
  scanContainers(spec?.containers, acc);
  scanContainers(spec?.initContainers, acc);
  scanContainers(spec?.ephemeralContainers, acc);

  return Array.from(acc.entries())
    .map(([name, { keys, sources }]) => ({
      name,
      keys: Array.from(keys).sort(),
      sources: Array.from(sources).sort() as SecretSource[],
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function toSummary(pod: V1Pod): PodSummary {
  const secrets = extractSecretRefs(pod);
  return {
    name: pod.metadata?.name ?? "",
    namespace: pod.metadata?.namespace ?? "",
    phase: pod.status?.phase ?? "Unknown",
    secretCount: secrets.length,
  };
}

function toDetail(pod: V1Pod): PodSecretsDetail {
  return {
    name: pod.metadata?.name ?? "",
    namespace: pod.metadata?.namespace ?? "",
    phase: pod.status?.phase ?? "Unknown",
    secrets: extractSecretRefs(pod),
  };
}

export async function listPods(
  namespace?: string,
  context?: string,
): Promise<PodSummary[]> {
  const api = getCoreApi(context);
  const ns = namespace?.trim();

  const list = ns
    ? await api.listNamespacedPod({ namespace: ns })
    : await api.listPodForAllNamespaces({});

  return (list.items ?? [])
    .map(toSummary)
    .filter((p) => p.name)
    .sort((a, b) => {
      const nsCmp = a.namespace.localeCompare(b.namespace);
      return nsCmp !== 0 ? nsCmp : a.name.localeCompare(b.name);
    });
}

export async function getPodSecrets(
  namespace: string,
  name: string,
  context?: string,
): Promise<PodSecretsDetail> {
  const api = getCoreApi(context);
  const pod = await api.readNamespacedPod({ name, namespace });
  return toDetail(pod);
}

/** Fetch a Secret and base64-decode its data (same as `kubectl get secret -o yaml` + decode). */
export async function getDecodedSecret(
  namespace: string,
  name: string,
  context?: string,
): Promise<DecodedSecret> {
  const api = getCoreApi(context);
  const secret = await api.readNamespacedSecret({ name, namespace });
  const data: Record<string, string> = {};

  for (const [key, value] of Object.entries(secret.data ?? {})) {
    try {
      data[key] = Buffer.from(value, "base64").toString("utf8");
    } catch {
      data[key] = value;
    }
  }

  // stringData is already plaintext if present
  for (const [key, value] of Object.entries(secret.stringData ?? {})) {
    data[key] = value;
  }

  return {
    name: secret.metadata?.name ?? name,
    namespace: secret.metadata?.namespace ?? namespace,
    type: secret.type ?? null,
    data,
  };
}
