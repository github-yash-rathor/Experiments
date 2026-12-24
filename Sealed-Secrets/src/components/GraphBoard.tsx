"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Double-click to copy; brief "Copied" flash. */
export function useCopyOnDoubleClick(text: string) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  async function onDoubleClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1200);
    } catch {
      // ignore
    }
  }

  return { copied, onDoubleClick };
}

export function DashPanel({
  title,
  subtitle,
  headerExtra,
  children,
  bodyClassName = "",
}: {
  title: string;
  subtitle?: string;
  headerExtra?: ReactNode;
  children: ReactNode;
  bodyClassName?: string;
}) {
  return (
    <section className="dash-panel">
      <div className="dash-panel-head">
        <div className="dash-panel-title">
          <h2>{title}</h2>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        {headerExtra ? (
          <div className="dash-panel-actions">{headerExtra}</div>
        ) : null}
      </div>
      <div className={`dash-panel-body ${bodyClassName}`}>{children}</div>
    </section>
  );
}

export function ClusterIcon({ active }: { active?: boolean }) {
  if (active) {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
        <path
          d="M4 8.2 6.6 10.8 12 5.2"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle cx="8" cy="8" r="3.2" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M12.6 3.4l-1.4 1.4M4.8 11.2l-1.4 1.4"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function RefreshIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M13.5 8a5.5 5.5 0 1 1-1.4-3.6"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M13.5 3.2v3.2h-3.2"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LockEmptyIcon() {
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden>
      <rect
        x="18"
        y="28"
        width="28"
        height="22"
        rx="4"
        stroke="#EA580C"
        strokeWidth="2"
      />
      <path
        d="M24 28v-6a8 8 0 0 1 16 0v6"
        stroke="#3B82F6"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="32" cy="39" r="2.5" fill="#EA580C" />
      <path
        d="M32 41.5v4"
        stroke="#EA580C"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="12" cy="18" r="3" stroke="#3B82F6" strokeWidth="1.5" opacity="0.55" />
      <circle cx="52" cy="16" r="2.5" stroke="#EA580C" strokeWidth="1.5" opacity="0.55" />
      <path
        d="M15 20.5 22 27M49 18.5 40 28"
        stroke="#94A3B8"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
}

export function SecretKeyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle cx="6" cy="8" r="3" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M9 8h5.5M12.5 8v2.5M14.5 8v1.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
