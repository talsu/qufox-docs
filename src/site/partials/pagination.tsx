import type { Messages } from "../i18n.js";

/** Numbered pagination control. `pageHref(n)` builds the URL for page n. */
export function Pagination(props: {
  page: number;
  totalPages: number;
  pageHref: (page: number) => string;
  t: Messages;
}) {
  const { page, totalPages, pageHref, t } = props;
  if (totalPages <= 1) return null;

  const pages = Array.from({ length: totalPages }, (_, i) => i + 1);

  return (
    <nav aria-label={t.pagination}>
      <ul class="qf-pagination">
        <PageArrow
          href={page > 1 ? pageHref(page - 1) : undefined}
          label={t.previousPage}
          side="prev"
        />
        {pages.map((n) => (
          <li>
            {n === page ? (
              <span class="qf-pagination__item" aria-current="page">
                {n}
              </span>
            ) : (
              <a class="qf-pagination__item" href={pageHref(n)} aria-label={`${t.pagination} ${n}`}>
                {n}
              </a>
            )}
          </li>
        ))}
        {totalPages > 5 ? (
          <li class="qf-pagination__status">
            {page} / {totalPages}
          </li>
        ) : null}
        <PageArrow
          href={page < totalPages ? pageHref(page + 1) : undefined}
          label={t.nextPage}
          side="next"
        />
      </ul>
    </nav>
  );
}

/** The narrow layout always keeps the first and last items on either side of the counter. */
function PageArrow({ href, label, side }: { href?: string; label: string; side: "prev" | "next" }) {
  const icon = (
    <svg class="qf-icon qf-icon--sm" aria-hidden="true">
      <use href={side === "prev" ? "#qf-i-chevron-left" : "#qf-i-chevron-right"} />
    </svg>
  );
  return (
    <li>
      {href === undefined ? (
        <button
          class="qf-pagination__item"
          type="button"
          disabled
          aria-disabled="true"
          aria-label={label}
        >
          {icon}
        </button>
      ) : (
        <a class="qf-pagination__item" href={href} aria-label={label} rel={side}>
          {icon}
        </a>
      )}
    </li>
  );
}
