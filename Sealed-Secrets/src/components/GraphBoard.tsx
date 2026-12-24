"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";

export type NodeAccent = "cyan" | "amber" | "coral" | "violet" | "lime";

const ACCENT: Record<NodeAccent, string> = {
  cyan: "var(--orange)",
  amber: "var(--orange-soft)",
  coral: "var(--orange)",
  violet: "var(--orange-soft)",
  lime: "var(--lime)",
};

function assignRef<T>(ref: Ref<T> | undefined, value: T) {
  if (!ref) return;
  if (typeof ref === "function") ref(value);
  else (ref as { current: T }).current = value;
}

export function GraphNode({
  title,
  subtitle,
  icon,
  accent,
  active,
  dim,
  nodeRef,
  onClick,
  copyValue,
}: {
  title: string;
  subtitle?: string;
  icon: string;
  accent: NodeAccent;
  active?: boolean;
  dim?: boolean;
  nodeRef?: Ref<HTMLButtonElement | null>;
  onClick?: () => void;
  /** Full text copied on double-click (defaults to title). */
  copyValue?: string;
}) {
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | null>(null);
  const textToCopy = copyValue ?? title;

  useEffect(() => {
    return () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    };
  }, []);

  async function handleDoubleClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1200);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <button
      ref={(el) => assignRef(nodeRef, el)}
      type="button"
      onClick={onClick}
      onDoubleClick={handleDoubleClick}
      className={`graph-node${active ? " is-active" : ""}${dim ? " is-dim" : ""}`}
      style={{ ["--node-accent" as string]: ACCENT[accent] }}
      title={`${textToCopy} · double-click to copy`}
    >
      <span className="graph-node-icon" aria-hidden>
        {icon}
      </span>
      <span className="graph-node-text">
        <span className="graph-node-title">{copied ? "Copied" : title}</span>
        {subtitle ? <span className="graph-node-sub">{subtitle}</span> : null}
      </span>
    </button>
  );
}

export function GraphColumn({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <section className="graph-col">
      <div className="graph-col-head">
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      <div className="graph-col-body">{children}</div>
    </section>
  );
}

export type GraphLinkDef = {
  from: RefObject<HTMLElement | null>;
  to: RefObject<HTMLElement | null>;
  color: string;
};

export function GraphLinks({
  boardRef,
  links,
  revision,
}: {
  boardRef: RefObject<HTMLElement | null>;
  links: GraphLinkDef[];
  revision: number;
}) {
  const [paths, setPaths] = useState<
    { d: string; color: string; key: string }[]
  >([]);

  const measure = useCallback(() => {
    const board = boardRef.current;
    if (!board) return;
    const boardBox = board.getBoundingClientRect();
    const next: { d: string; color: string; key: string }[] = [];

    links.forEach((link, i) => {
      const a = link.from.current;
      const b = link.to.current;
      if (!a || !b) return;
      const A = a.getBoundingClientRect();
      const B = b.getBoundingClientRect();
      const x1 = A.right - boardBox.left;
      const y1 = A.top + A.height / 2 - boardBox.top;
      const x2 = B.left - boardBox.left;
      const y2 = B.top + B.height / 2 - boardBox.top;
      const dx = Math.max(48, (x2 - x1) * 0.42);
      const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
      next.push({ d, color: link.color, key: `${i}-${Math.round(x1)}-${Math.round(y1)}-${Math.round(x2)}-${Math.round(y2)}` });
    });

    setPaths(next);
  }, [boardRef, links]);

  useLayoutEffect(() => {
    measure();
    const id = window.requestAnimationFrame(measure);
    return () => window.cancelAnimationFrame(id);
  }, [measure, revision]);

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(board);
    const bodies = board.querySelectorAll(".graph-col-body");
    bodies.forEach((el) => el.addEventListener("scroll", measure, { passive: true }));
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      bodies.forEach((el) => el.removeEventListener("scroll", measure));
      window.removeEventListener("resize", measure);
    };
  }, [boardRef, measure]);

  return (
    <svg className="graph-links" aria-hidden>
      <defs>
        <filter id="link-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {paths.map((p) => (
        <path
          key={p.key}
          d={p.d}
          fill="none"
          stroke={p.color}
          strokeWidth="1.5"
          strokeOpacity="0.8"
          filter="url(#link-glow)"
        />
      ))}
    </svg>
  );
}

export function useNodeRef() {
  return useRef<HTMLButtonElement | null>(null);
}
