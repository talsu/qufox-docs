import type { Messages } from "../i18n.js";
import type { TreeNode } from "../tree.js";
import type { Href } from "../url.js";
import { FileTree } from "./file-tree.js";

export interface BrowseDrawerProps {
  nodes: TreeNode[];
  href: Href;
  t: Messages;
  currentSlug?: string | undefined;
  openPaths?: ReadonlySet<string> | undefined;
}

/**
 * The folder tree as a left drawer, hidden by default and opened from the
 * navbar — the reading counterpart to the `/browse` page, so you can jump to a
 * neighbouring note without leaving the one you are on. Mirrors the table of
 * contents drawer on the opposite edge.
 */
export function BrowseDrawer(props: BrowseDrawerProps) {
  return (
    <>
      <div class="qf-drawer-backdrop" data-tree-backdrop hidden />
      <aside
        class="qf-drawer qf-drawer--start qf-tree-drawer"
        role="dialog"
        aria-label={props.t.browseFiles}
        data-tree-panel
        hidden
      >
        <div class="qf-drawer__header">
          <h2 class="qf-drawer__title">{props.t.browse}</h2>
          <button
            type="button"
            class="qf-button qf-button--ghost qf-button--icon"
            data-tree-close
            aria-label={props.t.close}
          >
            <svg class="qf-icon qf-icon--sm" aria-hidden="true">
              <use href="#qf-i-x" />
            </svg>
          </button>
        </div>
        <nav class="qf-drawer__body" aria-label={props.t.files}>
          <FileTree
            nodes={props.nodes}
            href={props.href}
            currentSlug={props.currentSlug}
            openPaths={props.openPaths}
            linkAttribute="data-tree-link"
          />
        </nav>
      </aside>
    </>
  );
}
