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

type Listener = (event: Record<string, unknown>) => void;

/** The few element features the theme menu uses. */
class Fake {
  hidden = false;
  readonly attrs: Record<string, string> = {};
  readonly on: Record<string, Listener> = {};
  constructor(
    readonly page: { activeElement: Fake | null },
    readonly value = "",
    readonly textContent = "",
  ) {}
  setAttribute(name: string, value: string) {
    this.attrs[name] = value;
  }
  getAttribute(name: string) {
    return this.attrs[name] ?? null;
  }
  addEventListener(type: string, fn: Listener) {
    this.on[type] = fn;
  }
  focus() {
    this.page.activeElement = this;
  }
}

/** Run theme.js against the few DOM pieces it touches for the theme. */
function boot(choice: string, osIsDark: boolean) {
  const page: { activeElement: Fake | null } = { activeElement: null };
  const dataset: Record<string, string> = { themeChoice: choice, theme: choice };
  const style: Record<string, string> = {};
  const saved: Record<string, string> = {};
  const onDocument: Record<string, Listener> = {};
  const button = new Fake(page);
  const list = new Fake(page);
  list.hidden = true;
  list.attrs["aria-label"] = "Theme";
  const items = [
    new Fake(page, "dark", "Dark"),
    new Fake(page, "light", "Light"),
    new Fake(page, "system", "Device"),
  ];
  const menu = {
    querySelector: (query: string) => (query === '[role="menu"]' ? list : button),
    contains: (target: unknown) => target === button || target === list,
  };
  Object.assign(list, { querySelectorAll: () => items });
  let onOs = () => {};
  const media = {
    matches: osIsDark,
    addEventListener: (_: string, fn: () => void) => {
      onOs = fn;
    },
  };
  runInNewContext(source, {
    document: {
      documentElement: { dataset, style },
      get activeElement() {
        return page.activeElement;
      },
      addEventListener: (type: string, fn: Listener) => {
        onDocument[type] = fn;
      },
      querySelector: () => null,
      querySelectorAll: (query: string) => (query === "[data-theme-menu]" ? [menu] : []),
    },
    localStorage: {
      setItem: (key: string, value: string) => {
        saved[key] = value;
      },
    },
    matchMedia: () => media,
  });
  return {
    page,
    dataset,
    style,
    saved,
    button,
    list,
    items,
    onDocument,
    pick(value: string) {
      button.on.click?.({});
      items.find((item) => item.value === value)?.on.click?.({});
    },
    setOs(dark: boolean) {
      media.matches = dark;
      onOs();
    },
  };
}

describe("theme choice", () => {
  it("names the current choice without saving it", () => {
    const site = boot("dark", false);
    expect(site.button.attrs["aria-label"]).toBe("Theme: Dark");
    expect(site.items.map((item) => item.attrs["aria-checked"])).toEqual([
      "true",
      "false",
      "false",
    ]);
    expect(site.saved).toEqual({});
  });

  it("follows the device only while system is chosen", () => {
    const site = boot("dark", true);
    site.setOs(false);
    expect(site.dataset.theme).toBe("dark");

    site.pick("system");
    expect(site.saved["qufox-theme"]).toBe("system");
    expect(site.dataset.theme).toBe("light");
    expect(site.style.colorScheme).toBe("light");
    site.setOs(true);
    expect(site.dataset.theme).toBe("dark");
    expect(site.style.colorScheme).toBe("dark");

    site.pick("light");
    site.setOs(false);
    site.setOs(true);
    expect(site.dataset.theme).toBe("light");
    expect(site.saved["qufox-theme"]).toBe("light");
    expect(site.button.attrs["aria-label"]).toBe("Theme: Light");
  });

  it("opens on the current choice, moves with the arrows, and gives focus back", () => {
    const site = boot("light", false);
    const press = (key: string) => site.list.on.keydown?.({ key, preventDefault: () => {} });
    site.button.on.click?.({});
    expect(site.list.hidden).toBe(false);
    expect(site.page.activeElement?.value).toBe("light");
    press("ArrowDown");
    press("ArrowDown");
    expect(site.page.activeElement?.value).toBe("dark");
    press("ArrowUp");
    expect(site.page.activeElement?.value).toBe("system");

    site.onDocument.keydown?.({ key: "Escape" });
    expect(site.list.hidden).toBe(true);
    expect(site.page.activeElement).toBe(site.button);
    expect(site.saved).toEqual({});

    site.button.on.click?.({});
    site.onDocument.pointerdown?.({ target: null });
    expect(site.list.hidden).toBe(true);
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
