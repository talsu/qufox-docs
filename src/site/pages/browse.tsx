import type { SiteIndex } from "../../types.js";
import { messagesFor } from "../i18n.js";
import { Document, type PageContext } from "../layout.js";
import { FileTree } from "../partials/file-tree.js";
import { noteTree, type TreeNode } from "../tree.js";

export interface BrowsePageProps extends PageContext {
  index: SiteIndex;
}

/** The whole vault as a folder tree, with top-level folders expanded. */
export function BrowsePage(props: BrowsePageProps) {
  const { index, config, href } = props;
  const t = messagesFor(config.site.locale);
  const tree = noteTree(index);
  const topLevel = new Set(
    tree
      .filter((node): node is Extract<TreeNode, { kind: "folder" }> => node.kind === "folder")
      .map((folder) => folder.path),
  );

  return (
    <Document
      config={config}
      href={href}
      title={t.browse}
      path="browse"
      tree={tree}
      openPaths={topLevel}
    >
      <div class="qf-stack qf-stack--loose">
        <header class="qf-page-header">
          <div class="qf-page-header__text">
            <h1 class="qf-page-header__title">{t.browse}</h1>
            <p class="qf-page-header__desc">{summary(tree, t.treeSummary)}</p>
          </div>
        </header>
        <FileTree t={t} nodes={tree} href={href} openPaths={topLevel} />
      </div>
    </Document>
  );
}

function summary(tree: TreeNode[], format: (notes: number, folders: number) => string): string {
  let notes = 0;
  let folders = 0;
  for (const node of tree) {
    if (node.kind === "folder") {
      folders += 1;
      notes += node.noteCount;
    } else {
      notes += 1;
    }
  }
  return format(notes, folders);
}
