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
  const applyTheme = (choice) => {
    const theme = choice === "system" ? (osDark.matches ? "dark" : "light") : choice;
    root.dataset.themeChoice = choice;
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
  };
  const pick = (choice) => {
    applyTheme(choice);
    store("qufox-theme", choice);
  };
  osDark.addEventListener("change", () => {
    if (root.dataset.themeChoice === "system") applyTheme("system");
  });
  for (const menu of document.querySelectorAll("[data-theme-menu]")) {
    const button = menu.querySelector(".qf-theme-menu__button");
    const list = menu.querySelector('[role="menu"]');
    const items = [...list.querySelectorAll('[role="menuitemradio"]')];
    const chosen = () => items.find((item) => item.value === root.dataset.themeChoice) || items[0];
    const show = () => {
      for (const item of items) item.setAttribute("aria-checked", String(item === chosen()));
      const name = list.getAttribute("aria-label");
      button.setAttribute("aria-label", `${name}: ${chosen().textContent.trim()}`);
    };
    const toggle = (open, restore) => {
      list.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
      if (open) chosen().focus();
      else if (restore) button.focus();
    };
    button.addEventListener("click", () => toggle(list.hidden, true));
    for (const item of items) {
      item.addEventListener("click", () => {
        pick(item.value);
        show();
        toggle(false, true);
      });
    }
    list.addEventListener("keydown", (event) => {
      const at = items.indexOf(document.activeElement);
      const last = items.length - 1;
      const to = {
        ArrowDown: at === last ? 0 : at + 1,
        ArrowUp: at <= 0 ? last : at - 1,
        Home: 0,
        End: last,
      }[event.key];
      if (to !== undefined) {
        event.preventDefault();
        items[to].focus();
      } else if (event.key === "Tab") toggle(false);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !list.hidden) toggle(false, true);
    });
    document.addEventListener("pointerdown", (event) => {
      if (!list.hidden && !menu.contains(event.target)) toggle(false);
    });
    show();
  }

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
