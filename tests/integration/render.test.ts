import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { createServer, type QufoxServer } from "../../src/boot.js";
import { resolveConfig } from "../../src/config/load.js";
import type { QufoxUserConfig } from "../../src/config/schema.js";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

async function serveFixture(overrides?: QufoxUserConfig): Promise<QufoxServer> {
  const config = await resolveConfig({
    cwd: repoRoot,
    mode: "serve",
    contentDir: "fixtures/vault",
    env: {},
    overrides,
  });
  return createServer(config, { watch: false });
}

let site: QufoxServer;

beforeAll(async () => {
  site = await serveFixture();
});

describe("home page", () => {
  it("serves the blog feed with qf components", async () => {
    const response = await site.app.request("/");
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('class="qf-app-shell"');
    expect(html).toContain('class="qf-navbar"');
    expect(html).toContain('<article class="qf-story"><');
    expect(html).toContain("Hello World");
    expect(html).not.toContain("Draft Note");
  });

  it("starts in dark and offers dark, light, and device themes", async () => {
    const html = await (await site.app.request("/")).text();
    expect(html).toContain('t="dark";r.dataset.themeChoice=t;');
    expect(html).toContain("r.dataset.theme=r.style.colorScheme=t;");
    expect(html).toContain('popovertarget="docs:theme"');
    expect(html).toContain('class="qf-skip-link"');
    expect(html).toContain('class="qf-select" data-brand-select');
    expect(html).not.toContain("assets/design/tokens.css");
    const items = html.matchAll(/<button[^>]*role="menuitemradio"[^>]*value="(\w+)"/g);
    expect([...items].map((m) => m[1])).toEqual(["dark", "light", "system"]);
  });

  it("stamps generator and design-system versions", async () => {
    const html = await (await site.app.request("/")).text();
    expect(html).toMatch(/<meta name="generator" content="qufox-docs \d/);
    expect(html).toMatch(/<meta name="qufox-design-version" content="1\.\d+\.\d+(?:-beta\.\d+)?"/);
  });

  it("inlines the icon sprite so <use> references resolve", async () => {
    const html = await (await site.app.request("/")).text();
    expect(html).toContain('<symbol id="qf-i-moon"');
    expect(html).toContain('<symbol id="qf-i-sun"');
  });
});

describe("live reload toggle", () => {
  it("injects the live-reload client by default in serve mode", async () => {
    const server = await serveFixture();
    const html = await (await server.app.request("/")).text();
    expect(html).toContain("livereload.js");
  });

  it("omits the client and the SSE hub when disabled, but still watches", async () => {
    const config = await resolveConfig({
      cwd: repoRoot,
      mode: "serve",
      contentDir: "fixtures/vault",
      env: {},
      overrides: { server: { liveReload: false } },
    });
    const server = await createServer(config, { watch: true });
    try {
      const html = await (await server.app.request("/")).text();
      expect(html).not.toContain("livereload.js");
      expect(server.livereload).toBeUndefined();
      expect(server.watcher).toBeDefined(); // content still re-renders on change
      expect((await server.app.request("/__qufox/events")).status).toBe(404);
    } finally {
      await server.close();
    }
  });
});

describe("post pages", () => {
  it("renders a note inside qf-prose with highlighted code", async () => {
    const response = await site.app.request("/guides/setup");
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain("qf-prose");
    expect(html).toContain("shiki");
    expect(html).toContain("<title>Setup · vault</title>");
  });

  it("does not repeat the title as a body h1", async () => {
    const html = await (await site.app.request("/guides/setup")).text();
    const h1Count = html.match(/<h1/g)?.length ?? 0;
    expect(h1Count).toBe(1);
  });

  it("serves unicode slugs", async () => {
    const response = await site.app.request(
      `/${encodeURIComponent("한글")}/${encodeURIComponent("소개")}`,
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("소개");
  });

  it("returns 304 when the etag matches", async () => {
    const first = await site.app.request("/guides/setup");
    const etag = first.headers.get("etag");
    expect(etag).toBeTruthy();
    const second = await site.app.request("/guides/setup", {
      headers: { "if-none-match": etag ?? "" },
    });
    expect(second.status).toBe(304);
  });

  it("sends pages again after a restart, so upgrades reach returning readers", async () => {
    const restarted = await serveFixture();
    for (const path of ["/", "/guides/setup"]) {
      const etag = (await site.app.request(path)).headers.get("etag") ?? "";
      const again = await restarted.app.request(path, { headers: { "if-none-match": etag } });
      expect(again.status).toBe(200);
    }
  });

  it("hides drafts and hidden folders", async () => {
    expect((await site.app.request("/drafts-note")).status).toBe(404);
    expect((await site.app.request("/_private/secret")).status).toBe(404);
  });

  it("renders a styled 404 page", async () => {
    const response = await site.app.request("/no/such/page");
    expect(response.status).toBe(404);
    expect(await response.text()).toContain("qf-empty-state");
  });
});

describe("asset routes", () => {
  it("serves the vendored design system", async () => {
    const response = await site.app.request("/assets/design/core.css");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/css");
    expect(response.headers.get("cache-control")).toContain("immutable");
  });

  it("serves and references the vendored content stylesheet", async () => {
    const response = await site.app.request("/assets/design/content.css");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/css");

    const html = await (await site.app.request("/")).text();
    expect(html).toContain("assets/design/content.css");
  });

  it("revalidates imported modules even if the browser has an older copy", async () => {
    for (const name of ["overlays", "shared"]) {
      const response = await site.app.request(`/assets/design/js/${name}.js`);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("javascript");
      expect(response.headers.get("cache-control")).toBe("no-cache");
    }
  });

  it("serves the engine stylesheet", async () => {
    const response = await site.app.request("/assets/app/engine.css");
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("shiki");
  });

  it("serves vault attachments but never markdown sources", async () => {
    const image = await site.app.request("/assets/vault/attachments/fox.png");
    expect(image.status).toBe(200);
    expect(image.headers.get("content-type")).toBe("image/png");

    expect((await site.app.request("/assets/vault/hello-world.md")).status).toBe(404);
    expect((await site.app.request("/assets/vault/_private/secret.md")).status).toBe(404);
    expect((await site.app.request("/assets/vault/../package.json")).status).toBe(404);
  });
});

describe("tag, archive, and pagination routes", () => {
  it("lists all tags with counts", async () => {
    const html = await (await site.app.request("/tags")).text();
    expect(html).toContain('class="qf-tag"');
    expect(html).toContain('href="/tags/intro"');
    expect(html).toContain("qf-tag__count");
  });

  it("shows posts for a tag", async () => {
    const response = await site.app.request("/tags/intro");
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain("#intro");
    expect(html).toContain("Hello World");
  });

  it("serves unicode and nested tags", async () => {
    const korean = await site.app.request(`/tags/${encodeURIComponent("한글태그")}`);
    expect(korean.status).toBe(200);
    expect(await korean.text()).toContain("소개");
  });

  it("404s on an unknown tag", async () => {
    expect((await site.app.request("/tags/nonexistent")).status).toBe(404);
  });

  it("groups the archive by year", async () => {
    const html = await (await site.app.request("/archive")).text();
    expect(html).toContain("qf-list");
    expect(html).toContain("2026");
    expect(html).toContain("Hello World");
  });

  it("browses the vault as a folder tree", async () => {
    const response = await site.app.request("/browse");
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain("data-docs-tree");
    expect(html).toContain('href="/guides/setup"'); // note leaf
    expect(html).toContain(">guides<"); // folder row
    expect(html).toContain(">advanced<"); // nested folder
    expect(html).not.toContain("Draft Note"); // unpublished stay out
    expect(html).not.toContain("secret");
  });

  it("opens the browse drawer on every page, revealing the current note", async () => {
    const html = await (await site.app.request("/guides/advanced/deep-dive")).text();
    expect(html).toContain("data-tree-toggle");
    expect(html).toMatch(/<dialog[^>]+data-tree-panel/);
    expect(html).toContain('aria-controls="docs:tree"');
    expect(html).toMatch(/<details data-docs-folder[^>]* open[^>]*>[\s\S]*?>guides</);
    expect(html).toMatch(/href="\/guides\/advanced\/deep-dive"[^>]*aria-current="page"/);
  });

  it("redirects /page/1 to the home root", async () => {
    const response = await site.app.request("/page/1");
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("/");
  });

  it("paginates the home feed when a page size is set", async () => {
    const paged = await serveFixture({ feed: { pageSize: 2 } });
    const first = await (await paged.app.request("/")).text();
    expect(first).toContain("qf-pagination");
    expect(first).toContain('href="/page/2"');

    const second = await paged.app.request("/page/2");
    expect(second.status).toBe(200);
    expect(await second.text()).toContain("qf-pagination__item");

    // Only a handful of published posts exist, so a far page is out of range.
    expect((await paged.app.request("/page/99")).status).toBe(404);
  });
});
