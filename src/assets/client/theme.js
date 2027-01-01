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
    const button = menu.querySelector("[popovertarget]");
    const list = menu.querySelector('[role="menu"]');
    const items = [...list.querySelectorAll('[role="menuitemradio"]')];
    const chosen = () => items.find((item) => item.value === root.dataset.themeChoice) || items[0];
    const show = () => {
      for (const item of items) item.setAttribute("aria-checked", String(item === chosen()));
      const name = list.getAttribute("aria-label");
      button.setAttribute("aria-label", `${name}: ${chosen().textContent.trim()}`);
    };
    // Use the CSS-positioned menu until Qufox can take over placement and navigation.
    list.removeAttribute("popover");
    const fallback = new AbortController();
    const on = (target, type, fn) => target.addEventListener(type, fn, { signal: fallback.signal });
    let upgradeOnClose;
    const toggle = (open, restore) => {
      list.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
      if (open) chosen().focus();
      else {
        if (restore) button.focus({ preventScroll: true });
        upgradeOnClose?.();
      }
    };
    on(button, "click", (event) => {
      // Closing can restore [popover] before the browser runs this click's default action.
      event.preventDefault();
      toggle(list.hidden, true);
    });
    on(button, "keydown", (event) => {
      if (event.key !== "ArrowDown") return;
      event.preventDefault();
      event.stopPropagation();
      toggle(true);
    });
    for (const item of items) {
      item.addEventListener("click", () => {
        pick(item.value);
        show();
        if (fallback.signal.aborted) {
          list.hidePopover();
          button.focus({ preventScroll: true });
        } else toggle(false, true);
      });
    }
    on(list, "keydown", (event) => {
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
      } else if (event.key === "Tab") {
        if (upgradeOnClose) event.stopPropagation();
        toggle(false);
      }
    });
    on(document, "keydown", (event) => {
      if (event.key === "Escape" && !list.hidden) toggle(false, true);
    });
    on(document, "pointerdown", (event) => {
      if (!list.hidden && !menu.contains(event.target)) toggle(false);
    });
    show();

    if (list.showPopover && location.protocol !== "file:") {
      const upgrade = () => {
        fallback.abort();
        list.setAttribute("popover", "auto");
        list.hidden = false;
        list.addEventListener("toggle", (event) => {
          button.setAttribute("aria-expanded", String(event.newState === "open"));
        });
      };
      import("../design/js/overlays.js")
        .then(({ connectOverlays }) => {
          connectOverlays();
          // Never dismiss or move focus out of a menu the reader is using.
          if (list.hidden) upgrade();
          else upgradeOnClose = upgrade;
        })
        .catch(() => {
          // Leave the local menu in place when the module is unavailable.
        });
    }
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

  // The browser traps focus and handles Escape. Close before following a
  // fragment, so the document can scroll to the target behind the dialog.
  for (const name of ["tree", "toc"]) {
    const panel = document.querySelector(`[data-${name}-panel]`);
    const opener = document.querySelector(`[data-${name}-toggle]`);
    if (!panel || !opener) continue;
    opener.addEventListener("click", () => {
      opener.focus({ preventScroll: true });
      panel.showModal();
      opener.setAttribute("aria-expanded", "true");
    });
    panel.addEventListener("close", () => opener.setAttribute("aria-expanded", "false"));
    panel.addEventListener("click", (event) => {
      if (event.target.closest(`[data-${name}-link], [data-${name}-close]`)) panel.close();
      if (event.target !== panel) return;
      const rect = panel.getBoundingClientRect();
      if (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      )
        panel.close();
    });
  }

  const main = document.querySelector("[data-scroll-root]");
  const toTop = document.querySelector("[data-to-top]");
  if (main && toTop) {
    const look = () => {
      toTop.hidden = window.scrollY <= window.innerHeight;
      toTop.tabIndex = toTop.hidden ? -1 : 0;
    };
    window.addEventListener("scroll", look, { passive: true });
    window.addEventListener("resize", look);
    window.addEventListener("pageshow", look);
    toTop.addEventListener("click", () => {
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: calm ? "instant" : "smooth" });
      main.focus({ preventScroll: true });
    });
    look();
  }
})();
