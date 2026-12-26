/* qufox-docs appearance controls: persist the viewer's theme and brand. */
(() => {
  const root = document.documentElement;
  const store = (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* ignore storage failures (private mode) */
    }
  };

  // Theme (dark / light / system). The boot script in <head> has already
  // resolved the choice; the OS is followed only while the choice is "system".
  const osDark = matchMedia("(prefers-color-scheme: dark)");
  const themeSelects = document.querySelectorAll("[data-theme-select]");
  const applyTheme = (choice) => {
    root.dataset.themeChoice = choice;
    root.dataset.theme = choice === "system" ? (osDark.matches ? "dark" : "light") : choice;
    for (const select of themeSelects) select.value = choice;
  };
  applyTheme(root.dataset.themeChoice || "dark");
  for (const select of themeSelects) {
    select.addEventListener("change", () => {
      applyTheme(select.value);
      store("qufox-theme", select.value);
    });
  }
  osDark.addEventListener("change", () => {
    if (root.dataset.themeChoice === "system") applyTheme("system");
  });

  // Brand accent.
  for (const select of document.querySelectorAll("[data-brand-select]")) {
    select.value = root.dataset.brand || "qufox";
    select.addEventListener("change", () => {
      const brand = select.value;
      if (brand && brand !== "qufox") root.dataset.brand = brand;
      else delete root.dataset.brand;
      store("qufox-brand", brand);
    });
  }

  /**
   * Wire a drawer that is hidden by default: toggled from the navbar, closed by
   * its close button, its backdrop, Escape, or following a link inside it.
   * `name` selects the data-attribute family (data-<name>-panel, -backdrop,
   * -toggle, -close, -link).
   */
  const setupDrawer = (name) => {
    const panel = document.querySelector(`[data-${name}-panel]`);
    if (!panel) return;
    const backdrop = document.querySelector(`[data-${name}-backdrop]`);
    const toggles = document.querySelectorAll(`[data-${name}-toggle]`);

    const setOpen = (open) => {
      panel.hidden = !open;
      if (backdrop) backdrop.hidden = !open;
      for (const t of toggles) t.setAttribute("aria-expanded", String(open));
    };

    for (const t of toggles) t.addEventListener("click", () => setOpen(panel.hidden));
    for (const c of document.querySelectorAll(`[data-${name}-close]`)) {
      c.addEventListener("click", () => setOpen(false));
    }
    for (const link of panel.querySelectorAll(`[data-${name}-link]`)) {
      link.addEventListener("click", () => setOpen(false));
    }
    backdrop?.addEventListener("click", () => setOpen(false));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !panel.hidden) setOpen(false);
    });
  };

  // Back-to-top: shown once the reader is a screen down. The page scrolls
  // inside the app shell's main area, not the window.
  const scroller = document.querySelector("[data-scroll-root]");
  const toTop = document.querySelector("[data-to-top]");
  if (scroller && toTop) {
    let ticking = false;
    const look = () => {
      const show = scroller.scrollTop > scroller.clientHeight;
      toTop.classList.toggle("is-shown", show);
      toTop.tabIndex = show ? 0 : -1;
      ticking = false;
    };
    scroller.addEventListener(
      "scroll",
      () => {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(look);
        }
      },
      { passive: true },
    );
    toTop.addEventListener("click", () => {
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      scroller.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
      scroller.focus({ preventScroll: true });
    });
    look();
  }

  setupDrawer("toc"); // table of contents (right)
  setupDrawer("tree"); // folder tree (left)
})();
