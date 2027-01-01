// Obsidian types belong to Docs: Design 1.0 has no callout manifest.
// Keep the previous sprite IDs and colour families, including green tips and amber questions.
const TYPES = {
  note: { icon: "qf-i-edit", tone: "info" },
  abstract: { icon: "qf-i-clipboard", tone: "ok" },
  info: { icon: "qf-i-info", tone: "info" },
  todo: { icon: "qf-i-check", tone: "info" },
  tip: { icon: "qf-i-sparkle", tone: "ok" },
  success: { icon: "qf-i-check-double", tone: "ok" },
  question: { icon: "qf-i-help", tone: "warn" },
  warning: { icon: "qf-i-alert", tone: "warn" },
  failure: { icon: "qf-i-x-circle", tone: "danger" },
  danger: { icon: "qf-i-alert", tone: "danger" },
  bug: { icon: "qf-i-bug", tone: "danger" },
  example: { icon: "qf-i-file-text", tone: "accent" },
  quote: { icon: "qf-i-quote", tone: "muted" },
} as const;

type Canonical = keyof typeof TYPES;

/** Obsidian callout aliases → canonical type (the fixed Obsidian spec). */
const ALIASES: Record<string, Canonical> = {
  summary: "abstract",
  tldr: "abstract",
  hint: "tip",
  important: "tip",
  check: "success",
  done: "success",
  help: "question",
  faq: "question",
  caution: "warning",
  attention: "warning",
  fail: "failure",
  missing: "failure",
  error: "danger",
  cite: "quote",
};

/** Unknown author-supplied keywords (including inherited keys) resolve to a note. */
export function resolveCalloutType(raw: string) {
  const key = raw.trim().toLowerCase();
  const type = Object.hasOwn(ALIASES, key) ? ALIASES[key] : key;
  const canonical = type && Object.hasOwn(TYPES, type) ? (type as Canonical) : "note";
  return { canonical, ...TYPES[canonical] };
}

/** Default title (capitalized type) when the author gives none. */
export function defaultCalloutTitle(canonical: string): string {
  return canonical.charAt(0).toUpperCase() + canonical.slice(1);
}
