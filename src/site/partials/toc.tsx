import type { TocEntry } from "../../types.js";
import type { Messages } from "../i18n.js";

/** Use the drawer body as the only scrollable area in the open outline. */
export function TableOfContents(props: { toc: TocEntry[]; t: Messages }) {
  if (props.toc.length < 2) return null;
  return (
    <dialog class="qf-drawer" id="docs:toc" aria-labelledby="docs:toc-title" data-toc-panel>
      <div class="qf-drawer__header">
        <h2 id="docs:toc-title" class="qf-drawer__title">
          {props.t.onThisPage}
        </h2>
        <button
          type="button"
          class="qf-button qf-button--ghost qf-button--icon qf-button--sm"
          data-toc-close
          aria-label={props.t.close}
        >
          <svg class="qf-icon qf-icon--sm" aria-hidden="true">
            <use href="#qf-i-x" />
          </svg>
        </button>
      </div>
      <nav class="qf-drawer__body qf-table-of-contents">
        <ul class="qf-table-of-contents__list">
          {props.toc.map((entry) => (
            <li data-depth={entry.depth}>
              <a class="qf-table-of-contents__link" href={`#${entry.id}`} data-toc-link>
                {entry.text}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </dialog>
  );
}
