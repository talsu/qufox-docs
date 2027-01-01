import type { Note, SiteIndex } from "../../types.js";
import { messagesFor } from "../i18n.js";
import { Document, type PageContext } from "../layout.js";
import { noteTree } from "../tree.js";

export interface ArchivePageProps extends PageContext {
  index: SiteIndex;
}

interface YearGroup {
  year: number;
  notes: Note[];
}

/** All posts grouped by year, newest first. */
export function ArchivePage(props: ArchivePageProps) {
  const { index, config, href } = props;
  const t = messagesFor(config.site.locale);
  const groups = groupByYear(
    index.posts
      .map((slug) => index.notes.get(slug))
      .filter((note): note is Note => note !== undefined),
  );

  return (
    <Document config={config} href={href} title={t.archive} path="archive" tree={noteTree(index)}>
      <div class="qf-stack qf-stack--loose">
        <header class="qf-page-header">
          <div class="qf-page-header__text">
            <h1 class="qf-page-header__title">{t.archive}</h1>
            <p class="qf-page-header__desc">{t.postCount(index.posts.length)}</p>
          </div>
        </header>
        {groups.length === 0 ? (
          <div class="qf-empty-state">
            <h2 class="qf-empty-state__title">{t.noPostsTitle}</h2>
            <p class="qf-empty-state__body">{t.archiveEmptyBody}</p>
          </div>
        ) : (
          <div class="qf-stack qf-stack--loose">
            {groups.map((group, i) => (
              <section class="qf-stack">
                {i > 0 ? <hr class="qf-divider" /> : null}
                <h2 class="qf-text qf-text--heading" id={`y${group.year}`}>
                  {group.year}
                </h2>
                <ul class="qf-list">
                  {group.notes.map((note, n) => (
                    <li class="qf-list__item">
                      <span class="qf-list__text">
                        <a
                          class="qf-list__title"
                          href={href(note.slug)}
                          aria-describedby={`date-${group.year}-${n}`}
                        >
                          {note.title}
                        </a>
                      </span>
                      <span class="qf-list__trailing" id={`date-${group.year}-${n}`}>
                        <time datetime={note.date.toISOString()}>{monthDay(note.date)}</time>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </Document>
  );
}

function groupByYear(notes: Note[]): YearGroup[] {
  const byYear = new Map<number, Note[]>();
  for (const note of notes) {
    const year = note.date.getUTCFullYear();
    const bucket = byYear.get(year) ?? [];
    bucket.push(note);
    byYear.set(year, bucket);
  }
  return [...byYear.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, groupNotes]) => ({ year, notes: groupNotes }));
}

function monthDay(date: Date): string {
  return date.toISOString().slice(5, 10);
}
