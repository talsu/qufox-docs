import type { Element, ElementContent, Properties, Root, Text } from "hast";
import { defaultCalloutTitle, resolveCalloutType } from "./callout-icons.js";

// Matches only the first line so it works with or without soft-break splitting.
const MARKER_PATTERN = /^\[!([^\]]+)\]([+-])?[ \t]*([^\n]*)/;

/**
 * Rewrite Obsidian callout blockquotes (`> [!type] title`) into the design
 * system's notices, accordions, and quotes. Runs
 * bottom-up so nested callouts transform before their container.
 */
export function rehypeCallouts() {
  return (tree: Root): void => {
    transformChildren(tree);
  };
}

function transformChildren(parent: Root | Element): void {
  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i];
    if (child === undefined || child.type !== "element") continue;
    transformChildren(child);
    if (child.tagName === "blockquote") {
      const callout = toCallout(child);
      if (callout !== null) parent.children[i] = callout;
    }
  }
}

interface Marker {
  type: string;
  fold: "+" | "-" | null;
  title: string;
}

function toCallout(blockquote: Element): Element | null {
  // An embed wraps the entire note, including paragraphs that were never quoted.
  if (blockquote.properties.className?.includes("qf-embed__quote")) return null;

  const firstParagraph = blockquote.children.find(
    (node): node is Element => node.type === "element" && node.tagName === "p",
  );
  if (firstParagraph === undefined) return null;

  const firstText = firstParagraph.children[0];
  if (firstText === undefined || firstText.type !== "text") return null;

  const match = firstText.value.match(MARKER_PATTERN);
  if (match === null) return null;

  const marker: Marker = {
    type: match[1] ?? "note",
    fold: (match[2] as "+" | "-" | undefined) ?? null,
    title: (match[3] ?? "").trim(),
  };
  const { canonical, icon, tone } = resolveCalloutType(marker.type);
  const title = marker.title !== "" ? marker.title : defaultCalloutTitle(canonical);

  stripMarker(firstParagraph, firstText, match[0].length);
  const body = blockquote.children.filter(
    (node) => node !== firstParagraph || firstParagraph.children.length > 0,
  );

  const label: Text = { type: "text", value: title };
  // Accordions and neutral notices have no variant for the original icon colour.
  const svg = element(
    "svg",
    {
      className: ["qf-icon"],
      ariaHidden: "true",
      ...(marker.fold || tone === "accent" || tone === "muted"
        ? { color: `var(--text-${tone})` }
        : {}),
    },
    [element("use", { href: `#${icon}` }, [])],
  );

  if (marker.fold) {
    return element("div", { className: ["qf-accordion"] }, [
      element("details", { className: ["qf-accordion__item"], open: marker.fold === "+" }, [
        element("summary", { className: ["qf-accordion__trigger"] }, [svg, label]),
        element("div", { className: ["qf-accordion__panel"] }, body),
      ]),
    ]);
  }

  if (tone === "muted") {
    return element("blockquote", blockquote.properties, [
      element("p", {}, [svg, { type: "text", value: " " }, element("strong", {}, [label])]),
      ...body,
    ]);
  }

  const className = tone === "accent" ? ["qf-notice"] : ["qf-notice", `qf-notice--${tone}`];
  return element("div", { className }, [
    element("span", { className: ["qf-notice__icon"] }, [svg]),
    element("div", { className: ["qf-notice__body"] }, [
      element("p", { className: ["qf-notice__title"] }, [label]),
      ...body,
    ]),
  ]);
}

function element(tagName: string, properties: Properties, children: ElementContent[]): Element {
  return { type: "element", tagName, properties, children };
}

/** Drop the consumed `[!type] title` marker from the first paragraph, keeping the body. */
function stripMarker(paragraph: Element, firstText: Text, consumed: number): void {
  const remainder = firstText.value.slice(consumed).replace(/^\n/, "");
  if (remainder === "") {
    paragraph.children.shift(); // the marker text node
    const next = paragraph.children[0];
    if (next !== undefined && next.type === "element" && next.tagName === "br") {
      paragraph.children.shift();
    }
  } else {
    firstText.value = remainder;
  }
}
