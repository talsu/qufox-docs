import type { Note, SiteIndex } from "../../types.js";
import type { Messages } from "../i18n.js";
import type { PageContext } from "../layout.js";

/**
 * Older/newer navigation between adjacent posts. The feed is newest-first, so
 * the next-older post sits after the current slug and the next-newer before it.
 */
export function PrevNext(props: {
  note: Note;
  index: SiteIndex;
  href: PageContext["href"];
  t: Messages;
}) {
  const { note, index, href, t } = props;
  const position = index.posts.indexOf(note.slug);
  if (position === -1) return null;

  const newer = position > 0 ? index.notes.get(index.posts[position - 1] ?? "") : undefined;
  const older =
    position < index.posts.length - 1
      ? index.notes.get(index.posts[position + 1] ?? "")
      : undefined;
  if (newer === undefined && older === undefined) return null;

  return (
    <nav class="qf-pagination-group" aria-label={t.adjacentPosts}>
      {older !== undefined ? (
        <PostLink note={older} href={href} label={t.older} side="prev" />
      ) : null}
      {newer !== undefined ? (
        <PostLink note={newer} href={href} label={t.newer} side="next" />
      ) : null}
    </nav>
  );
}

function PostLink(props: {
  note: Note;
  href: PageContext["href"];
  label: string;
  side: "prev" | "next";
}) {
  return (
    <a
      class={
        props.side === "next"
          ? "qf-pagination-group__link qf-pagination-group__link--next"
          : "qf-pagination-group__link"
      }
      href={props.href(props.note.slug)}
      rel={props.side}
    >
      <span class="qf-pagination-group__label">{props.label}</span>
      <span class="qf-pagination-group__title">{props.note.title}</span>
    </a>
  );
}
