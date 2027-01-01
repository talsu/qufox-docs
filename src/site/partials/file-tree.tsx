import type { Messages } from "../i18n.js";
import type { TreeNode } from "../tree.js";
import type { Href } from "../url.js";

export interface FileTreeProps {
  nodes: TreeNode[];
  t: Messages;
  href: Href;
  /** Slug of the note being viewed, marked and revealed in the tree. */
  currentSlug?: string | undefined;
  /** Folder paths to render expanded (the current note's ancestors). */
  openPaths?: ReadonlySet<string> | undefined;
  /** Marks links so the drawer can close itself on navigation. */
  linkAttribute?: string | undefined;
}

/**
 * The vault folder structure as a nested list. Folders are `<details>`, so
 * expanding and collapsing works without JavaScript and survives static export;
 * the current note's ancestors start open.
 */
export function FileTree(props: FileTreeProps) {
  if (props.nodes.length === 0) {
    return (
      <div class="qf-empty-state">
        <h2 class="qf-empty-state__title">{props.t.emptyTree}</h2>
        <p class="qf-empty-state__body">{props.t.emptyTreeBody}</p>
      </div>
    );
  }
  return <TreeList {...props} />;
}

function TreeList(props: FileTreeProps) {
  return (
    <ul data-docs-tree>
      {props.nodes.map((node) =>
        node.kind === "folder" ? (
          <li>
            <details data-docs-folder open={props.openPaths?.has(node.path) ?? false}>
              <summary data-docs-summary>
                <svg class="qf-icon qf-icon--sm" data-docs-chevron aria-hidden="true">
                  <use href="#qf-i-chevron-right" />
                </svg>
                <span data-docs-name>{node.name}</span>
                <span data-docs-count>{node.noteCount}</span>
              </summary>
              <TreeList {...props} nodes={node.children} />
            </details>
          </li>
        ) : (
          <li>
            <a
              data-docs-file
              href={props.href(node.slug)}
              title={`${node.name}.md`}
              aria-current={node.slug === props.currentSlug ? "page" : undefined}
              {...(props.linkAttribute !== undefined ? { [props.linkAttribute]: "" } : {})}
            >
              <svg class="qf-icon qf-icon--sm" aria-hidden="true">
                <use href="#qf-i-file-text" />
              </svg>
              <span data-docs-name>{node.title}</span>
            </a>
          </li>
        ),
      )}
    </ul>
  );
}
