import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import type { MarkdownRenderer } from "../../src/markdown/pipeline.js";
import { indexFromFiles, makeRenderer, tempVault } from "../helpers/markdown.js";

const fixturesDir = fileURLToPath(new URL("../../fixtures/ofm", import.meta.url));
const fixtures = readdirSync(fixturesDir).filter((name) => name.endsWith(".md"));

let renderer: MarkdownRenderer;

beforeAll(async () => {
  renderer = await makeRenderer(indexFromFiles({}));
});

async function render(raw: string, relPath = "test.md"): Promise<string> {
  return (await renderer.render(raw, { relPath })).html;
}

/**
 * Collapse Shiki's per-token color hex values to a placeholder. The exact token
 * coloring depends on the syntax grammar and regex engine and varies slightly
 * across platforms; it is not part of the qf-* markup contract, so the snapshot
 * pins structure (spans, dual-theme variables) rather than the color values.
 */
function normalizeShiki(html: string): string {
  return html.replace(/--shiki-(light|dark)(-bg)?:#[0-9a-fA-F]{3,8}/g, "--shiki-$1$2:#COLOR");
}

describe("markdown pipeline snapshots (qf markup contract)", () => {
  it.each(fixtures)("%s", async (name) => {
    const raw = readFileSync(`${fixturesDir}/${name}`, "utf8");
    const { html } = await renderer.render(raw, { relPath: name });
    await expect(normalizeShiki(html)).toMatchFileSnapshot(
      `__snapshots__/ofm/${name.replace(/\.md$/, "")}.html`,
    );
  });
});

describe("markdown pipeline behavior", () => {
  it("closes emphasis before punctuation in CJK prose", async () => {
    const html = await render("수행**(연산)**속도와 *(컴퓨터)*의 기능");
    expect(html).toContain("<strong>(연산)</strong>속도");
    expect(html).toContain("<em>(컴퓨터)</em>의");
  });

  it("links an inline tag only when the index treats it as one", async () => {
    const files = { "c.md": "A real #topic here.\n\n*#asm*\n\n\\#include is escaped." };
    const scoped = await makeRenderer(indexFromFiles(files));
    const html = (await scoped.render(files["c.md"], { relPath: "c.md" })).html;
    expect(html).toContain('href="/tags/topic"');
    expect(html).not.toContain("/tags/asm");
    expect(html).not.toContain("/tags/include");
    expect(html).toContain("#include is escaped");
  });

  it("collects a table of contents from h2/h3 with duplicate-safe ids", async () => {
    const raw = readFileSync(`${fixturesDir}/headings.md`, "utf8");
    const { html, toc } = await renderer.render(raw, { relPath: "headings.md" });
    expect(html.match(/data-heading-anchor/g)).toHaveLength(4);
    expect(html).toMatch(/Section<a data-heading-anchor[^>]*href="#section-1">#<\/a>/);
    expect(toc).toEqual([
      { depth: 2, text: "Section", id: "section" },
      { depth: 3, text: "Sub section", id: "sub-section" },
      { depth: 2, text: "Section", id: "section-1" },
    ]);
  });

  it("labels scrollable tables and processes links and images inside cells", async () => {
    const html = await render(
      "| Name | Value |\n| --- | --- |\n| [Link](https://example.com) | ![fox](fox.png) |",
    );
    expect(html).toContain('<section class="qf-table-group"><div class="qf-table-group__scroll"');
    expect(html).toContain('tabindex="0" role="region" aria-label="Name, Value"');
    expect(html).toContain('<table class="qf-table"><thead><tr><th scope="col">Name</th>');
    expect(html).toContain('class="qf-link" target="_blank" rel="noopener noreferrer"');
    expect(html).toContain('loading="lazy" decoding="async"');
  });

  it("prefers a table's caption to the column names", async () => {
    const html = await render(
      "<table><caption>일정</caption><thead><tr><th>날짜</th></tr></thead></table>",
    );
    expect(html).toContain('aria-label="일정"');
  });

  it("announces external links without changing the heading text or internal links", async () => {
    const { html, toc } = await renderer.render(
      "## [Link](https://example.com)\n\n[Local](/docs)",
      { relPath: "x.md" },
    );
    expect(toc).toEqual([{ depth: 2, text: "Link", id: "link" }]);
    expect(html).toContain('class="qf-link" target="_blank" rel="noopener noreferrer"');
    expect(html).toContain('class="qf-visually-hidden" lang="en"> (opens in a new tab)</span>');
    expect(html).toContain('<a href="/docs">Local</a>');
  });

  it("does not leak frontmatter into the output", async () => {
    const html = await render("---\ntitle: Hidden\n---\n\nBody.");
    expect(html).not.toContain("Hidden");
    expect(html).toContain("Body.");
  });

  it("highlights known languages with dual-theme variables", async () => {
    const html = await render("```ts\nconst x = 1;\n```");
    expect(html).toContain("shiki");
    expect(html).toContain("--shiki-light");
    expect(html).toContain("--shiki-dark");
  });

  it("renders unknown languages as plaintext instead of failing", async () => {
    const html = await render("```definitely-not-a-language\nhello\n```");
    expect(html).toContain("hello");
  });

  it("strips %% comments and rewrites inline footnotes", async () => {
    const html = await render("Visible %%secretcomment%% text with a note^[side remark].");
    expect(html).not.toContain("secretcomment");
    expect(html).toContain("side remark");
    expect(html).toContain("fn-inline-1");
  });

  it("keeps %% inside code fences intact", async () => {
    const html = await render("```\nkeep %%this%% literal\n```");
    expect(html).toContain("%%this%%");
  });

  it("respects the breaks option", async () => {
    const withBreaks = await render("one\ntwo");
    expect(withBreaks).toContain("<br>");

    const strict = await makeRenderer(indexFromFiles({}), { breaks: false });
    const withoutBreaks = await strict.render("one\ntwo", { relPath: "test.md" });
    expect(withoutBreaks.html).not.toContain("<br>");
  });
});

describe("wikilinks and embeds (resolution)", () => {
  const vault = {
    "hello.md": "---\ntitle: Hello\n---\n\nHome.",
    "guides/setup.md": "# Setup\n\n## Install\n\nSteps.",
    "aliased.md": "---\naliases: [nickname]\n---\n\nAliased.",
  };

  let r: MarkdownRenderer;
  beforeAll(async () => {
    r = await makeRenderer(indexFromFiles(vault));
  });

  it("renders resolved wikilinks with the note title and Link styling", async () => {
    const html = (await r.render("Go to [[hello]] now.", { relPath: "x.md" })).html;
    expect(html).toContain('class="qf-link"');
    expect(html).toContain("data-wikilink");
    expect(html).toContain(">Hello<");
    expect(html).toContain('href="/hello"');
  });

  it("honors aliases in link text and target resolution", async () => {
    const html = (await r.render("[[hello|greeting]] and [[nickname]]", { relPath: "x.md" })).html;
    expect(html).toContain(">greeting<");
    expect(html).toContain('href="/aliased"');
  });

  it("resolves heading fragments to anchor ids", async () => {
    const html = (await r.render("[[guides/setup#Install]]", { relPath: "x.md" })).html;
    expect(html).toContain('href="/guides/setup#install"');
  });

  it("resolves markdown-style links with a .md extension and fragment", async () => {
    const html = (
      await r.render(
        "[to setup](guides/setup.md) and [install](guides/setup.md#Install) and [ext](https://x.com/a.md)",
        { relPath: "x.md" },
      )
    ).html;
    expect(html).toContain('href="/guides/setup"');
    expect(html).toContain('href="/guides/setup#install"');
    expect(html).toContain('href="https://x.com/a.md"'); // external links untouched
  });

  it("leaves relative links to non-notes untouched", async () => {
    const html = (await r.render("[pic](assets/photo.png)", { relPath: "x.md" })).html;
    expect(html).toContain('href="assets/photo.png"');
  });

  it("resolves relative markdown images to the vault asset route", async () => {
    const r = await makeRenderer(indexFromFiles(vault, ["home-network/img/fox.png"]));
    const html = (await r.render("![a fox](img/fox.png)", { relPath: "home-network/note.md" }))
      .html;
    expect(html).toContain('src="/assets/vault/home-network/img/fox.png"');
  });

  it("resolves relative html image sources to the vault asset route", async () => {
    const r = await makeRenderer(indexFromFiles(vault, ["home-network/img/fox.png"]));
    const html = (
      await r.render('<img src="img/fox.png" width="150">', { relPath: "home-network/note.md" })
    ).html;
    expect(html).toContain('src="/assets/vault/home-network/img/fox.png"');
    expect(html).toContain('width="150"'); // authored sizing preserved
  });

  it("resolves html media inside a table cell", async () => {
    const r = await makeRenderer(indexFromFiles(vault, ["home-network/img/fox.png"]));
    const html = (
      await r.render('| a |\n| --- |\n| <img src="img/fox.png"> |', {
        relPath: "home-network/note.md",
      })
    ).html;
    expect(html).toContain('src="/assets/vault/home-network/img/fox.png"');
  });

  it("resolves relative html video src and poster", async () => {
    const r = await makeRenderer(indexFromFiles(vault, ["assets/clip.mp4", "assets/thumb.png"]));
    const html = (
      await r.render('<video src="clip.mp4" poster="thumb.png"></video>', { relPath: "x.md" })
    ).html;
    expect(html).toContain('src="/assets/vault/assets/clip.mp4"');
    expect(html).toContain('poster="/assets/vault/assets/thumb.png"');
  });

  it("leaves external and unresolvable html image sources untouched", async () => {
    const r = await makeRenderer(indexFromFiles(vault, ["assets/fox.png"]));
    const html = (
      await r.render('<img src="https://x.com/a.png"> <img src="nope.png">', { relPath: "x.md" })
    ).html;
    expect(html).toContain('src="https://x.com/a.png"');
    expect(html).toContain('src="nope.png"');
  });

  it("leaves external and unresolvable markdown images untouched", async () => {
    const r = await makeRenderer(indexFromFiles(vault, ["assets/fox.png"]));
    const html = (
      await r.render("![ext](https://x.com/a.png) and ![missing](nope.png)", { relPath: "x.md" })
    ).html;
    expect(html).toContain('src="https://x.com/a.png"');
    expect(html).toContain('src="nope.png"');
  });

  it("applies an obsidian width x height hint from a markdown image alt", async () => {
    const r = await makeRenderer(indexFromFiles(vault, ["assets/fox.png"]));
    const html = (await r.render("![a fox|300x200](assets/fox.png)", { relPath: "x.md" })).html;
    expect(html).toContain('src="/assets/vault/assets/fox.png"');
    expect(html).toContain('width="300"');
    expect(html).toContain('height="200"');
    expect(html).toContain('alt="a fox"'); // size hint stripped from alt
  });

  it("applies a width-only hint to an external markdown image", async () => {
    const html = (await r.render("![logo|120](https://x.com/l.png)", { relPath: "x.md" })).html;
    expect(html).toContain('src="https://x.com/l.png"');
    expect(html).toContain('width="120"');
    expect(html).not.toContain("height=");
    expect(html).toContain('alt="logo"');
  });

  it("keeps a non-numeric pipe suffix as alt text", async () => {
    const html = (await r.render("![see|the notes](https://x.com/a.png)", { relPath: "x.md" }))
      .html;
    expect(html).toContain('alt="see|the notes"');
    expect(html).not.toContain("width=");
  });

  it("marks unresolved links distinctly with no href", async () => {
    const html = (await r.render("[[does-not-exist]]", { relPath: "x.md" })).html;
    expect(html).toContain('class="qf-link"');
    expect(html).toContain('role="link"');
    expect(html).toContain('aria-disabled="true"');
    expect(html).not.toContain("href=");
  });

  it("renders media embeds as sized images", async () => {
    const r = await makeRenderer(indexFromFiles(vault, ["assets/fox.png"]));
    const html = (await r.render("![[fox.png|300x200]]", { relPath: "x.md" })).html;
    expect(html).toContain('src="/assets/vault/assets/fox.png"');
    expect(html).toContain('width="300"');
    expect(html).toContain('height="200"');
    expect(html).toContain('loading="lazy"');
  });
});

describe("note transclusion (real files)", () => {
  it("transcludes a standalone note into an embed with a linked source", async () => {
    const { renderer, relPath } = await tempVault({
      "note.md": "Intro.\n\n![[hello]]\n",
      "hello.md": "---\ntitle: Hello\n---\n\nEmbedded home body.",
    });
    const html = (await renderer.render("Intro.\n\n![[hello]]\n", { relPath })).html;
    expect(html).toMatch(/<article class="qf-embed">\s*<div class="qf-embed__body">/);
    expect(html).toContain(
      '<p class="qf-embed__source"><a href="/hello" class="qf-link">hello</a></p>',
    );
    expect(html).toMatch(
      /<blockquote class="qf-embed__quote">\s*<p>Embedded home body\.<\/p>\s*<\/blockquote>/,
    );
  });

  it("keeps a transcluded section's callout, links and boundaries", async () => {
    const { renderer, relPath } = await tempVault({
      "note.md": "![[guide#Start]]",
      "guide.md": "## Start\n\n> [!done] Ready\n> [[note|Back]]\n\n## Next\n\nOutside.",
    });
    const html = (await renderer.render("![[guide#Start]]", { relPath })).html;
    expect(html).toMatch(
      /qf-embed__quote.*qf-notice--ok.*Ready.*href="\/note".*>Back<.*<\/blockquote>/s,
    );
    expect(html).not.toContain("Outside.");
  });

  it("does not parse a literal marker in an embedded paragraph as a callout", async () => {
    const { renderer, relPath } = await tempVault({
      "note.md": "![[guide]]",
      "guide.md": "[!warning] Not a blockquote",
    });
    const html = (await renderer.render("![[guide]]", { relPath })).html;
    expect(html).toContain('class="qf-embed__quote"');
    expect(html).toContain("[!warning] Not a blockquote");
    expect(html).not.toContain("qf-notice");
  });

  it("terminates on transclusion cycles instead of hanging", async () => {
    const { renderer } = await tempVault({
      "cycle-a.md": "![[cycle-b]]\n",
      "cycle-b.md": "![[cycle-a]]\n",
    });
    const html = (await renderer.render("![[cycle-b]]\n", { relPath: "cycle-a.md" })).html;
    expect(html.match(/class="qf-embed"/g)).toHaveLength(2);
    expect(html).toContain("data-wikilink");
  });
});

describe("block ids", () => {
  it("turns trailing ^id markers into element ids", async () => {
    const html = await render("A quotable line. ^quote-1");
    expect(html).toContain('id="block-quote-1"');
    expect(html).not.toContain("^quote-1");
  });
});

describe("callouts", () => {
  it("keeps the Obsidian icon, title, and body in a notice", async () => {
    const html = await render("> [!tip] Fast path\n> Body.");
    expect(html).toContain(
      '<span class="qf-notice__icon"><svg class="qf-icon" aria-hidden="true">',
    );
    expect(html).toContain('href="#qf-i-sparkle"');
    expect(html).toContain(
      '<div class="qf-notice__body"><p class="qf-notice__title">Fast path</p>',
    );
    expect(html).toContain("Body.</p>");
  });

  it.each([
    ["note", "edit", "info", []],
    ["abstract", "clipboard", "ok", ["summary", "tldr"]],
    ["info", "info", "info", []],
    ["todo", "check", "info", []],
    ["tip", "sparkle", "ok", ["hint", "important"]],
    ["success", "check-double", "ok", ["check", "done"]],
    ["question", "help", "warn", ["help", "faq"]],
    ["warning", "alert", "warn", ["caution", "attention"]],
    ["failure", "x-circle", "danger", ["fail", "missing"]],
    ["danger", "alert", "danger", ["error"]],
    ["bug", "bug", "danger", []],
    ["example", "file-text", "accent", []],
    ["quote", "quote", "muted", ["cite"]],
  ] as const)(
    "preserves the %s icon and colour for its aliases too",
    async (type, icon, tone, aliases) => {
      for (const keyword of [type, ...aliases]) {
        const html = await render(`> [!${keyword.toUpperCase()}]\n> A message.`);
        expect(html).toContain(`href="#qf-i-${icon}"`);
        expect(html).toContain(`>${type.charAt(0).toUpperCase() + type.slice(1)}<`);
        expect(html).toContain("A message.");
        if (type === "quote") {
          expect(html).toContain("<blockquote>");
        } else if (type === "example") {
          expect(html).toContain('class="qf-notice"');
          expect(html).toContain('color="var(--text-accent)"');
        } else {
          expect(html).toContain(`class="qf-notice qf-notice--${tone}"`);
        }
        const folded = await render(`> [!${keyword}]- Title\n> Body.`);
        expect(folded).toContain(`color="var(--text-${tone})"`);
        expect(folded).toContain(`href="#qf-i-${icon}"`);
      }
    },
  );

  it("renders foldable callouts as native accordion items", async () => {
    const collapsed = await render("> [!note]- Collapsed\n> Body.");
    expect(collapsed).toContain('<div class="qf-accordion"><details class="qf-accordion__item">');
    expect(collapsed).toContain('<summary class="qf-accordion__trigger">');
    expect(collapsed).toContain('Collapsed</summary><div class="qf-accordion__panel">');
    expect(collapsed).toContain("Body.");
    expect(collapsed).not.toMatch(/<details[^>]*\bopen\b/);

    const expanded = await render("> [!note]+ Expanded\n> Body.");
    expect(expanded).toMatch(/<details[^>]*\bopen\b/);
  });

  it("falls back to note for unknown types, including object keys", async () => {
    for (const type of ["nonsense", "constructor"]) {
      const html = await render(`> [!${type}]\n> Body.`);
      expect(html).toContain("qf-notice--info");
      expect(html).toContain('href="#qf-i-edit"');
      expect(html).toContain(">Note<");
    }
  });

  it("nests a notice inside a foldable callout without losing either body", async () => {
    const html = await render("> [!note]+ Outer\n> Before.\n>\n> > [!error] Inner\n> > Nested.");
    expect(html).toMatch(
      /Outer<\/summary>.*Before\..*qf-notice--danger.*Inner.*Nested\..*<\/details>/s,
    );
  });
});

describe("marks, tags, and unsupported blocks", () => {
  it("renders ==highlights== as mark elements", async () => {
    const html = await render("A ==highlighted== phrase.");
    expect(html).toContain("<mark>highlighted</mark>");
  });

  it("links inline #tags to their tag pages", async () => {
    const html = await render("A #project and a #inbox/to-read tag.");
    expect(html).toContain('class="qf-tag"');
    expect(html).toContain('href="/tags/project"');
    expect(html).toContain('href="/tags/inbox/to-read"');
    expect(html).toContain(">#project<");
  });

  it("ignores digit-only tags and tags inside code", async () => {
    const html = await render("Not #1984 and `#nope` and\n```\n#fenced\n```");
    expect(html).not.toContain('href="/tags/1984"');
    expect(html).not.toContain('href="/tags/nope"');
    expect(html).not.toContain('href="/tags/fenced"');
  });

  it("replaces unsupported code blocks with a warning callout", async () => {
    const { html, warnings } = await renderer.render("```mermaid\ngraph TD; A-->B;\n```", {
      relPath: "x.md",
    });
    expect(html).toContain('class="qf-notice qf-notice--warn"');
    expect(html).toContain('class="qf-notice__title">Unsupported block</p>');
    expect(html).toContain('href="#qf-i-alert"');
    expect(html).toContain("qufox-docs");
    expect(html).not.toContain("graph TD");
    expect(warnings.some((w) => w.includes("mermaid"))).toBe(true);
  });
});
