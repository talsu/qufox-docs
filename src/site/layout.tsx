import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import { DS_VERSION, ICONS_SPRITE } from "../assets-dir.js";
import type { ResolvedConfig } from "../config/schema.js";
import { absoluteUrl, FEED_PATH } from "./feeds.js";
import { type Messages, messagesFor } from "./i18n.js";
import { BrowseDrawer } from "./partials/browse-drawer.js";
import type { TreeNode } from "./tree.js";
import type { Href } from "./url.js";

export interface PageContext {
  config: ResolvedConfig;
  href: Href;
}

export interface DocumentProps extends PageContext {
  /** Page title; the site title is appended automatically. */
  title?: string;
  description?: string;
  /**
   * Site path of this page ("" for home, a slug, "tags/x"). With `site.url`
   * set it becomes the canonical URL; omit it for pages with no stable address.
   */
  path?: string;
  /** Publication date; marks the page as an article for link previews. */
  published?: Date | undefined;
  /** Site URL of the page's lead image, for link previews. */
  image?: string | undefined;
  /** Content width: lists read best narrow, a feed with a side column needs room. */
  container?: "default" | "reading" | "wide";
  /** Optional right-hand column (e.g. the table of contents). */
  aside?: Child;
  /** Folder tree for the browse drawer; omitted, the drawer is not rendered. */
  tree?: TreeNode[];
  /** Slug of the note being viewed, marked in the tree. */
  currentSlug?: string | undefined;
  /** Folder paths the tree starts expanded at. */
  openPaths?: ReadonlySet<string> | undefined;
  children?: Child;
}

/**
 * FOUC-free init: apply the saved (or default) theme and brand before paint.
 * `data-theme-choice` keeps what was chosen ("system" included) for theme.js;
 * `data-theme` is always the resolved dark or light, and `color-scheme` follows
 * it so native controls and scrollbars match.
 */
function themeInitScript(themeDefault: string, brandDefault: string): string {
  return (
    `(function(){var r=document.documentElement;` +
    `function g(k){try{return localStorage.getItem(k)}catch(e){return null}}` +
    `var t=g("qufox-theme");` +
    `if(t!=="dark"&&t!=="light"&&t!=="system")t=${JSON.stringify(themeDefault)};` +
    `r.dataset.themeChoice=t;` +
    `if(t==="system")t=(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches)?"dark":"light";` +
    `r.dataset.theme=r.style.colorScheme=t;` +
    `var b=g("qufox-brand")||${JSON.stringify(brandDefault)};` +
    `if(b&&b!=="qufox")r.dataset.brand=b;else delete r.dataset.brand;` +
    `})();`
  );
}

const BRANDS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "qufox", label: "qufox" },
  { value: "ocean", label: "Ocean" },
  { value: "forest", label: "Forest" },
  { value: "amber", label: "Amber" },
  { value: "rose", label: "Rose" },
];

export function Document(props: DocumentProps) {
  const { config, href } = props;
  const title =
    props.title !== undefined ? `${props.title} · ${config.site.title}` : config.site.title;
  const description = props.description ?? config.site.description;
  const canonical = props.path !== undefined ? absoluteUrl(config, href, props.path) : null;
  const feed = absoluteUrl(config, href, FEED_PATH);
  const t = messagesFor(config.site.locale);
  const image =
    props.image !== undefined && config.site.url !== undefined
      ? new URL(props.image, config.site.url).href
      : null;
  const containerClass =
    props.container === undefined || props.container === "default"
      ? "qf-container"
      : `qf-container qf-container--${props.container}`;
  const section = props.path?.split("/")[0];

  return (
    <html lang={config.site.locale}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title}</title>
        {description !== "" ? <meta name="description" content={description} /> : null}
        {canonical !== null ? <link rel="canonical" href={canonical} /> : null}
        {canonical !== null ? <meta property="og:url" content={canonical} /> : null}
        <meta property="og:site_name" content={config.site.title} />
        <meta property="og:title" content={props.title ?? config.site.title} />
        {description !== "" ? <meta property="og:description" content={description} /> : null}
        <meta property="og:type" content={props.published !== undefined ? "article" : "website"} />
        {props.published !== undefined ? (
          <meta property="article:published_time" content={props.published.toISOString()} />
        ) : null}
        {image !== null ? <meta property="og:image" content={image} /> : null}
        <meta name="twitter:card" content={image !== null ? "summary_large_image" : "summary"} />
        {feed !== null ? (
          <link rel="alternate" type="application/rss+xml" title={config.site.title} href={feed} />
        ) : null}
        {config.site.favicon !== undefined ? (
          <link rel="icon" href={href(`assets/vault/${config.site.favicon}`)} />
        ) : null}
        <meta name="generator" content={`qufox-docs ${config.engineVersion}`} />
        <meta name="qufox-design-version" content={DS_VERSION} />
        <meta name="qufox-base" content={config.build.basePath} />
        <script>{raw(themeInitScript(config.theme.default, config.theme.brand))}</script>
        <link rel="stylesheet" href={`${href("assets/fonts/fonts.css")}?v=${DS_VERSION}`} />
        <link rel="stylesheet" href={`${href("assets/design/tokens.css")}?v=${DS_VERSION}`} />
        <link rel="stylesheet" href={`${href("assets/design/components.css")}?v=${DS_VERSION}`} />
        <link rel="stylesheet" href={`${href("assets/design/icons.css")}?v=${DS_VERSION}`} />
        <link
          rel="stylesheet"
          href={`${href("assets/app/engine.css")}?v=${config.engineVersion}`}
        />
        <script defer src={href("assets/app/theme.js")} />
        {config.mode === "serve" && config.server.liveReload ? (
          <script defer src={href("assets/app/livereload.js")} />
        ) : null}
      </head>
      <body>
        {raw(ICONS_SPRITE)}
        <a class="qf-btn qf-btn--secondary qf-skip" href="#main">
          {t.skipToContent}
        </a>
        <div class="qf-app-shell">
          <header class="qf-app-shell__navbar">
            <nav class="qf-navbar" aria-label={t.navMain}>
              {props.tree !== undefined ? <BrowseToggle t={t} /> : null}
              <a class="qf-navbar__brand" href={href("")}>
                {config.site.title}
              </a>
              <div class="qf-navbar__nav">
                <NavLink href={href("tags")} current={section === "tags"}>
                  {t.tags}
                </NavLink>
                <NavLink href={href("archive")} current={section === "archive"}>
                  {t.archive}
                </NavLink>
              </div>
              <span class="qf-navbar__spacer" />
              <div class="qf-cluster qf-cluster--tight">
                {props.aside !== undefined ? <TocToggle t={t} /> : null}
                <BrandSelect t={t} />
                <ThemeMenu t={t} />
              </div>
            </nav>
          </header>
          <main class="qf-app-shell__main" id="main" tabindex={-1} data-scroll-root>
            <div class={containerClass}>{props.children}</div>
            <footer class={`${containerClass} qf-footer`}>
              <p class="qf-footer__note">
                {config.site.title}
                {config.site.description !== "" ? ` — ${config.site.description}` : ""}
              </p>
              <nav class="qf-footer__links" aria-label={t.siteLinks}>
                <a href={href("tags")}>{t.tags}</a>
                <a href={href("archive")}>{t.archive}</a>
                <a href={href("browse")}>{t.browse}</a>
                {feed !== null ? (
                  <a href={href(FEED_PATH)}>
                    <svg class="qf-icon qf-icon--sm" aria-hidden="true">
                      <use href="#qf-i-rss" />
                    </svg>
                    {t.feed}
                  </a>
                ) : null}
                <a href="https://github.com/talsu/qufox-docs" rel="noopener">
                  {t.poweredBy}
                </a>
              </nav>
            </footer>
          </main>
        </div>
        <button type="button" class="qf-totop" data-to-top aria-label={t.toTop} tabindex={-1}>
          <svg class="qf-icon qf-icon--md" aria-hidden="true">
            <use href="#qf-i-chevron-up" />
          </svg>
        </button>
        {props.tree !== undefined ? (
          <BrowseDrawer
            nodes={props.tree}
            href={href}
            t={t}
            currentSlug={props.currentSlug}
            openPaths={props.openPaths}
          />
        ) : null}
        {props.aside}
      </body>
    </html>
  );
}

function NavLink(props: { href: string; current: boolean; children?: Child }) {
  return (
    <a class="qf-navbar__link" href={props.href} aria-current={props.current ? "page" : undefined}>
      {props.children}
    </a>
  );
}

function BrowseToggle(props: { t: Messages }) {
  return (
    <button
      type="button"
      class="qf-btn qf-btn--ghost qf-btn--icon"
      data-tree-toggle
      aria-label={props.t.browseFiles}
      aria-expanded="false"
    >
      <svg class="qf-icon qf-icon--sm" aria-hidden="true">
        <use href="#qf-i-folder" />
      </svg>
    </button>
  );
}

function TocToggle(props: { t: Messages }) {
  return (
    <button
      type="button"
      class="qf-btn qf-btn--ghost qf-btn--icon"
      data-toc-toggle
      aria-label={props.t.onThisPage}
      aria-expanded="false"
    >
      <svg class="qf-icon qf-icon--sm" aria-hidden="true">
        <use href="#qf-i-hash" />
      </svg>
    </button>
  );
}

function BrandSelect(props: { t: Messages }) {
  return (
    <span class="qf-select">
      <select data-brand-select aria-label={props.t.brandColor}>
        {BRANDS.map((brand) => (
          <option value={brand.value}>{brand.label}</option>
        ))}
      </select>
    </span>
  );
}

/** One icon for the current theme; it opens dark, light, and device. */
function ThemeMenu(props: { t: Messages }) {
  const { t } = props;
  return (
    <div class="qf-theme-menu" data-theme-menu>
      <button
        type="button"
        class="qf-btn qf-btn--ghost qf-btn--icon qf-theme-menu__button"
        aria-haspopup="menu"
        aria-expanded="false"
        aria-label={t.theme}
      >
        <svg class="qf-theme-menu__icon" viewBox="0 0 24 24" aria-hidden="true">
          <mask id="qf-theme-cut">
            <rect width="24" height="24" fill="white" />
            <circle class="qf-theme-menu__cut" cx="15" cy="9" r="6.2" fill="black" />
          </mask>
          <circle
            class="qf-theme-menu__disc"
            cx="12.35"
            cy="11.65"
            r="8.9"
            mask="url(#qf-theme-cut)"
          />
          <path
            class="qf-theme-menu__rays"
            d="M12 2.4v1.8M12 19.8v1.8M2.4 12h1.8M19.8 12h1.8M5.2 5.2l1.3 1.3M17.5 17.5l1.3 1.3M5.2 18.8l1.3-1.3M17.5 6.5l1.3-1.3"
          />
          <g class="qf-theme-menu__half">
            <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.9" />
            <path d="M12 4a8 8 0 0 1 0 16z" />
          </g>
        </svg>
      </button>
      <div class="qf-menu qf-theme-menu__list" role="menu" aria-label={t.theme} hidden>
        <ThemeItem value="dark" label={t.themeDark}>
          <use href="#qf-i-moon" />
        </ThemeItem>
        <ThemeItem value="light" label={t.themeLight}>
          <use href="#qf-i-sun" />
        </ThemeItem>
        <ThemeItem value="system" label={t.themeSystem}>
          {/* qf-i-contrast, which the vendored sprite does not have yet. */}
          <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" />
          <path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" />
        </ThemeItem>
      </div>
    </div>
  );
}

function ThemeItem(props: { value: string; label: string; children?: Child }) {
  return (
    <button
      type="button"
      class="qf-menu__item"
      role="menuitemradio"
      aria-checked="false"
      tabindex={-1}
      value={props.value}
    >
      <svg class="qf-icon" viewBox="0 0 24 24" aria-hidden="true">
        {props.children}
      </svg>
      <span>{props.label}</span>
    </button>
  );
}

/** Consistent date presentation across pages (ISO date, locale-neutral). */
export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
