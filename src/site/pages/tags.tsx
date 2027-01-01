import type { SiteIndex } from "../../types.js";
import { messagesFor } from "../i18n.js";
import { Document, type PageContext } from "../layout.js";
import { CountedTag } from "../partials/counted-tag.js";
import { noteTree } from "../tree.js";

export interface TagsPageProps extends PageContext {
  index: SiteIndex;
}

/** Index of every tag with its post count. */
export function TagsPage(props: TagsPageProps) {
  const { index, config, href } = props;
  const t = messagesFor(config.site.locale);
  const tags = [...index.tags.entries()]
    .map(([tag, slugs]) => ({ tag, count: slugs.size }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));

  return (
    <Document config={config} href={href} title={t.tags} path="tags" tree={noteTree(index)}>
      <div class="qf-stack qf-stack--loose">
        <header class="qf-page-header">
          <div class="qf-page-header__text">
            <h1 class="qf-page-header__title">{t.tags}</h1>
            <p class="qf-page-header__desc">{t.tagCount(tags.length)}</p>
          </div>
        </header>
        {tags.length === 0 ? (
          <div class="qf-empty-state">
            <h2 class="qf-empty-state__title">{t.noTagsTitle}</h2>
            <p class="qf-empty-state__body">{t.noTagsBody}</p>
          </div>
        ) : (
          <div class="qf-cluster qf-cluster--tight">
            {tags.map(({ tag, count }) => (
              <CountedTag href={href(`tags/${tag}`)} tag={tag} count={count} t={t} />
            ))}
          </div>
        )}
      </div>
    </Document>
  );
}
