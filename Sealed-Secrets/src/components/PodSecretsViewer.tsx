"use client";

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
  PodSecretsDetail,
  PodSummary,
} from "@/lib/types";
import {
  GraphColumn,
  GraphLinks,
  GraphNode,
  type GraphLinkDef,
  useNodeRef,
} from "./GraphBoard";

export default function PodSecretsViewer() {
  const [cluster, setCluster] = useState<ClusterInfo | null>(null);
  const [selectedContext, setSelectedContext] = useState("");
  const [pods, setPods] = useState<PodSummary[]>([]);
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
  const boardRef = useRef<HTMLDivElement | null>(null);
  const contextNodeRef = useNodeRef();
  const podNodeRef = useNodeRef();
  const secretNodeRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());
  const [linkRevision, setLinkRevision] = useState(0);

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

  useEffect(() => {
    const id = window.requestAnimationFrame(() =>
      setLinkRevision((n) => n + 1),
    );
    return () => window.cancelAnimationFrame(id);
  }, [selected, secrets, openSecret, selectedContext, visiblePods]);

  const linkDefs = useMemo((): GraphLinkDef[] => {
    void linkRevision;
    const links: GraphLinkDef[] = [];

    if (selected) {
      links.push({
        from: contextNodeRef,
        to: podNodeRef,
        color: "var(--orange)",
      });
      for (const secret of secrets.slice(0, 16)) {
        const name = secret.name;
        const ref: React.RefObject<HTMLElement | null> = {
          get current() {
            return secretNodeRefs.current.get(name) ?? null;
          },
        };
        links.push({
          from: podNodeRef,
          to: ref,
          color: openSecret === name ? "var(--orange)" : "rgba(255,138,51,0.55)",
        });
      }
    }
    return links;
  }, [
    selected,
    secrets,
    openSecret,
    contextNodeRef,
    podNodeRef,
    linkRevision,
  ]);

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
          <p className="rounded-lg border border-orange/30 bg-orange/10 px-3 py-2 text-sm text-orange">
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
      <header className="animate-fade-up space-y-5 text-center">
        <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-between sm:text-left">
          <div className="mx-auto space-y-3 sm:mx-0">
            <h1 className="display-font text-3xl font-medium tracking-[0.2em] uppercase sm:text-5xl">
              Sealed-Secrets
            </h1>
            <p className="display-font text-xs font-semibold tracking-[0.28em] text-orange uppercase sm:text-sm">
              Cluster · pod · secrets
            </p>
            <p className="mx-auto max-w-xl text-sm text-ink-muted sm:mx-0">
              Select nodes to pivot the map. Reveal decodes secret values for
              copy.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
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
              Refresh
            </button>
          </div>
        </div>
        <div className="hero-divider" aria-hidden />
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-orange/30 bg-orange/10 px-4 py-3 text-sm text-orange"
        >
          {error}
        </div>
      )}

      <div className="animate-fade-up flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs">
          <span className="tracking-[0.14em] text-ink-muted uppercase">Search</span>
          <input
            type="search"
            value={podSearch}
            onChange={(e) => setPodSearch(e.target.value)}
            placeholder="Filter pods…"
            className="field min-w-52"
          />
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm text-ink-muted">
          <input
            type="checkbox"
            checked={onlyWithSecrets}
            onChange={(e) => setOnlyWithSecrets(e.target.checked)}
            className="size-4 accent-[var(--orange)]"
          />
          Secrets only
        </label>
        <span className="pb-2 font-mono text-xs text-ink-muted">
          {loadingPods ? "loading pods…" : `${visiblePods.length} pods`}
        </span>
      </div>

      <div className="graph-board animate-fade-up" ref={boardRef}>
        <GraphLinks
          boardRef={boardRef}
          links={linkDefs}
          revision={linkRevision}
        />
        <div className="graph-columns">
          <GraphColumn title="Cluster" subtitle="kube contexts">
            {(cluster?.contexts ?? []).map((ctx) => {
              const active = ctx.name === selectedContext;
              return (
                <GraphNode
                  key={ctx.name}
                  title={
                    ctx.name.length > 26
                      ? `${ctx.name.slice(0, 12)}…${ctx.name.slice(-10)}`
                      : ctx.name
                  }
                  copyValue={ctx.name}
                  subtitle={active ? "active context" : "sdm / kube"}
                  icon="◎"
                  accent="cyan"
                  active={active}
                  dim={Boolean(selectedContext) && !active}
                  nodeRef={active ? contextNodeRef : undefined}
                  onClick={() => onContextChange(ctx.name)}
                />
              );
            })}
            {(cluster?.contexts ?? []).length === 0 && (
              <p className="px-1 text-xs text-ink-muted">No kube contexts</p>
            )}
          </GraphColumn>

          <GraphColumn
            title="Pods"
            subtitle={loadingPods ? "loading…" : `${visiblePods.length} shown`}
          >
            {visiblePods.map((pod) => {
              const active =
                selected?.displayName === pod.displayName &&
                selected?.namespace === pod.namespace;
              const replicas =
                pod.replicaCount > 1 ? ` · ×${pod.replicaCount}` : "";
              return (
                <GraphNode
                  key={`${pod.namespace}/${pod.displayName}`}
                  title={pod.displayName}
                  copyValue={pod.displayName}
                  subtitle={`${pod.namespace} · ${pod.phase} · ${pod.secretCount}s${replicas}`}
                  icon="⬡"
                  accent="amber"
                  active={active}
                  dim={Boolean(selected) && !active}
                  nodeRef={active ? podNodeRef : undefined}
                  onClick={() => selectPod(pod)}
                />
              );
            })}
            {!loadingPods && visiblePods.length === 0 && (
              <p className="px-1 text-xs text-ink-muted">
                No pods. Connect SDM for {shortContext || "context"}.
              </p>
            )}
          </GraphColumn>

          <GraphColumn
            title="Secrets"
            subtitle={
              selected
                ? loadingDetail
                  ? "enriching SA…"
                  : `${secrets.length} refs`
                : "select a pod"
            }
          >
            {!selected && (
              <p className="px-1 text-xs text-ink-muted">
                Pick a pod node to map secrets.
              </p>
            )}
            {secrets.map((secret) => (
              <GraphNode
                key={secret.name}
                title={secret.name}
                copyValue={secret.name}
                subtitle={secret.sources.join(" · ")}
                icon="⚑"
                accent="coral"
                active={openSecret === secret.name}
                nodeRef={(el) => {
                  if (el) secretNodeRefs.current.set(secret.name, el);
                  else secretNodeRefs.current.delete(secret.name);
                }}
                onClick={() =>
                  setOpenSecret((cur) =>
                    cur === secret.name ? null : secret.name,
                  )
                }
              />
            ))}
          </GraphColumn>
        </div>
      </div>

      {selected && openSecret && (
        <RevealPanel
          namespace={selected.namespace}
          secretName={openSecret}
          context={selectedContext}
          onClose={() => setOpenSecret(null)}
        />
      )}
    </div>
  );
}

function RevealPanel({
  namespace,
  secretName,
  context,
  onClose,
}: {
  namespace: string;
  secretName: string;
  context: string;
  onClose: () => void;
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
    <div className="reveal-panel animate-fade-up">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="display-font text-[11px] font-semibold tracking-[0.22em] text-orange uppercase">
            Decoded secret
          </p>
          <p className="mt-1 font-mono text-sm text-ink">
            {namespace}/{secretName}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {decoded && Object.keys(decoded.data).length > 0 && (
            <>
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
            </>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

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
                <pre className="mt-1.5 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-md border border-[var(--line)] bg-[var(--bg)] p-2.5 font-mono text-xs">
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
