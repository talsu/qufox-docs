import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { createServer } from "../../src/boot.js";
import { resolveConfig } from "../../src/config/load.js";
import { exportSite } from "../../src/export/build.js";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

async function fixture() {
  const cwd = mkdtempSync(join(tmpdir(), "qufox-attachments-"));
  dirs.push(cwd);
  const vault = join(cwd, "vault");
  const outDir = join(cwd, "out");
  mkdirSync(vault);
  const config = await resolveConfig({
    cwd,
    mode: "build",
    contentDir: vault,
    overrides: { build: { outDir }, publish: { mode: "opt-in", exclude: ["omit/**"] } },
    env: {},
  });
  return { cwd, vault, outDir, config };
}

async function checkPublication(
  { vault, outDir, config }: Awaited<ReturnType<typeof fixture>>,
  allowed: string,
  denied: string[],
) {
  const publicUrl = `/assets/vault/${encodeURI(allowed)}?v=1#preview`;
  const refs = [publicUrl, ...denied.map((path) => `/assets/vault/${encodeURI(path)}`)];
  writeFileSync(
    join(vault, "post.md"),
    `---\npublish: true\n---\n${refs.map((url) => `<img src="${url}">`).join("\n")}`,
  );

  const server = await createServer({ ...config, mode: "serve" }, { watch: false });
  try {
    for (const url of refs) {
      const response = await server.app.request(url);
      expect(response.status, url).toBe(url === publicUrl ? 200 : 404);
    }
  } finally {
    await server.close();
  }
  const result = await exportSite(config);
  const assets = join(outDir, "assets/vault");
  expect(lstatSync(join(assets, allowed)).isFile()).toBe(true);
  expect(readFileSync(join(assets, allowed), "utf8")).toBe("public");
  for (const path of denied) expect(existsSync(join(assets, path)), path).toBe(false);
  expect(result.attachments).toBe(1);
}

it("applies the live attachment policy to references in exported HTML", async () => {
  const site = await fixture();
  const denied = ["_hidden/file.png", "images/.file.png", "omit/file.png", "source.MD"];
  const allowed = "images/한글 사진.png";
  for (const dir of ["_hidden", "images", "omit", "empty"]) mkdirSync(join(site.vault, dir));
  for (const path of denied) writeFileSync(join(site.vault, path), "not public");
  writeFileSync(join(site.vault, allowed), "public");
  await checkPublication(site, allowed, [...denied, "empty", "missing.png"]);
});

it("copies complete image URLs, not paths in text, code or unrelated attributes", async () => {
  const { config, outDir, vault } = await fixture();
  const image = "한글 사진(1).png";
  const ignored = ["한글 사진(1", "text.png", "code.png", "alt.png", "data.png"];
  for (const name of [image, ...ignored]) writeFileSync(join(vault, name), name);
  writeFileSync(
    join(vault, "post.md"),
    [
      "---\npublish: true\n---",
      "Example: /assets/vault/text.png",
      '`<img src="/assets/vault/code.png">`',
      `<img src="/assets/vault/${encodeURI(image)}?v=1#preview" alt="/assets/vault/alt.png" data-src="/assets/vault/data.png">`,
    ].join("\n\n"),
  );

  const result = await exportSite(config);
  const assets = join(outDir, "assets/vault");
  expect(existsSync(join(assets, image))).toBe(true);
  for (const name of ignored) expect(existsSync(join(assets, name)), name).toBe(false);
  expect(result.attachments).toBe(1);
});

it("does not assume a public origin when site.url is unset", async () => {
  const { config, outDir, vault } = await fixture();
  writeFileSync(join(vault, "same.png"), "local");
  writeFileSync(
    join(vault, "post.md"),
    [
      "---\npublish: true\n---",
      "![external](https://site.invalid/assets/vault/same.png)",
      '<img src="/&#9;/site.invalid/assets/vault/same.png">',
      '<img src="&#31;//site.invalid/assets/vault/same.png">',
    ].join("\n\n"),
  );
  const result = await exportSite(config);
  expect(existsSync(join(outDir, "assets/vault/same.png"))).toBe(false);
  expect(result.attachments).toBe(0);
});

it("does not treat an explicit base as the local origin when site.url is unset", async () => {
  const { config, outDir, vault } = await fixture();
  writeFileSync(join(vault, "same.png"), "local");
  writeFileSync(
    join(vault, "post.md"),
    '---\npublish: true\n---\n\n<base href="&#31;//site.invalid/">\n\n<img src="/assets/vault/same.png">',
  );
  const result = await exportSite(config);
  expect(existsSync(join(outDir, "assets/vault/same.png"))).toBe(false);
  expect(result.attachments).toBe(0);
});

it("exports img and source srcset candidates through the same publication gate", async () => {
  const { config, outDir, vault } = await fixture();
  config.build.basePath = "/blog/";
  const included = ["small.png", "wide,2.png", "큰 사진(2).png", "normal.png"];
  const ignored = ["external.png", "other.png", "data.png", "_hidden.png", "note.md", "same.png"];
  for (const name of [...included, ...ignored]) writeFileSync(join(vault, name), name);
  writeFileSync(
    join(vault, "post.md"),
    [
      "---\npublish: true\n---",
      '<picture><source srcset="/blog/assets/vault/small.png 320w, ../assets/vault/wide,2.png?v=1 1280w">',
      '<img srcset="/blog/assets/vault/normal.png, /blog/assets/vault/큰%20사진(2).png#preview 2x"></picture>',
      '<img srcset="https://outside.example/blog/assets/vault/external.png 1x, /assets/vault/other.png 2x">',
      '<img srcset="data:text/plain,/blog/assets/vault/data.png 1x, &#31;//site.invalid/blog/assets/vault/same.png 2x">',
      '<img srcset="/blog/assets/vault/_hidden.png 1x, /blog/assets/vault/note.md 2x">',
    ].join("\n"),
  );
  const result = await exportSite(config);
  const assets = join(outDir, "assets/vault");
  for (const name of included) expect(existsSync(join(assets, name)), name).toBe(true);
  for (const name of ignored) expect(existsSync(join(assets, name)), name).toBe(false);
  expect(result.attachments).toBe(included.length);
});

it("resolves links and media against the exported page under the configured origin and base", async () => {
  const { config, outDir, vault } = await fixture();
  config.site.url = "https://docs.example";
  config.build.basePath = "/blog/";
  config.site.favicon = "icon.svg";
  const included = ["icon.svg", "image.png", "link.pdf", "relative.pdf", "poster.png", "clip.mp4"];
  const ignored = ["external.png", "cdn.png", "root.png", "other.png", "nested.pdf", "query.png"];
  for (const name of [...included, ...ignored]) writeFileSync(join(vault, name), name);
  mkdirSync(join(vault, "guides"));
  writeFileSync(
    join(vault, "guides/post.md"),
    [
      "---\npublish: true\n---",
      "![local](image.png)",
      "[internal](https://docs.example/blog/assets/vault/link.pdf?dl=1#page=2)",
      "[relative](../../assets/vault/relative.pdf)",
      '<video poster="/blog/assets/vault/poster.png"><source src="clip.mp4"></video>',
      "![external](https://outside.example/blog/assets/vault/external.png)",
      '<img src="//cdn.example/blog/assets/vault/cdn.png">',
      '<img src="/assets/vault/root.png">',
      '<img src="/other/blog/assets/vault/other.png">',
      "[wrong directory](../assets/vault/nested.pdf)",
      "[query](/blog/search?img=/blog/assets/vault/query.png)",
    ].join("\n\n"),
  );

  const result = await exportSite(config);
  const assets = join(outDir, "assets/vault");
  for (const name of included) expect(existsSync(join(assets, name)), name).toBe(true);
  for (const name of ignored) expect(existsSync(join(assets, name)), name).toBe(false);
  expect(result.attachments).toBe(included.length);
});

it("does not copy local files for URLs resolved against an external document base", async () => {
  const { config, vault } = await fixture();
  config.site.url = "https://docs.example";
  writeFileSync(join(vault, "same.png"), "local");
  writeFileSync(
    join(vault, "post.md"),
    [
      "---\npublish: true\n---",
      '<base href="https://outside.example/">',
      '<img src="/assets/vault/same.png">',
    ].join("\n\n"),
  );
  expect((await exportSite(config)).attachments).toBe(0);
});

it("refuses to clear an output directory that resolves to the vault", async () => {
  const { config, outDir, vault } = await fixture();
  symlinkSync(vault, outDir, "dir");
  await expect(exportSite(config)).rejects.toThrow(/refusing to build/i);
});

it.each(["/old/../legacy", "/C:legacy", "/old%5Clegacy", "/old/NUL.txt", "/old/legacy."])(
  "rejects non-portable output paths for redirect pages: %s",
  async (from) => {
    const { config } = await fixture();
    config.redirects.push({ from, to: "/" });
    await expect(exportSite(config)).rejects.toThrow(/unsafe output path/i);
  },
);

it("checks both the alias and the canonical target under a linked vault root", async () => {
  const site = await fixture();
  const { cwd, vault, config } = site;
  const sibling = join(cwd, "vault-other");
  mkdirSync(sibling);
  mkdirSync(join(vault, "omit"));
  writeFileSync(join(sibling, "file.png"), "other");
  writeFileSync(join(vault, "photo.png"), "public");
  symlinkSync(join(vault, "photo.png"), join(vault, "alias.png"), "file");
  symlinkSync(sibling, join(vault, "linked"), "dir");
  const aliases = { "hidden.png": "_file.png", "excluded.png": "omit/a.png", "note.png": "a.md" };
  for (const [alias, target] of Object.entries(aliases)) {
    writeFileSync(join(vault, target), "not public");
    symlinkSync(join(vault, target), join(vault, alias), "file");
  }
  config.contentDirAbs = join(cwd, "vault-link");
  symlinkSync(vault, config.contentDirAbs, "dir");
  await checkPublication(site, "alias.png", ["linked/file.png", ...Object.keys(aliases)]);
});
