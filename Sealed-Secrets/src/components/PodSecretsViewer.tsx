"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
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
  PodSecretsDetail,
  PodSummary,
} from "@/lib/types";
import {
  ClusterIcon,
  DashPanel,
  LockEmptyIcon,
  RefreshIcon,
  SecretKeyIcon,
  useCopyOnDoubleClick,
} from "./GraphBoard";

function shortLabel(name: string, max = 36) {
  if (name.length <= max) return name;
  return `${name.slice(0, 14)}…${name.slice(-12)}`;
}

export default function PodSecretsViewer() {
  const [cluster, setCluster] = useState<ClusterInfo | null>(null);
  const [selectedContext, setSelectedContext] = useState("");
  const [pods, setPods] = useState<PodSummary[]>([]);
  const [clusterSearch, setClusterSearch] = useState("");
  const [clusterSearchDebounced, setClusterSearchDebounced] = useState("");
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
  const [openSecret, setOpenSecret] = useState<string | null>(null);

  const podsAbort = useRef<AbortController | null>(null);
  const detailAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    const t = window.setTimeout(
      () => setClusterSearchDebounced(clusterSearch.trim().toLowerCase()),
      150,
    );
    return () => window.clearTimeout(t);
  }, [clusterSearch]);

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
      setPodSearch("");
      setOpenSecret(null);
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

  const visibleContexts = useMemo(() => {
    const contexts = cluster?.contexts ?? [];
    if (!clusterSearchDebounced) return contexts;
    return contexts.filter((ctx) => {
      const haystack =
        `${ctx.name} ${ctx.cluster ?? ""} ${ctx.namespace ?? ""}`.toLowerCase();
      return haystack.includes(clusterSearchDebounced);
    });
  }, [cluster?.contexts, clusterSearchDebounced]);

  const visiblePods = useMemo(() => {
    return pods.filter((p) => {
      if (onlyWithSecrets && p.secretCount === 0) return false;
      if (podSearchDebounced) {
        const haystack =
          `${p.displayName} ${p.name} ${p.namespace}`.toLowerCase();
        if (!haystack.includes(podSearchDebounced)) return false;
      }
      return true;
    });
  }, [pods, onlyWithSecrets, podSearchDebounced]);

  const secrets = useMemo(
    () => detail?.secrets ?? selected?.secrets ?? [],
    [detail, selected],
  );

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
    setOpenSecret(null);
    try {
      await loadCluster(value);
      await loadPods(value);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to switch cluster");
    }
  }

  async function selectPod(pod: PodSummary) {
    setSelected(pod);
    setOpenSecret(null);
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
      setError(err instanceof Error ? err.message : "Failed to enrich SA secrets");
    } finally {
      if (!ac.signal.aborted) setLoadingDetail(false);
    }
  }

  if (authRequired && !unlocked) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 px-4 text-center animate-fade-up">
        <h1 className="display-font text-4xl font-medium tracking-[0.18em] uppercase">
          Sealed-Secrets
        </h1>
        <p className="display-font text-sm font-semibold tracking-[0.22em] text-orange uppercase">
          Unlock to investigate
        </p>
        <p className="text-sm leading-relaxed text-ink-muted">
          Enter <code className="font-mono text-xs text-orange">APP_TOKEN</code>{" "}
          to continue.
        </p>
        {error && (
          <p className="rounded-xl border border-orange/30 bg-orange/10 px-3 py-2 text-sm text-orange">
            {error}
          </p>
        )}
        <input
          type="password"
          value={tokenInput}
          onChange={(e) => setTokenInput(e.target.value)}
          placeholder="App token"
          className="field text-left"
          onKeyDown={(e) => {
            if (e.key === "Enter") unlock();
          }}
        />
        <button type="button" onClick={unlock} className="btn btn-primary px-5 py-2.5 text-sm">
          Unlock
        </button>
      </div>
    );
  }

  const shortContext =
    selectedContext.length > 28
      ? `${selectedContext.slice(0, 14)}…${selectedContext.slice(-10)}`
      : selectedContext;

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 px-4 py-6 sm:px-6 lg:py-8">
      {/* Header */}
      <header className="animate-fade-up">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <h1 className="display-font text-3xl font-medium tracking-[0.18em] uppercase sm:text-4xl">
              Sealed-Secrets
            </h1>
            <p className="display-font text-xs font-semibold tracking-[0.28em] text-orange uppercase sm:text-sm">
              Cluster · pod · secrets
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {authRequired && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  clearStoredToken();
                  setUnlocked(false);
                  setTokenInput("");
                }}
              >
                Lock
              </button>
            )}
            <button
              type="button"
              onClick={() => loadPods(selectedContext)}
              className="btn btn-primary px-4 py-2"
            >
              <RefreshIcon />
              Refresh
            </button>
          </div>
        </div>

        <p className="mt-4 max-w-xl text-sm text-ink-muted">
          Select nodes to pivot the map. Reveal decodes secret values for copy.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-orange/30 bg-orange/10 px-4 py-3 text-sm text-orange"
        >
          {error}
        </div>
      )}

      {/* Cluster strip */}
      <DashPanel
        title="Cluster"
        subtitle={
          cluster
            ? `${visibleContexts.length} of ${cluster.contexts.length}`
            : "kube contexts"
        }
        headerExtra={
          <input
            type="search"
            value={clusterSearch}
            onChange={(e) => setClusterSearch(e.target.value)}
            placeholder="Filter clusters…"
            className="field"
            aria-label="Filter clusters"
          />
        }
      >
        <div className="cluster-strip">
          {visibleContexts.map((ctx) => {
            const active = ctx.name === selectedContext;
            return (
              <ClusterCard
                key={ctx.name}
                name={ctx.name}
                active={active}
                onClick={() => onContextChange(ctx.name)}
              />
            );
          })}
          {(cluster?.contexts ?? []).length === 0 && (
            <p className="px-1 text-sm text-ink-muted">No kube contexts</p>
          )}
          {(cluster?.contexts ?? []).length > 0 && visibleContexts.length === 0 && (
            <p className="px-1 text-sm text-ink-muted">No clusters match filter.</p>
          )}
        </div>
      </DashPanel>

      {/* Pods | Secrets (expandable decode) */}
      <div className="dash-split animate-fade-up">
        <DashPanel
          title="Pods"
          subtitle={loadingPods ? "loading…" : `${visiblePods.length} shown`}
          headerExtra={
            <>
              <input
                type="search"
                value={podSearch}
                onChange={(e) => setPodSearch(e.target.value)}
                placeholder="Filter pods…"
                className="field"
                aria-label="Filter pods"
              />
              <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-muted whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={onlyWithSecrets}
                  onChange={(e) => setOnlyWithSecrets(e.target.checked)}
                  className="size-4 accent-[var(--orange)]"
                />
                Secrets only
              </label>
            </>
          }
        >
          <div className="pods-grid">
            {visiblePods.map((pod) => {
              const active =
                selected?.displayName === pod.displayName &&
                selected?.namespace === pod.namespace;
              return (
                <PodCard
                  key={`${pod.namespace}/${pod.displayName}`}
                  pod={pod}
                  active={active}
                  onClick={() => selectPod(pod)}
                />
              );
            })}
          </div>
          {!loadingPods && visiblePods.length === 0 && (
            <p className="px-1 pt-2 text-sm text-ink-muted">
              No pods. Connect SDM for {shortContext || "context"}.
            </p>
          )}
        </DashPanel>

        <DashPanel
          title="Secrets"
          subtitle={
            selected
              ? loadingDetail
                ? "enriching SA…"
                : `${secrets.length} refs`
              : "select a pod"
          }
        >
          {!selected ? (
            <div className="secrets-empty">
              <LockEmptyIcon />
              <p>Pick a pod node to map secrets.</p>
            </div>
          ) : (
            <div className="secrets-list">
              {secrets.map((secret) => {
                const expanded = openSecret === secret.name;
                return (
                  <SecretCard
                    key={secret.name}
                    name={secret.name}
                    sources={secret.sources.join(" · ")}
                    active={expanded}
                    onClick={() =>
                      setOpenSecret((cur) =>
                        cur === secret.name ? null : secret.name,
                      )
                    }
                  >
                    {expanded ? (
                      <DecodedSecretBody
                        namespace={selected.namespace}
                        secretName={secret.name}
                        context={selectedContext}
                      />
                    ) : null}
                  </SecretCard>
                );
              })}
              {secrets.length === 0 && (
                <p className="px-1 text-sm text-ink-muted">
                  No secret refs on this pod.
                </p>
              )}
            </div>
          )}
        </DashPanel>
      </div>
    </div>
  );
}

function ClusterCard({
  name,
  active,
  onClick,
}: {
  name: string;
  active: boolean;
  onClick: () => void;
}) {
  const { copied, onDoubleClick } = useCopyOnDoubleClick(name);
  return (
    <button
      type="button"
      className={`cluster-card${active ? " is-active" : ""}`}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      title={`${name} · double-click to copy`}
    >
      <span className="cluster-card-icon">
        <ClusterIcon active={active} />
      </span>
      <span className="cluster-card-name">{copied ? "Copied" : shortLabel(name)}</span>
      {active ? (
        <span className="cluster-active-pill">Active context</span>
      ) : (
        <span className="cluster-card-sub">sdm / kube</span>
      )}
    </button>
  );
}

function PodCard({
  pod,
  active,
  onClick,
}: {
  pod: PodSummary;
  active: boolean;
  onClick: () => void;
}) {
  const { copied, onDoubleClick } = useCopyOnDoubleClick(pod.displayName);
  const running = pod.phase === "Running";
  const metaParts = [`${pod.secretCount}s`];
  if (pod.replicaCount > 1) metaParts.push(`+${pod.replicaCount - 1}`);

  return (
    <button
      type="button"
      className={`pod-card${active ? " is-active" : ""}`}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      title={`${pod.displayName} · double-click to copy`}
    >
      <div className="pod-card-top">
        <span
          className={`pod-status-dot${running ? " is-running" : ""}`}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <div className="pod-card-name">
            {copied ? "Copied" : pod.displayName}
          </div>
          <div className="pod-card-ns">{pod.namespace}</div>
        </div>
      </div>
      <div className="pod-card-meta">
        <span className={`phase-pill${running ? " is-running" : ""}`}>
          {pod.phase}
        </span>
        <span className="pod-meta-text">{metaParts.join(" · ")}</span>
      </div>
    </button>
  );
}

function SecretCard({
  name,
  sources,
  active,
  onClick,
  children,
}: {
  name: string;
  sources: string;
  active: boolean;
  onClick: () => void;
  children?: ReactNode;
}) {
  const { copied, onDoubleClick } = useCopyOnDoubleClick(name);
  return (
    <div className={`secret-card${active ? " is-active" : ""}`}>
      <button
        type="button"
        className="secret-card-header"
        onClick={onClick}
        onDoubleClick={onDoubleClick}
        title={`${name} · double-click to copy`}
        aria-expanded={active}
      >
        <span className="secret-card-icon">
          <SecretKeyIcon />
        </span>
        <span className="min-w-0 flex-1">
          <div className="secret-card-name">{copied ? "Copied" : name}</div>
          <div className="secret-card-sub">{sources}</div>
        </span>
      </button>
      {children ? <div className="secret-card-expand">{children}</div> : null}
    </div>
  );
}

function DecodedSecretBody({
  namespace,
  secretName,
  context,
}: {
  namespace: string;
  secretName: string;
  context: string;
}) {
  const [decoded, setDecoded] = useState<DecodedSecret | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const copyTimer = useRef<number | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setLoading(true);
    setError(null);
    setDecoded(null);

    (async () => {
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
    })();

    return () => {
      ac.abort();
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    };
  }, [namespace, secretName, context]);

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

  return (
    <div className="decode-body">
      <p className="display-font mb-2 text-[10px] font-semibold tracking-[0.2em] text-orange uppercase">
        Decoded secret
      </p>
      <p className="decode-path">
        {namespace}/{secretName}
      </p>

      {decoded && Object.keys(decoded.data).length > 0 && (
        <div className="decode-toolbar">
          <button
            type="button"
            className="btn"
            onClick={() =>
              copyText(
                "all-env",
                Object.entries(decoded.data)
                  .map(([k, v]) => `${k}=${v.value}`)
                  .join("\n"),
              )
            }
          >
            {copied === "all-env" ? "Copied" : "Copy all"}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() =>
              copyText(
                "all-json",
                JSON.stringify(
                  Object.fromEntries(
                    Object.entries(decoded.data).map(([k, v]) => [k, v.value]),
                  ),
                  null,
                  2,
                ),
              )
            }
          >
            {copied === "all-json" ? "Copied" : "JSON"}
          </button>
        </div>
      )}

      {loading && <p className="text-sm text-ink-muted">Fetching &amp; decoding…</p>}
      {error && <p className="text-sm text-orange">{error}</p>}
      {decoded && (
        <dl className="space-y-3">
          {Object.entries(decoded.data).map(([key, entry]) => (
            <div key={key}>
              <dt className="flex items-center justify-between gap-2 font-mono text-xs">
                <span>
                  {key}
                  {entry.binary ? (
                    <span className="ml-2 text-orange">(binary · base64)</span>
                  ) : null}
                </span>
                <button
                  type="button"
                  className="btn"
                  onClick={() => copyText(key, entry.value)}
                >
                  {copied === key ? "Copied" : "Copy"}
                </button>
              </dt>
              <dd>
                <pre className="mt-1.5 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2.5 font-mono text-xs">
                  {entry.value}
                </pre>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
