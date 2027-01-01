import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { bundledThemes } from "shiki";
import { describe, expect, it, vi } from "vitest";
import { ShikiService } from "../../src/markdown/shiki.js";

const source = readFileSync(
  fileURLToPath(new URL("../../src/assets/client/theme.js", import.meta.url)),
  "utf8",
);

class Events extends EventTarget {
  fire(type: string, props = {}) {
    return this.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), props));
  }
}

/** The few element features the theme menu uses. */
class Fake extends Events {
  hidden = false;
  readonly attrs: Record<string, string> = {};
  constructor(
    readonly page: { activeElement: Fake | null },
    readonly value = "",
    readonly textContent = "",
  ) {
    super();
  }
  setAttribute(name: string, value: string) {
    this.attrs[name] = value;
  }
  getAttribute(name: string) {
    return this.attrs[name] ?? null;
  }
  removeAttribute(name: string) {
    delete this.attrs[name];
  }
  focus() {
    this.page.activeElement = this;
  }
}

/** Run theme.js against the few DOM pieces it touches for the theme. */
function boot(choice: string, osIsDark: boolean, loadOverlays?: () => Promise<unknown>) {
  const page = Object.assign(new Events(), { activeElement: null as Fake | null });
  const dataset: Record<string, string> = { themeChoice: choice, theme: choice };
  const style: Record<string, string> = {};
  const saved: Record<string, string> = {};
  const setItem = vi.fn((key: string, value: string) => {
    saved[key] = value;
  });
  const button = new Fake(page);
  const list = new Fake(page);
  list.hidden = true;
  list.attrs.popover = "auto";
  if (loadOverlays) Object.assign(list, { showPopover: vi.fn(), hidePopover: vi.fn() });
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
  // Control the module's timing without requiring Node's experimental VM modules.
  runInNewContext(source.replace('import("../design/js/overlays.js")', "loadOverlays()"), {
    AbortController,
    loadOverlays,
    location: { protocol: "https:" },
    document: Object.assign(page, {
      documentElement: { dataset, style },
      querySelector: () => null,
      querySelectorAll: (query: string) => (query === "[data-theme-menu]" ? [menu] : []),
    }),
    localStorage: { setItem },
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
    setItem,
    pick(value: string) {
      button.fire("click");
      items.find((item) => item.value === value)?.fire("click");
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
    const press = (key: string) => site.list.fire("keydown", { key });
    site.button.fire("click");
    expect(site.list.hidden).toBe(false);
    expect(site.page.activeElement?.value).toBe("light");
    press("ArrowDown");
    press("ArrowDown");
    expect(site.page.activeElement?.value).toBe("dark");
    press("ArrowUp");
    expect(site.page.activeElement?.value).toBe("system");

    site.page.fire("keydown", { key: "Escape" });
    expect(site.list.hidden).toBe(true);
    expect(site.page.activeElement).toBe(site.button);
    expect(site.saved).toEqual({});

    site.button.fire("click");
    site.page.fire("pointerdown");
    expect(site.list.hidden).toBe(true);
  });

  it("opens and navigates immediately while the overlay module is pending", () => {
    const site = boot("light", true, () => new Promise(() => {}));
    site.button.fire("click");
    expect(site.page.activeElement?.value).toBe("light");
    expect(site.list.getAttribute("popover")).toBeNull();
    expect(site.button.attrs["aria-expanded"]).toBe("true");
    site.list.fire("keydown", { key: "ArrowDown" });
    expect(site.page.activeElement?.value).toBe("system");
    site.page.fire("keydown", { key: "Escape" });
    expect(site.list.hidden).toBe(true);
    expect(site.page.activeElement).toBe(site.button);
    expect(site.saved).toEqual({});
  });

  it("keeps the keyboard menu usable after an import failure", async () => {
    const load = vi.fn(async () => {
      throw new Error("offline");
    });
    const site = boot("light", true, load);
    await Promise.resolve();
    expect(load).toHaveBeenCalledOnce();
    expect(site.list.getAttribute("popover")).toBeNull();
    site.button.fire("keydown", { key: "ArrowDown" });
    expect(site.page.activeElement?.value).toBe("light");
    site.list.fire("keydown", { key: "Home" });
    expect(site.page.activeElement?.value).toBe("dark");
    site.page.activeElement?.fire("click");
    expect(site.setItem).toHaveBeenCalledExactlyOnceWith("qufox-theme", "dark");
    expect(site.list.hidden).toBe(true);
    expect(site.page.activeElement).toBe(site.button);
  });

  it("finishes an open menu interaction before switching to the native popover", async () => {
    const connectOverlays = vi.fn();
    const site = boot("light", true, async () => ({ connectOverlays }));
    site.button.fire("click");
    site.list.fire("keydown", { key: "ArrowUp" });
    await Promise.resolve();
    expect(site.list.getAttribute("popover")).toBeNull();
    expect(site.list.hidden).toBe(false);
    expect(site.page.activeElement?.value).toBe("dark");
    site.list.fire("keydown", { key: "ArrowUp" });
    expect(site.page.activeElement?.value).toBe("system");
    expect(site.saved).toEqual({});
    site.page.activeElement?.fire("click");
    expect(site.setItem).toHaveBeenCalledExactlyOnceWith("qufox-theme", "system");
    expect(site.page.activeElement).toBe(site.button);
    expect(site.button.attrs["aria-expanded"]).toBe("false");
    expect(connectOverlays).toHaveBeenCalledOnce();
    expect(site.list.getAttribute("popover")).toBe("auto");
    expect(site.list.hidden).toBe(false);
  });

  it("does not re-open the native menu on the click that closes the fallback", async () => {
    const site = boot("dark", false, async () => ({ connectOverlays: vi.fn() }));
    site.button.fire("click");
    await Promise.resolve();
    expect(site.button.fire("click")).toBe(false);
    expect(site.button.attrs["aria-expanded"]).toBe("false");
    expect(site.list.getAttribute("popover")).toBe("auto");
    expect(site.button.fire("click")).toBe(true);
  });

  it("leaves navigation to Qufox and saves each native selection once", async () => {
    const connectOverlays = vi.fn();
    const site = boot("light", true, async () => ({ connectOverlays }));
    await Promise.resolve();
    expect(connectOverlays).toHaveBeenCalledOnce();
    expect(site.list.getAttribute("popover")).toBe("auto");
    expect(site.button.fire("click")).toBe(true);
    expect(site.list.hidden).toBe(false);
    site.list.fire("toggle", { newState: "open" });
    expect(site.button.attrs["aria-expanded"]).toBe("true");
    expect(site.list.fire("keydown", { key: "ArrowDown" })).toBe(true);
    expect(site.page.activeElement).toBeNull();
    site.items[0]?.fire("click");
    expect(site.setItem).toHaveBeenCalledExactlyOnceWith("qufox-theme", "dark");
    expect(site.page.activeElement).toBe(site.button);
    site.list.fire("toggle", { newState: "closed" });
    expect(site.button.attrs["aria-expanded"]).toBe("false");
    site.page.fire("pointerdown");
    expect(site.list.hidden).toBe(false);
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

  // Code sits on white in reading mode, on --surface-sunken at night.
  it.each([
    ["light", "#FFFFFF"],
    ["dark", "#0B0A1E"],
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
