import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { bundledThemes } from "shiki";
import { describe, expect, it } from "vitest";
import { ShikiService } from "../../src/markdown/shiki.js";

const source = readFileSync(
  fileURLToPath(new URL("../../src/assets/client/theme.js", import.meta.url)),
  "utf8",
);

/** Run theme.js against the few DOM pieces it touches for the theme. */
function boot(choice: string, osIsDark: boolean) {
  const dataset: Record<string, string> = { themeChoice: choice };
  const saved: Record<string, string> = {};
  let onPick = () => {};
  let onOs = () => {};
  const select = {
    value: "",
    addEventListener: (_: string, fn: () => void) => {
      onPick = fn;
    },
  };
  const media = {
    matches: osIsDark,
    addEventListener: (_: string, fn: () => void) => {
      onOs = fn;
    },
  };
  runInNewContext(source, {
    document: {
      documentElement: { dataset },
      querySelector: () => null,
      querySelectorAll: (query: string) => (query === "[data-theme-select]" ? [select] : []),
    },
    localStorage: {
      setItem: (key: string, value: string) => {
        saved[key] = value;
      },
    },
    matchMedia: () => media,
  });
  return {
    dataset,
    saved,
    select,
    pick(value: string) {
      select.value = value;
      onPick();
    },
    setOs(dark: boolean) {
      media.matches = dark;
      onOs();
    },
  };
}

describe("theme choice", () => {
  it("shows the current choice without saving it", () => {
    const page = boot("dark", false);
    expect(page.select.value).toBe("dark");
    expect(page.dataset.theme).toBe("dark");
    expect(page.saved).toEqual({});
  });

  it("follows the device only while system is chosen", () => {
    const page = boot("dark", true);
    page.setOs(false);
    expect(page.dataset.theme).toBe("dark");

    page.pick("system");
    expect(page.saved["qufox-theme"]).toBe("system");
    expect(page.dataset.theme).toBe("light");
    page.setOs(true);
    expect(page.dataset.theme).toBe("dark");

    page.pick("light");
    page.setOs(false);
    page.setOs(true);
    expect(page.dataset.theme).toBe("light");
    expect(page.saved["qufox-theme"]).toBe("light");
  });
});

describe("code colors", () => {
  const luminance = (hex: string) => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5]
      .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [hi = 0, lo = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  // Surfaces are the design system's --bg-code in each theme.
  it.each([
    ["light", "#F4F1FA"],
    ["dark", "#0E0C2A"],
  ] as const)("keeps comments and keywords readable in %s", async (mode, surface) => {
    const theme = (await bundledThemes[ShikiService.themes[mode]]()).default;
    for (const scope of ["comment", "keyword", "string", "constant", "entity.name.function"]) {
      const rule = theme.tokenColors?.find((entry) => [entry.scope].flat().includes(scope));
      const color = rule?.settings.foreground;
      expect(color, scope).toMatch(/^#[0-9a-f]{6}$/i);
      expect(contrast(color as string, surface), scope).toBeGreaterThanOrEqual(4.5);
    }
  });
});
