"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  apiFetch,
  clearStoredToken,
  getStoredContext,
  getStoredToken,
  setStoredContext,
  setStoredToken,
} from "@/lib/client-api";
import type {
  ClusterInfo,
  DecodedSecret,
  PodSecretRef,
  PodSecretsDetail,
  PodSummary,
} from "@/lib/types";

const btnClass =
  "rounded border border-zinc-300 bg-white px-2 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-900";

export default function PodSecretsViewer() {
  const [cluster, setCluster] = useState<ClusterInfo | null>(null);
  const [selectedContext, setSelectedContext] = useState("");
  const [pods, setPods] = useState<PodSummary[]>([]);
  const [namespace, setNamespace] = useState("");
  const [podSearch, setPodSearch] = useState("");
  const [podSearchDebounced, setPodSearchDebounced] = useState("");
  const [onlyWithSecrets, setOnlyWithSecrets] = useState(true);
  const [selected, setSelected] = useState<PodSummary | null>(null);
  const [detail, setDetail] = useState<PodSecretsDetail | null>(null);
  const [loadingPods, setLoadingPods] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  const [unlocked, setUnlocked] = useState(false);

  const podsAbort = useRef<AbortController | null>(null);
  const detailAbort = useRef<AbortController | null>(null);
  const listParentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = window.setTimeout(
      () => setPodSearchDebounced(podSearch.trim().toLowerCase()),
      150,
    );
    return () => window.clearTimeout(t);
  }, [podSearch]);

  const loadCluster = useCallback(async (context?: string, signal?: AbortSignal) => {
    const query = new URLSearchParams();
    if (context) query.set("context", context);
    const qs = query.toString();
    const res = await apiFetch(`/api/cluster${qs ? `?${qs}` : ""}`, { signal });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Failed to load clusters");
    setCluster(data);
    setAuthRequired(Boolean(data.authRequired));
    return data as ClusterInfo;
  }, []);

  const loadPods = useCallback(async (context: string) => {
    if (!context) {
      setPods([]);
      setLoadingPods(false);
      return;
    }

    podsAbort.current?.abort();
    const ac = new AbortController();
    podsAbort.current = ac;

    setLoadingPods(true);
    setError(null);
    try {
      const q = new URLSearchParams({ context });
      const res = await apiFetch(`/api/pods?${q}`, { signal: ac.signal });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to list pods");
      if (ac.signal.aborted) return;
      setPods(data.pods ?? []);
      setSelected(null);
      setDetail(null);
      setNamespace("");
      setPodSearch("");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Failed to list pods");
      setPods([]);
    } finally {
      if (!ac.signal.aborted) setLoadingPods(false);
    }
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      const probe = await fetch("/api/cluster?probe=1");
      const probeData = await probe.json();
      const needsAuth = Boolean(probeData.authRequired);
      setAuthRequired(needsAuth);

      if (needsAuth && !getStoredToken()) {
        setUnlocked(false);
        setLoadingPods(false);
        return;
      }

      setUnlocked(true);
      const info = await loadCluster();
      const stored = getStoredContext();
      const initial =
        (stored && info.contexts.some((c) => c.name === stored) && stored) ||
        info.contexts.find((c) => c.current)?.name ||
        info.context ||
        info.contexts[0]?.name ||
        "";
      setSelectedContext(initial);
      if (initial) {
        setStoredContext(initial);
        await loadPods(initial);
      } else {
        setLoadingPods(false);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to load";
      if (/unauthorized/i.test(message)) {
        clearStoredToken();
        setUnlocked(false);
        setAuthRequired(true);
      }
      setError(message);
      setLoadingPods(false);
    }
  }, [loadCluster, loadPods]);

  useEffect(() => {
    bootstrap();
    return () => {
      podsAbort.current?.abort();
      detailAbort.current?.abort();
    };
  }, [bootstrap]);

  const namespaces = useMemo(() => {
    const set = new Set(pods.map((p) => p.namespace));
    return Array.from(set).sort();
  }, [pods]);

  const visiblePods = useMemo(() => {
    return pods.filter((p) => {
      if (namespace && p.namespace !== namespace) return false;
      if (onlyWithSecrets && p.secretCount === 0) return false;
      if (podSearchDebounced) {
        const haystack = `${p.name} ${p.namespace}`.toLowerCase();
        if (!haystack.includes(podSearchDebounced)) return false;
      }
      return true;
    });
  }, [pods, namespace, onlyWithSecrets, podSearchDebounced]);

  const rowVirtualizer = useVirtualizer({
    count: visiblePods.length,
    getScrollElement: () => listParentRef.current,
    estimateSize: () => 64,
    overscan: 12,
  });

  async function unlock() {
    setStoredToken(tokenInput.trim());
    setError(null);
    setUnlocked(true);
    await bootstrap();
  }

  async function onContextChange(value: string) {
    setSelectedContext(value);
    setStoredContext(value);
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
    // Instant: show refs from list payload
    setDetail({
      name: pod.name,
      namespace: pod.namespace,
      phase: pod.phase,
      secrets: pod.secrets ?? [],
    });

    detailAbort.current?.abort();
    const ac = new AbortController();
    detailAbort.current = ac;

    setLoadingDetail(true);
    setError(null);
    try {
      const q = new URLSearchParams({ context: selectedContext });
      const res = await apiFetch(
        `/api/pods/${encodeURIComponent(pod.namespace)}/${encodeURIComponent(pod.name)}/secrets?${q}`,
        { signal: ac.signal },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to enrich pod secrets");
      if (ac.signal.aborted) return;
      setDetail(data);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      // Keep list-derived secrets; surface enrichment failure softly
      setError(err instanceof Error ? err.message : "Failed to enrich SA secrets");
    } finally {
      if (!ac.signal.aborted) setLoadingDetail(false);
    }
  }

  if (authRequired && !unlocked) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-4">
        <h1 className="text-2xl font-semibold">Sealed-Secrets Viewer</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          This instance requires an app token. Enter <code className="font-mono text-xs">APP_TOKEN</code>.
        </p>
        {error && (
          <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </p>
        )}
        <input
          type="password"
          value={tokenInput}
          onChange={(e) => setTokenInput(e.target.value)}
          placeholder="App token"
          className="rounded-md border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950"
          onKeyDown={(e) => {
            if (e.key === "Enter") unlock();
          }}
        />
        <button
          type="button"
          onClick={unlock}
          className="rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          Unlock
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="space-y-2 border-b border-zinc-200 pb-6 dark:border-zinc-800">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2">
            <p className="text-sm font-medium tracking-wide text-zinc-500 uppercase">
              Sealed-Secrets Viewer
            </p>
            <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              Cluster → Pod → Secrets
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Kube contexts from your kubeconfig. Reveal decodes Secret data;
              binary values stay base64.
            </p>
          </div>
          {authRequired && (
            <button
              type="button"
              className={btnClass}
              onClick={() => {
                clearStoredToken();
                setUnlocked(false);
                setTokenInput("");
              }}
            >
              Lock
            </button>
          )}
        </div>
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
        <section className="overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
          <div className="border-b border-zinc-200 bg-zinc-50 px-4 py-3 text-sm font-medium dark:border-zinc-800 dark:bg-zinc-900/60">
            Pods {loadingPods ? "(loading…)" : `(${visiblePods.length})`}
          </div>
          <div ref={listParentRef} className="h-[28rem] overflow-y-auto">
            {!loadingPods && visiblePods.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-zinc-500">
                No pods match the current filters. Connect the SDM resource for
                this context if the API is unreachable.
              </p>
            ) : (
              <div
                className="relative w-full"
                style={{ height: `${rowVirtualizer.getTotalSize()}px` }}
              >
                {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                  const pod = visiblePods[virtualRow.index];
                  const active =
                    selected?.name === pod.name &&
                    selected?.namespace === pod.namespace;
                  return (
                    <div
                      key={`${pod.namespace}/${pod.name}`}
                      className="absolute top-0 left-0 w-full border-b border-zinc-100 dark:border-zinc-900"
                      style={{
                        height: `${virtualRow.size}px`,
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => selectPod(pod)}
                        className={`flex h-full w-full flex-col justify-center gap-1 px-4 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/50 ${
                          active ? "bg-zinc-100 dark:bg-zinc-900" : ""
                        }`}
                      >
                        <span className="truncate font-mono text-sm font-medium text-zinc-900 dark:text-zinc-100">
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
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="min-h-80 overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
          <div className="border-b border-zinc-200 bg-zinc-50 px-4 py-3 text-sm font-medium dark:border-zinc-800 dark:bg-zinc-900/60">
            {selected
              ? `Secrets in ${selected.namespace}/${selected.name}${loadingDetail ? " (enriching SA…)" : ""}`
              : "Select a pod"}
          </div>
          <div className="max-h-[28rem] overflow-y-auto p-4">
            {!selected && (
              <p className="text-sm text-zinc-500">
                Choose a pod to see referenced Secret names. Click Reveal to
                decode values.
              </p>
            )}
            {selected && detail && (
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
  const copyTimer = useRef<number | null>(null);
  const revealAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      revealAbort.current?.abort();
    };
  }, []);

  async function copyText(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(null), 1500);
    } catch {
      setError("Clipboard copy failed");
    }
  }

  async function reveal(secretName: string) {
    if (open === secretName) {
      setOpen(null);
      setDecoded(null);
      setError(null);
      revealAbort.current?.abort();
      return;
    }

    revealAbort.current?.abort();
    const ac = new AbortController();
    revealAbort.current = ac;

    setOpen(secretName);
    setLoading(true);
    setError(null);
    setDecoded(null);
    try {
      const q = new URLSearchParams({ context });
      const res = await apiFetch(
        `/api/secrets/${encodeURIComponent(namespace)}/${encodeURIComponent(secretName)}?${q}`,
        { signal: ac.signal },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to decode secret");
      if (ac.signal.aborted) return;
      setDecoded(data);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Failed to decode secret");
    } finally {
      if (!ac.signal.aborted) setLoading(false);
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
                  className={btnClass}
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
                        .map(([k, v]) => `${k}=${v.value}`)
                        .join("\n"),
                    )
                  }
                  className={btnClass}
                >
                  {copied === "all-env" ? "Copied" : "Copy all (KEY=value)"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      "all-json",
                      JSON.stringify(
                        Object.fromEntries(
                          Object.entries(decoded.data).map(([k, v]) => [
                            k,
                            v.value,
                          ]),
                        ),
                        null,
                        2,
                      ),
                    )
                  }
                  className={btnClass}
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
              {Object.entries(decoded.data).map(([key, entry]) => (
                <div key={key}>
                  <dt className="flex items-center justify-between gap-2 font-mono text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>
                      {key}
                      {entry.binary ? (
                        <span className="ml-2 font-sans font-normal text-amber-700 dark:text-amber-300">
                          (binary · base64)
                        </span>
                      ) : null}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(key, entry.value)}
                      className={`${btnClass} shrink-0 font-sans`}
                    >
                      {copied === key ? "Copied" : "Copy"}
                    </button>
                  </dt>
                  <dd>
                    <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded bg-white p-2 font-mono text-xs text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
                      {entry.value}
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
