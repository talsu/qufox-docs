import type { Element, Root } from "hast";
import { toString as hastToString } from "hast-util-to-string";
import { SKIP, visit } from "unist-util-visit";
import type { VFile } from "vfile";
import { messagesFor } from "../site/i18n.js";
import type { TocEntry } from "../types.js";
import type { ShikiService } from "./shiki.js";

/**
 * Final hast pass: stamp the qf-* structure the design system expects onto
 * constructs Prose cannot style from bare semantics, and collect the
 * table of contents.
 */
export function rehypeQfClasses(locale: string) {
  const lang = /^ko(?:-|$)/i.test(locale) ? "ko" : "en";
  const t = messagesFor(lang);
  return (tree: Root, file: VFile) => {
    const toc: TocEntry[] = [];

    stripDuplicateTitle(tree, file);

    // Wrap tables before the content pass so links and images in cells are still visited.
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName !== "table" || parent === undefined || index === undefined) return;
      parent.children[index] = tableGroup(node, lang);
      return SKIP;
    });

    visit(tree, "element", (node) => {
      if (node.tagName === "a") {
        const href = node.properties.href;
        if (typeof href === "string" && /^(?:https?:)?\/\//i.test(href)) {
          addClass(node, "qf-link");
          node.properties.target = "_blank";
          node.properties.rel = [
            ...new Set([...(node.properties.rel ?? []), "noopener", "noreferrer"]),
          ];
          node.children.push({
            type: "element",
            tagName: "span",
            properties: { className: ["qf-visually-hidden"], lang },
            children: [{ type: "text", value: t.newTab }],
          });
        }
        return;
      }

      if (node.tagName === "img") {
        node.properties.loading ??= "lazy";
        node.properties.decoding ??= "async";
        return;
      }

      if (node.tagName === "h2" || node.tagName === "h3") {
        const id = node.properties.id;
        if (typeof id === "string") {
          toc.push({
            depth: node.tagName === "h2" ? 2 : 3,
            text: hastToString(node),
            id,
          });
        }
      }
    });

    file.data.toc = toc;
  };
}

/** GFM tables have no caption: name the scroll region from their column headings. */
function tableGroup(table: Element, lang: string): Element {
  addClass(table, "qf-table");
  let caption = "";
  const columns: string[] = [];
  for (const child of table.children) {
    if (child.type !== "element") continue;
    if (child.tagName === "caption") caption = hastToString(child).trim();
    if (child.tagName === "thead") {
      visit(child, "element", (cell) => {
        if (cell.tagName !== "th") return;
        cell.properties.scope ??= "col";
        columns.push(hastToString(cell).trim());
      });
    }
  }

  const { ariaLabel, ariaLabelledBy } = table.properties;
  return {
    type: "element",
    tagName: "section",
    properties: { className: ["qf-table-group"] },
    children: [
      {
        type: "element",
        tagName: "div",
        properties: {
          className: ["qf-table-group__scroll"],
          tabIndex: 0,
          role: "region",
          ...(ariaLabelledBy?.length
            ? { ariaLabelledBy }
            : {
                ariaLabel:
                  ariaLabel ||
                  caption ||
                  columns.filter(Boolean).join(", ") ||
                  (lang === "ko" ? "표" : "Table"),
              }),
        },
        children: [table],
      },
    ],
  };
}

/** Downgrade code fences with unknown grammars to plaintext so shiki never throws. */
export function rehypeCodeLanguageFallback(shiki: ShikiService) {
  return (tree: Root) => {
    visit(tree, "element", (node) => {
      if (node.tagName !== "code") return;
      const className = node.properties.className;
      if (!Array.isArray(className)) return;
      const languageIndex = className.findIndex(
        (item) => typeof item === "string" && item.startsWith("language-"),
      );
      if (languageIndex === -1) return;
      const language = String(className[languageIndex]).slice("language-".length);
      if (!shiki.isRenderable(language)) {
        node.properties.dataLang = language;
        className[languageIndex] = "language-plaintext";
      }
    });
  };
}

/**
 * The template renders the note title in the page header, so a leading H1
 * that repeats it (the common Obsidian pattern) is dropped from the body.
 */
function stripDuplicateTitle(tree: Root, file: VFile): void {
  const pageTitle = file.data.pageTitle;
  if (typeof pageTitle !== "string" || pageTitle === "") return;

  const firstElementIndex = tree.children.findIndex((child) => child.type === "element");
  if (firstElementIndex === -1) return;
  const first = tree.children[firstElementIndex];
  if (first === undefined || first.type !== "element" || first.tagName !== "h1") return;

  const matches = hastToString(first).trim().toLowerCase() === pageTitle.trim().toLowerCase();
  if (matches) tree.children.splice(firstElementIndex, 1);
}

function addClass(node: Element, name: string): void {
  const existing = node.properties.className;
  if (Array.isArray(existing)) {
    if (!existing.includes(name)) existing.push(name);
  } else {
    node.properties.className = [name];
  }
}
