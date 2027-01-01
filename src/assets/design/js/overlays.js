/*! qufox-design 1.0.0-beta.8 overlays.js · https://design.qufox.com/next */
// Menu 의 방향키와 오른쪽 클릭, Tooltip, 떠 있는 판의 자리를 맡는다. 의존성 없는 ES 모듈이다.
//
//   import { connectOverlays } from './overlays.js';
//   connectOverlays();   // 화면에 한 번만. 나중에 그린 부품도 된다
//   menu.addEventListener('qf-open', event => event.detail.target);   // 메뉴를 연 버튼이나 오른쪽 클릭한 요소
import { connector, follow, inside, make, next, place, send, typed, unplace } from './shared.js';

const WAIT = 400, LINGER = 120;
let count = 0;

export const connectOverlays = connector((on, end) => {
  // Menu
  const items = menu => [...menu.querySelectorAll('[role^="menuitem"]')].filter(e => e.checkVisibility());
  const panel = '.qf-menu[popover], .qf-popover[popover]';
  const following = new Map(), openers = new WeakMap();
  let pointed = null;
  on('click', event => { const button = inside(event, '[popovertarget]'); if (button?.popoverTargetElement) openers.set(button.popoverTargetElement, button); }, true);
  on('toggle', event => {
    const box = event.target;
    if (!box.matches?.(panel)) return;
    following.get(box)?.();
    following.delete(box);
    if (event.newState === 'closed' && box === pointed) { pointed = null; unplace(box); }   // 다음에 버튼으로 열면 버튼 옆이다
    if (event.newState !== 'open') return;
    // 버튼 옆에 붙이는 CSS 를 모르는 브라우저에서는 여기서 맞춘다
    const opener = openers.get(box);
    send(box, { target: opener }, 'qf-open');
    if (opener?.isConnected && !box.style.left && !CSS.supports('position-area: block-end')) { const stop = follow(box, opener); following.set(box, () => { stop(); unplace(box); }); }
    if (!box.matches('[role="menu"]') || box.contains(document.activeElement)) return;
    const all = items(box);
    (all.find(e => e.getAttribute('aria-checked') === 'true') ?? all[0])?.focus({ preventScroll: true });
  }, true);
  on('keydown', event => {
    const menu = inside(event, '[role="menu"][popover]');
    if (!menu) {
      const opener = event.key === 'ArrowDown' && inside(event, '[aria-haspopup="menu"][popovertarget]');
      if (opener) { event.preventDefault(); if (!opener.popoverTargetElement?.matches(':popover-open')) opener.click(); }
      return;
    }
    if (event.key === 'Tab') { menu.hidePopover(); return; }
    if (event.key === ' ' && event.target.matches('a[role^="menuitem"]')) { event.preventDefault(); event.target.click(); return; }
    const all = items(menu), to = next(all, event.target, event.key, ['ArrowUp', 'ArrowDown']) ?? typed(all, event.target, event);
    if (!to) return;
    event.preventDefault();
    to.focus();
  });
  // 쓸 수 없는 항목은 앱의 처리보다 먼저 막는다
  // 휴대전화의 메뉴에서 같은 화면의 자리로 가면 메뉴를 닫는다
  on('click', event => { const link = inside(event, ':is(.qf-navbar__nav, .qf-side-nav)[popover] a[href]'), menu = link?.closest('[popover]'); if (menu?.matches(':popover-open') && !event.metaKey && !event.ctrlKey && !event.shiftKey) menu.hidePopover(); });
  on('click', event => { if (inside(event, ':is([role^="menuitem"], [role="option"], [role="tab"])[aria-disabled="true"]')) { event.preventDefault(); event.stopImmediatePropagation(); } }, true);
  // 켜고 끄는 항목은 이어서 고를 수 있게 닫지 않는다. 나머지는 앱의 처리보다 먼저 닫아, 앱이 대화상자를 열어도 돌아올 초점이 여는 버튼에 있다
  on('click', event => {
    const item = inside(event, '[role^="menuitem"]'), menu = item?.closest('[role="menu"][popover]');
    if (!menu?.matches(':popover-open')) return;
    if (item.role === 'menuitemcheckbox') { item.focus(); return; }   // Safari 는 버튼을 눌러도 초점을 주지 않는다
    menu.hidePopover();
    if (document.activeElement === document.body) openers.get(menu)?.focus();
  }, true);

  // 오른쪽 클릭과 메뉴 글쇠. 손을 뗀 뒤에 연다. 누르는 동안 열면 Safari 가 떼는 순간 닫는다
  let held = false;
  on('pointerdown', () => { held = true; }, true);
  for (const type of ['pointerup', 'pointercancel']) on(type, () => { held = false; }, true);
  on('contextmenu', event => {
    const area = inside(event, '[data-context-menu]'), menu = area && document.getElementById(area.dataset.contextMenu);
    if (!menu || event.defaultPrevented) return;
    event.preventDefault();
    const from = event.target.querySelector(':scope > .qf-tree-view__row') ?? event.target, box = from.getBoundingClientRect(), keyed = !event.clientX && !event.clientY;
    const x = keyed ? box.left + 8 : event.clientX, y = keyed ? box.bottom : event.clientY;
    const open = () => {
      if (menu.matches(':popover-open')) menu.hidePopover();
      openers.set(menu, from);
      menu.showPopover();
      pointed = menu;
      place(menu, { getBoundingClientRect: () => ({ left: x, top: y, bottom: y, width: 0 }) }, { gap: 0 });
    };
    if (!held) { open(); return; }
    // 길게 누르면 pointerup 대신 pointercancel 이 올 수 있다
    const once = new AbortController();
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { once.abort(); setTimeout(open); }, { signal: once.signal });
  });

  // Tooltip. data-tooltip 이 있는 요소에 올리거나 키보드로 초점이 가면 보인다
  let tip = null, owner = null, stop = null, timer, last = 0, moved = false;
  const hide = () => {
    clearTimeout(timer);
    if (!tip) { owner = null; return; }
    stop();
    const ids = (owner.getAttribute('aria-describedby') ?? '').split(' ').filter(id => id && id !== tip.id).join(' ');
    if (ids) owner.setAttribute('aria-describedby', ids); else owner.removeAttribute('aria-describedby');
    tip.remove();
    tip = owner = null;
    last = Date.now();
  };
  const show = target => {
    hide();
    const text = target.dataset.tooltip;
    if (!text || !target.isConnected || target.getAttribute('aria-expanded') === 'true' || target.popoverTargetElement?.matches(':popover-open')) return;
    owner = target;
    tip = make('span', 'qf-tooltip', text);
    tip.id = `qf-tooltip-${++count}`;
    tip.role = 'tooltip';
    tip.popover = 'manual';
    (target.closest('dialog') ?? document.body).append(tip);
    // 이름과 같은 글이면 두 번 읽히지 않게 연결하지 않는다
    if (text !== (target.ariaLabel ?? target.textContent.trim())) target.setAttribute('aria-describedby', [target.getAttribute('aria-describedby'), tip.id].filter(Boolean).join(' '));
    tip.showPopover();
    stop = follow(tip, target, { center: true, gap: 6 });
  };
  on('pointerover', event => {
    if (event.pointerType === 'touch') return;
    const target = inside(event, '[data-tooltip]');
    if (tip?.contains(event.target)) { clearTimeout(timer); return; }   // 글 위로 옮겨 읽을 수 있다
    if (target && target === owner) { if (tip) clearTimeout(timer); return; }
    clearTimeout(timer);
    if (!target) { if (tip) timer = setTimeout(hide, LINGER); else owner = null; return; }
    if (tip) hide();
    owner = target;
    timer = setTimeout(() => show(target), Date.now() - last < 300 ? 0 : WAIT);
  });
  on('pointerout', event => { if (!event.relatedTarget) hide(); });
  on('pointerdown', event => { if (!tip?.contains(event.target)) { const target = inside(event, '[data-tooltip]'); hide(); owner = target; } }, true);   // 누른 것은 떠났다가 와야 다시 보인다
  on('focusin', event => { const target = inside(event, '[data-tooltip]'); if (moved && target?.matches(':focus-visible')) show(target); else if (tip && !target) hide(); });
  on('focusout', event => { if (event.target.closest?.('[data-tooltip]') === owner) hide(); });
  // 창을 닫아 초점이 돌아온 것이면 보이지 않는다
  on('keydown', event => { moved = /^(Tab|Arrow|Home|End)/.test(event.key); if (event.key === 'Escape') hide(); }, true);
  end(() => { hide(); for (const halt of following.values()) halt(); });
});
