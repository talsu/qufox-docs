import type { Blockquote, Root } from "mdast";
import { visit } from "unist-util-visit";
import type { VFile } from "vfile";

/** Code fence languages qufox-docs does not render (yet). */
const UNSUPPORTED_LANGUAGES = new Set([
  "mermaid",
  "dataview",
  "dataviewjs",
  "query",
  "tasks",
  "chart",
]);

/**
 * Replace fenced blocks in an unsupported language with a visible "unsupported"
 * callout and record a warning, instead of leaking the raw source.
 */
export function remarkUnsupported() {
  return (tree: Root, file: VFile): void => {
    visit(tree, "code", (node, index, parent) => {
      const lang = node.lang?.toLowerCase();
      if (lang === undefined || !UNSUPPORTED_LANGUAGES.has(lang)) return;
      if (parent === undefined || index === undefined) return;

      file.message(`Unsupported "${lang}" block skipped`);
      // Use the same rendering path as an authored warning, without exposing the source.
      const replacement: Blockquote = {
        type: "blockquote",
        children: [
          {
            type: "paragraph",
            children: [{ type: "text", value: "[!warning] Unsupported block" }],
          },
          {
            type: "paragraph",
            children: [
              { type: "text", value: "This " },
              { type: "inlineCode", value: lang },
              { type: "text", value: " block isn't rendered by qufox-docs yet." },
            ],
          },
        ],
      };
      parent.children.splice(index, 1, replacement);
    });
  };
}
