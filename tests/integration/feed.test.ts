import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createServer, type QufoxServer } from "../../src/boot.js";
import { resolveConfig } from "../../src/config/load.js";
import type { QufoxUserConfig } from "../../src/config/schema.js";

async function fixture(overrides?: QufoxUserConfig) {
  const config = await resolveConfig({
    cwd: fileURLToPath(new URL("../..", import.meta.url)),
    mode: "serve",
    contentDir: "fixtures/vault",
    env: {},
    overrides,
  });
  return createServer(config, { watch: false });
}

let site: QufoxServer;
beforeAll(async () => {
  site = await fixture({ site: { url: "https://example.org" } });
});
afterAll(async () => site.close());

async function main(path: string, server = site, status = 200) {
  const response = await server.app.request(path);
  expect(response.status).toBe(status);
  const html = await response.text();
  const body = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
  expect(body).toBeDefined();
  return body ?? "";
}

it("lists posts in order with a full-story title link and independently linked tags", async () => {
  const home = await main("/");
  const stories = home.match(/<ol class="qf-story-group">([\s\S]*?)<\/ol>/)?.[1] ?? "";
  const entries = stories.split('<li><article class="qf-story">').slice(1);
  const slugs = entries.map((entry) => {
    const path = entry.match(/<h2 class="qf-story__title"><a href="\/([^"]+)"/)?.[1];
    return decodeURIComponent(path ?? "");
  });
  expect(slugs).toEqual(site.index.posts);
  const media = entries.find((entry) => entry.includes('href="/media-note"'));
  expect(media).toContain(
    '<img class="qf-story__media" src="/assets/vault/attachments/fox.png" alt="" loading="lazy"',
  );
  expect(media).toContain('<p class="qf-story__summary qf-text--clamp-long">Media demo</p>');
  for (const html of [stories, await main("/tags/intro")]) {
    expect(html).toContain(
      '<div class="qf-story__body"><div class="qf-story__meta"><time datetime="2026-07-01T00:00:00.000Z">2026-07-01</time></div><h2 class="qf-story__title"><a href="/hello-world">Hello World</a></h2>',
    );
    expect(html).toContain(
      '<div class="qf-cluster qf-cluster--tight"><a class="qf-tag" href="/tags/intro">#intro</a>',
    );
  }
});

it("links the home side column to tag counts and dated archive rows", async () => {
  const home = await main("/");
  expect(home).toContain('<div class="qf-two-col"><div class="qf-two-col__main qf-stack');
  const aside = home.match(/<aside class="qf-two-col__aside"[^>]*>([\s\S]*?)<\/aside>/)?.[1] ?? "";
  expect(aside).toContain(
    'href="/tags/intro">#intro <span class="qf-tag__count">1<span class="qf-visually-hidden"> post</span>',
  );
  expect(aside).toContain(
    '<span class="qf-list__text"><a class="qf-list__title" href="/archive#y2026" aria-describedby="year-count-2026">2026</a>',
  );
  expect(aside).toMatch(/id="year-count-2026">\d+<\/span>/);
  expect(aside).toContain('href="/feed.xml"');
  expect(aside).toContain('href="#qf-i-rss"');
  const archive = await main("/archive");
  expect(archive).toContain('id="y2026">2026</h2>');
  expect(archive).toContain(
    '<span class="qf-list__text"><a class="qf-list__title" href="/hello-world"',
  );
  expect(archive).toContain('<time datetime="2026-07-01T00:00:00.000Z">07-01</time>');
});

it("keeps the note path, date, backlinks and adjacent posts outside the article", async () => {
  const post = await main("/guides/setup");
  expect(post).toContain('<header class="qf-page-header"><div class="qf-page-header__text"><nav');
  const crumbs = post.match(/<ol class="qf-breadcrumb">(.*?)<\/ol>/)?.[1];
  expect(crumbs).toContain('<a class="qf-breadcrumb__item" href="/guides">Guides</a>');
  expect(crumbs).not.toContain('aria-hidden="true"');
  expect(post).toContain('<time datetime="2026-07-10T00:00:00.000Z">2026-07-10</time>');
  const [before, after] = post.split(/<article class="qf-prose">[\s\S]*?<\/article>/);
  expect(before).toContain('<a class="qf-tag" href="/tags/inline-tag">#inline-tag</a>');
  expect(after).toContain(
    '<span class="qf-list__text"><a class="qf-list__title" href="/hello-world">Hello World</a>',
  );
  expect(after).toContain('<a class="qf-pagination-group__link" href="/');
  expect(after).toContain('<span class="qf-pagination-group__label">← Older</span>');
  expect(after).toContain(
    '<a class="qf-pagination-group__link qf-pagination-group__link--next" href="/',
  );
  expect(after).toContain('<span class="qf-pagination-group__label">Newer →</span>');
  const deep = await main("/guides/advanced/deep-dive");
  expect(deep).toContain('<span class="qf-breadcrumb__item">advanced</span>');
});

it("keeps page arrows at both ends of the mobile page counter", async () => {
  const paged = await fixture({ feed: { pageSize: 1 } });
  try {
    const total = paged.index.posts.length;
    const second = await main("/page/2", paged);
    expect(second).toContain('href="/" aria-label="Previous"');
    expect(second).toContain('href="#qf-i-chevron-left"');
    expect(second).toContain('aria-current="page">2</span>');
    expect(second).toContain(`<li class="qf-pagination__status">2 / ${total}</li>`);
    expect(second).toContain('href="/page/3" aria-label="Next"');
    expect(second).toContain('href="#qf-i-chevron-right"');
    expect(await main("/", paged)).toContain('aria-disabled="true" aria-label="Previous"');
    expect(await main(`/page/${total}`, paged)).toContain('aria-disabled="true" aria-label="Next"');
    expect(await main("/tags/intro", paged)).not.toContain('class="qf-pagination"');
  } finally {
    await paged.close();
  }
});

it("groups list headings and descriptions in a single page header", async () => {
  for (const path of ["/", "/tags", "/tags/intro", "/browse", "/archive"]) {
    const html = await main(path);
    expect(html, path).toContain(
      '<header class="qf-page-header"><div class="qf-page-header__text"><h1 class="qf-page-header__title">',
    );
    if (path !== "/") expect(html, path).toContain('<p class="qf-page-header__desc">');
  }
});

it("shows empty states for unpublished collections and a home link on 404", async () => {
  const empty = await fixture({ publish: { mode: "opt-in" } });
  try {
    for (const path of ["/", "/archive", "/tags"]) {
      const html = await main(path, empty);
      expect(html, path).toContain('<h2 class="qf-empty-state__title">');
      expect(html, path).toContain('<p class="qf-empty-state__body">');
      expect(html, path).not.toContain('class="qf-story-group"');
      expect(html, path).not.toContain('class="qf-two-col__aside"');
    }
    const missing = await main("/no/such/page", empty, 404);
    expect(missing).toContain('<h1 class="qf-empty-state__title">Page not found</h1>');
    expect(missing).toContain('href="/">Back home</a>');
  } finally {
    await empty.close();
  }
});

it("continues long tag lists after the prose and keeps the feed count compact", async () => {
  const tagged = await fixture({ site: { locale: "ko" } });
  try {
    const note = tagged.index.notes.get("hello-world");
    if (!note) throw new Error("Missing hello-world fixture");
    note.tags.push("inline-tag", "한글태그", "guides", "guides/setup");
    const feed = await main("/tags/intro", tagged);
    expect(feed).toContain('<span class="qf-tag">+2</span>');
    const [header, below] = (await main("/hello-world", tagged)).split("</article>");
    expect(header).toContain('href="#all-tags">+1</a>');
    expect(header).not.toContain('href="/tags/guides/setup"');
    expect(below).toContain('id="all-tags"');
    expect(below).toContain('href="/tags/guides/setup">#guides/setup</a>');
    expect(below).toContain("← 이전 글");
    expect(below).toContain("다음 글 →");
  } finally {
    await tagged.close();
  }
});
