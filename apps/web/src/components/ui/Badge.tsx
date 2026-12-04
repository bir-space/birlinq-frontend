import type { ReactNode } from "react";

/**
 * `accent` is brand highlight; `success`/`warn`/`danger` are status and stay
 * independent of it (CLAUDE.md invariant 6) — an activated QR or a resolved
 * interaction is `success`, not `accent`.
 */
export type BadgeTone = "accent" | "success" | "muted" | "warn" | "danger" | "info";

const tones: Record<BadgeTone, string> = {
  accent: "bg-accent/15 text-accent-text",
  success: "bg-success/15 text-success",
  muted: "bg-white/10 text-muted",
  warn: "bg-warn/15 text-warn",
  danger: "bg-danger/15 text-danger",
  info: "bg-sky-400/15 text-sky-300",
};

export function Badge({
  children,
  tone = "muted",
  className = "",
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
