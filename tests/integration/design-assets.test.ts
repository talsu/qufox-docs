import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ASSETS_DIR, DS_VERSION } from "../../src/assets-dir.js";

describe("vendored design system", () => {
  it.each([
    "core.css",
    "content.css",
    "js/overlays.js",
    "js/shared.js",
    "icons.svg",
    "components.json",
  ])("ships %s", (file) => {
    expect(statSync(join(ASSETS_DIR, "design", file)).size).toBeGreaterThan(1000);
  });

  it("ships the entire reviewed font sheet and its local subsets", () => {
    const sheet = readFileSync(join(ASSETS_DIR, "fonts", "fonts.css"), "utf8");
    expect(createHash("sha256").update(sheet).digest("hex")).toBe(
      "ca4c63a5891c28300bb5360aa6f5add4ff956226630f67081576495e42546a4b",
    );
    const rest = sheet.replace(/url\(\.\/([\w.-]+\.woff2)\)/g, (_, name) => {
      expect(statSync(join(ASSETS_DIR, "fonts", name)).isFile()).toBe(true);
      return "";
    });
    expect(rest).not.toMatch(/@import\b|url\s*\(|\\/i);
    expect(rest).not.toBe(sheet);
  });

  it("pins a semver design-system version", () => {
    expect(DS_VERSION).toMatch(/^1\.\d+\.\d+(?:-beta\.\d+)?$/);
  });

  it("vendored core.css matches the pinned version banner", () => {
    const tokens = readFileSync(join(ASSETS_DIR, "design", "core.css"), "utf8");
    expect(tokens).toContain(`qufox-design ${DS_VERSION}`);
  });

  it("keeps the dark-first theme contract the engine relies on", () => {
    const tokens = readFileSync(join(ASSETS_DIR, "design", "core.css"), "utf8");
    expect(tokens).toContain(":root");
    expect(tokens).toContain('[data-theme="light"]');
  });
});
