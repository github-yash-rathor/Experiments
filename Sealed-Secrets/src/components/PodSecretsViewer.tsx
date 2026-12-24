"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  ClusterInfo,
  DecodedSecret,
  PodSecretRef,
  PodSecretsDetail,
  PodSummary,
} from "@/lib/types";

export default function PodSecretsViewer() {
  const [cluster, setCluster] = useState<ClusterInfo | null>(null);
  const [selectedContext, setSelectedContext] = useState("");
  const [pods, setPods] = useState<PodSummary[]>([]);
  const [namespace, setNamespace] = useState("");
  const [podSearch, setPodSearch] = useState("");
  const [onlyWithSecrets, setOnlyWithSecrets] = useState(true);
  const [selected, setSelected] = useState<PodSummary | null>(null);
  const [detail, setDetail] = useState<PodSecretsDetail | null>(null);
  const [loadingPods, setLoadingPods] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCluster = useCallback(async (context?: string) => {
    const query = context ? `?context=${encodeURIComponent(context)}` : "";
    const res = await fetch(`/api/cluster${query}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Failed to load clusters");
    setCluster(data);
    return data as ClusterInfo;
  }, []);

  const loadPods = useCallback(async (context: string) => {
    if (!context) {
      setPods([]);
      setLoadingPods(false);
      return;
    }
    setLoadingPods(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/pods?context=${encodeURIComponent(context)}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to list pods");
      setPods(data.pods ?? []);
      setSelected(null);
      setDetail(null);
      setNamespace("");
      setPodSearch("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to list pods");
      setPods([]);
    } finally {
      setLoadingPods(false);
    }
  }, []);

  useEffect(() => {
    loadCluster()
      .then((info) => {
        const initial =
          info.contexts.find((c) => c.current)?.name ||
          info.context ||
          info.contexts[0]?.name ||
          "";
        setSelectedContext(initial);
        if (initial) return loadPods(initial);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load clusters");
        setLoadingPods(false);
      });
  }, [loadCluster, loadPods]);

  const namespaces = useMemo(() => {
    const set = new Set(pods.map((p) => p.namespace));
    return Array.from(set).sort();
  }, [pods]);

  const visiblePods = useMemo(() => {
    const q = podSearch.trim().toLowerCase();
    return pods.filter((p) => {
      if (namespace && p.namespace !== namespace) return false;
      if (onlyWithSecrets && p.secretCount === 0) return false;
      if (q) {
        const haystack = `${p.name} ${p.namespace}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [pods, namespace, onlyWithSecrets, podSearch]);

  async function onContextChange(value: string) {
    setSelectedContext(value);
    setSelected(null);
    setDetail(null);
    try {
      await loadCluster(value);
      await loadPods(value);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to switch cluster");
    }
  }

  async function selectPod(pod: PodSummary) {
    setSelected(pod);
    setLoadingDetail(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/pods/${encodeURIComponent(pod.namespace)}/${encodeURIComponent(pod.name)}/secrets?context=${encodeURIComponent(selectedContext)}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to load pod secrets");
      setDetail(data);
    } catch (err) {
      setDetail(null);
      setError(err instanceof Error ? err.message : "Failed to load pod secrets");
    } finally {
      setLoadingDetail(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="space-y-2 border-b border-zinc-200 pb-6 dark:border-zinc-800">
        <p className="text-sm font-medium tracking-wide text-zinc-500 uppercase">
          Sealed-Secrets Viewer
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Cluster → Pod → Secrets
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Loads every kube context from your kubeconfig (same idea as{" "}
          <code className="font-mono text-xs">kubectl config get-contexts | grep kube</code>
          ). Click <span className="font-medium">Reveal</span> on a secret to
          base64-decode its values.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
        >
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-zinc-700 dark:text-zinc-300">
            Cluster / context
          </span>
          <select
            value={selectedContext}
            onChange={(e) => onContextChange(e.target.value)}
            className="min-w-72 max-w-full rounded-md border border-zinc-300 bg-white px-3 py-2 font-mono text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            {(cluster?.contexts ?? []).length === 0 && (
              <option value="">No kube contexts found</option>
            )}
            {(cluster?.contexts ?? []).map((ctx) => (
              <option key={ctx.name} value={ctx.name}>
                {ctx.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-zinc-700 dark:text-zinc-300">
            Namespace
          </span>
          <select
            value={namespace}
            onChange={(e) => {
              setNamespace(e.target.value);
              setSelected(null);
              setDetail(null);
            }}
            className="min-w-48 rounded-md border border-zinc-300 bg-white px-3 py-2 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            <option value="">All namespaces</option>
            {namespaces.map((ns) => (
              <option key={ns} value={ns}>
                {ns}
              </option>
            ))}
          </select>
        </label>

        <label className="flex min-w-56 flex-1 flex-col gap-1 text-sm">
          <span className="font-medium text-zinc-700 dark:text-zinc-300">
            Search pod
          </span>
          <input
            type="search"
            value={podSearch}
            onChange={(e) => setPodSearch(e.target.value)}
            placeholder="Filter by pod or namespace…"
            className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-zinc-900 placeholder:text-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
          />
        </label>

        <label className="flex items-center gap-2 pb-2 text-sm text-zinc-700 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={onlyWithSecrets}
            onChange={(e) => setOnlyWithSecrets(e.target.checked)}
            className="size-4 rounded border-zinc-300"
          />
          Only pods with secrets
        </label>

        <button
          type="button"
          onClick={() => loadPods(selectedContext)}
          className="rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          Refresh
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="min-h-80 overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
          <div className="border-b border-zinc-200 bg-zinc-50 px-4 py-3 text-sm font-medium dark:border-zinc-800 dark:bg-zinc-900/60">
            Pods {loadingPods ? "(loading…)" : `(${visiblePods.length})`}
          </div>
          <ul className="max-h-[28rem] overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-900">
            {!loadingPods && visiblePods.length === 0 && (
              <li className="px-4 py-8 text-center text-sm text-zinc-500">
                No pods match the current filters. Connect the SDM resource for
                this context if the API is unreachable.
              </li>
            )}
            {visiblePods.map((pod) => {
              const active =
                selected?.name === pod.name &&
                selected?.namespace === pod.namespace;
              return (
                <li key={`${pod.namespace}/${pod.name}`}>
                  <button
                    type="button"
                    onClick={() => selectPod(pod)}
                    className={`flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/50 ${
                      active ? "bg-zinc-100 dark:bg-zinc-900" : ""
                    }`}
                  >
                    <span className="font-mono text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {pod.name}
                    </span>
                    <span className="flex flex-wrap gap-2 text-xs text-zinc-500">
                      <span>{pod.namespace}</span>
                      <span>·</span>
                      <span>{pod.phase}</span>
                      <span>·</span>
                      <span>
                        {pod.secretCount} secret
                        {pod.secretCount === 1 ? "" : "s"}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="min-h-80 overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
          <div className="border-b border-zinc-200 bg-zinc-50 px-4 py-3 text-sm font-medium dark:border-zinc-800 dark:bg-zinc-900/60">
            {selected
              ? `Secrets in ${selected.namespace}/${selected.name}`
              : "Select a pod"}
          </div>
          <div className="max-h-[28rem] overflow-y-auto p-4">
            {!selected && (
              <p className="text-sm text-zinc-500">
                Choose a pod to see referenced Secret names and how they are
                used.
              </p>
            )}
            {selected && loadingDetail && (
              <p className="text-sm text-zinc-500">Loading secrets…</p>
            )}
            {selected && !loadingDetail && detail && (
              <SecretsTable
                secrets={detail.secrets}
                namespace={selected.namespace}
                context={selectedContext}
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function SecretsTable({
  secrets,
  namespace,
  context,
}: {
  secrets: PodSecretRef[];
  namespace: string;
  context: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [decoded, setDecoded] = useState<DecodedSecret | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  async function copyText(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      window.setTimeout(() => setCopied(null), 1500);
    } catch {
      setError("Clipboard copy failed");
    }
  }

  async function reveal(secretName: string) {
    if (open === secretName) {
      setOpen(null);
      setDecoded(null);
      setError(null);
      return;
    }

    setOpen(secretName);
    setLoading(true);
    setError(null);
    setDecoded(null);
    try {
      const res = await fetch(
        `/api/secrets/${encodeURIComponent(namespace)}/${encodeURIComponent(secretName)}?context=${encodeURIComponent(context)}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to decode secret");
      setDecoded(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to decode secret");
    } finally {
      setLoading(false);
    }
  }

  if (secrets.length === 0) {
    return (
      <p className="text-sm text-zinc-500">
        This pod does not reference any Secrets.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-zinc-200 text-xs tracking-wide text-zinc-500 uppercase dark:border-zinc-800">
            <th className="pb-2 pr-3 font-medium">Secret</th>
            <th className="pb-2 pr-3 font-medium">Sources</th>
            <th className="pb-2 pr-3 font-medium">Keys</th>
            <th className="pb-2 font-medium">Values</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-900">
          {secrets.map((secret) => (
            <tr key={secret.name}>
              <td className="py-2.5 pr-3 font-mono text-zinc-900 dark:text-zinc-100">
                {secret.name}
              </td>
              <td className="py-2.5 pr-3 text-zinc-600 dark:text-zinc-400">
                {secret.sources.join(", ")}
              </td>
              <td className="py-2.5 pr-3 font-mono text-zinc-600 dark:text-zinc-400">
                {secret.keys.length > 0 ? secret.keys.join(", ") : "—"}
              </td>
              <td className="py-2.5">
                <button
                  type="button"
                  onClick={() => reveal(secret.name)}
                  className="rounded border border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"
                >
                  {open === secret.name ? "Hide" : "Reveal"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {open && (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/30">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium tracking-wide text-amber-800 uppercase dark:text-amber-200">
              Decoded values — {namespace}/{open}
            </p>
            {decoded && Object.keys(decoded.data).length > 0 && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      "all-env",
                      Object.entries(decoded.data)
                        .map(([k, v]) => `${k}=${v}`)
                        .join("\n"),
                    )
                  }
                  className="rounded border border-amber-300 bg-white px-2 py-1 text-xs font-medium text-zinc-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-900"
                >
                  {copied === "all-env" ? "Copied" : "Copy all (KEY=value)"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    copyText("all-json", JSON.stringify(decoded.data, null, 2))
                  }
                  className="rounded border border-amber-300 bg-white px-2 py-1 text-xs font-medium text-zinc-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-900"
                >
                  {copied === "all-json" ? "Copied" : "Copy all (JSON)"}
                </button>
              </div>
            )}
          </div>
          {loading && (
            <p className="text-sm text-zinc-500">Fetching &amp; decoding…</p>
          )}
          {error && (
            <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
          )}
          {decoded && (
            <dl className="space-y-3">
              {Object.keys(decoded.data).length === 0 && (
                <p className="text-sm text-zinc-500">Secret has no data keys.</p>
              )}
              {Object.entries(decoded.data).map(([key, value]) => (
                <div key={key}>
                  <dt className="flex items-center justify-between gap-2 font-mono text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>{key}</span>
                    <button
                      type="button"
                      onClick={() => copyText(key, value)}
                      className="shrink-0 rounded border border-zinc-300 bg-white px-2 py-0.5 text-[11px] font-sans font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-900"
                    >
                      {copied === key ? "Copied" : "Copy"}
                    </button>
                  </dt>
                  <dd>
                    <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded bg-white p-2 font-mono text-xs text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
                      {value}
                    </pre>
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </div>
  );
}
