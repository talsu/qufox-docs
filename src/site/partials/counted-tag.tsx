import type { Messages } from "../i18n.js";

/** The accessible name starts with the same tag and count a reader sees. */
export function CountedTag(props: { href: string; tag: string; count: number; t: Messages }) {
  const { href, tag, count, t } = props;
  return (
    <a class="qf-tag" href={href}>
      {`#${tag} `}
      <span class="qf-tag__count">
        {count}
        <span class="qf-visually-hidden">{t.postUnit(count)}</span>
      </span>
    </a>
  );
}
