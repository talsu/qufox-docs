import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveConfig } from "../../src/config/load.js";
import type { QufoxUserConfig } from "../../src/config/schema.js";
import { type BuildResult, exportSite } from "../../src/export/build.js";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));
const dirs: string[] = [];

async function build(overrides: QufoxUserConfig): Promise<{ outDir: string; result: BuildResult }> {
  const outDir = realpathSync(mkdtempSync(join(tmpdir(), "qufox-build-")));
  dirs.push(outDir);
  const config = await resolveConfig({
    cwd: repoRoot,
    mode: "build",
    contentDir: "fixtures/vault",
    overrides: { ...overrides, build: { ...overrides.build, outDir } },
    env: {},
  });
  const result = await exportSite(config);
  return { outDir, result };
}

afterAll(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("static export", () => {
  let outDir: string;
  let result: BuildResult;

  beforeAll(async () => {
    ({ outDir, result } = await build({}));
  }, 30_000);

  it("writes the full route tree", () => {
    for (const file of [
      "index.html",
      "guides/setup/index.html",
      "tags/index.html",
      "tags/intro/index.html",
      "archive/index.html",
      "browse/index.html",
      "404.html",
    ]) {
      expect(existsSync(join(outDir, file)), file).toBe(true);
    }
  });

  it("writes unicode slugs as real directories", () => {
    expect(existsSync(join(outDir, "한글", "소개", "index.html"))).toBe(true);
  });

  it("copies referenced attachments and the design system", () => {
    expect(existsSync(join(outDir, "assets/vault/attachments/fox.png"))).toBe(true);
    expect(existsSync(join(outDir, "assets/design/core.css"))).toBe(true);
    expect(existsSync(join(outDir, "assets/fonts/GeistMono-wght.latin.woff2"))).toBe(true);
    expect(existsSync(join(outDir, "assets/design/js/overlays.js"))).toBe(true);
    expect(existsSync(join(outDir, "assets/app/theme.js"))).toBe(true);
  });

  it("never references the live-reload script", () => {
    const html = readFileSync(join(outDir, "index.html"), "utf8");
    expect(html).not.toContain("livereload.js");
  });

  it("does not publish drafts or hidden notes", () => {
    expect(existsSync(join(outDir, "drafts-note/index.html"))).toBe(false);
    expect(existsSync(join(outDir, "_private/secret/index.html"))).toBe(false);
  });

  it("reports pages, attachments, and the missing site.url warning", () => {
    expect(result.pages).toBeGreaterThan(5);
    expect(result.attachments).toBe(1);
    expect(result.warnings.some((w) => w.includes("site.url"))).toBe(true);
  });
});

describe("static export with a base path", () => {
  it("prefixes every internal link and asset with the base path", async () => {
    const { outDir } = await build({ build: { basePath: "/blog/" } });
    const html = readFileSync(join(outDir, "index.html"), "utf8");
    expect(html).toContain('content="/blog/"');
    expect(html).toContain('href="/blog/assets/design/core.css');
    expect(html).toContain('href="/blog/archive"');
    expect(html).not.toMatch(/href="\/(guides|tags|archive)\//);
  });
});

describe("static export of feeds and redirects", () => {
  it("writes robots.txt and redirect stubs, and reports what a static host cannot do", async () => {
    const { outDir, result } = await build({});
    expect(readFileSync(join(outDir, "robots.txt"), "utf8")).toContain("Allow: /");
    expect(existsSync(join(outDir, "feed.xml"))).toBe(false);
    const stub = readFileSync(join(outDir, "2026/06/old-aliased/index.html"), "utf8");
    expect(stub).toContain('http-equiv="refresh" content="0; url=/aliased"');
    expect(result.warnings.some((w) => w.includes("query string"))).toBe(true);
  });

  it("writes the feed and sitemap when site.url is set", async () => {
    const { outDir, result } = await build({
      site: { url: "https://example.com" },
      build: { basePath: "/blog/" },
    });
    const feed = readFileSync(join(outDir, "feed.xml"), "utf8");
    expect(feed).toContain("<link>https://example.com/blog/hello-world</link>");
    expect(readFileSync(join(outDir, "sitemap.xml"), "utf8")).toContain(
      "<loc>https://example.com/blog/</loc>",
    );
    expect(result.warnings.some((w) => w.includes("site.url"))).toBe(false);
  });
});
