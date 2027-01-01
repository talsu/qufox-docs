/*! qufox-design 1.0.0-beta.8 shared.js · https://design.qufox.com/next */
// 동작 모듈이 함께 쓰는 도구. 앱이 직접 부를 일은 없다. js/ 폴더는 통째로 가져간다.
// 서버에서 불러와도 되게 불러올 때는 DOM 을 읽지 않는다.

/** React 처럼 value 를 가로채는 도구도 바뀐 것을 알게 본래의 방법으로 적는다. */
export const put = (input, value) => Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
export const off = input => input.matches(':disabled') || input.readOnly;
export const fire = (input, ...types) => { for (const type of types) input.dispatchEvent(new Event(type, { bubbles: true })); };
/** 고른 것을 앱에 먼저 알린다. 앱이 preventDefault 하면 false 이고 모듈은 화면을 바꾸지 않는다. */
export const send = (target, detail, type = 'qf-pick') => target.dispatchEvent(new CustomEvent(type, { bubbles: true, cancelable: true, detail }));
export const langOf = near => near.closest('[lang]')?.lang || 'ko';
export const korean = near => langOf(near).toLowerCase().startsWith('ko');
export const make = (tag, name = '', text) => { const e = document.createElement(tag); if (name) e.className = name; if (text !== undefined) e.textContent = text; return e; };
const PATHS = { x: 'M6 6l12 12M18 6l-12 12', left: 'm15 6-6 6 6 6', right: 'm9 6 6 6-6 6' };
export const icon = name => `<svg class="qf-icon qf-icon--sm" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"></path></svg>`;

/** 초점이 옮겨지지 않아 화면 낭독기가 읽지 못할 일을 알린다. 대화상자가 열려 있으면 그 안에서 알린다. */
export function say(near, text) {
  const host = near.closest('dialog') ?? document.body;
  let box = [...host.children].find(e => e.hasAttribute('data-qf-say'));
  if (!box) {
    box = make('div', 'qf-visually-hidden');
    box.role = 'status';
    box.setAttribute('data-qf-say', '');
    host.append(box);
  }
  setTimeout(() => { box.textContent = text; }, 50);
}

/** 떠 있는 판을 대상 옆에 둔다. 아래가 모자라면 위로 간다. 화면 키보드가 가린 자리는 쓰지 않는다. */
export function place(panel, anchor, { width = false, center = false, over = false, gap = 4 } = {}) {
  const a = anchor.getBoundingClientRect(), view = visualViewport, edge = 8, style = panel.style;
  const top = (view?.offsetTop ?? 0) + edge, bottom = (view ? view.offsetTop + view.height : innerHeight) - edge, right = document.documentElement.clientWidth - edge;
  style.positionArea = 'none';
  style.margin = 0;
  style.maxHeight = '';
  if (width) style.width = `${a.width}px`;
  const below = bottom - a.bottom - gap, above = a.top - gap - top, room = Math.max(below, above);
  // over: 안내처럼 큰 대상을 말할 때는 대상을 덮어도 된다
  if (panel.offsetHeight > room) style.maxHeight = `${over ? bottom - top : Math.max(80, room)}px`;
  const size = panel.offsetHeight, tall = document.documentElement.clientHeight;
  const up = size > below && above > below;
  // 위에 둘 때는 아래를 붙인다. 걸러서 줄 수가 바뀌어도 대상에서 떨어지지 않는다
  style.inset = up ? `auto auto ${Math.min(tall - top - size, Math.max(tall - bottom, tall - a.top + gap))}px auto` : `${Math.max(top, Math.min(bottom - size, a.bottom + gap))}px auto auto auto`;
  const wide = panel.offsetWidth;
  style.left = `${Math.max(edge, Math.min(center ? a.left + (a.width - wide) / 2 : a.left, right - wide))}px`;
}

/** place 가 적은 것만 지운다. */
export const unplace = panel => { for (const name of ['position-area', 'margin', 'max-height', 'inset']) panel.style.removeProperty(name); };

/** 스크롤하거나 크기가 바뀌어도 따라가게 한다. 돌려준 함수로 멈춘다. */
export function follow(panel, anchor, options) {
  const stop = new AbortController(), at = { signal: stop.signal, passive: true };
  const run = event => { if (!(event?.target instanceof Node && panel.contains(event.target))) place(panel, anchor, options); };
  addEventListener('scroll', run, { ...at, capture: true });
  addEventListener('resize', run, at);
  visualViewport?.addEventListener('resize', run, at);
  run();
  return () => stop.abort();
}

const FIRST = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const plain = text => text.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
const initials = text => text.replace(/[가-힣]/g, c => FIRST[Math.floor((c.charCodeAt(0) - 0xAC00) / 588)]);
const VOWEL = 'ㅏ ㅐ ㅑ ㅒ ㅓ ㅔ ㅕ ㅖ ㅗ ㅗㅏ ㅗㅐ ㅗㅣ ㅛ ㅜ ㅜㅓ ㅜㅔ ㅜㅣ ㅠ ㅡ ㅡㅣ ㅣ'.split(' ');
const LAST = ' ㄱ ㄲ ㄱㅅ ㄴ ㄴㅈ ㄴㅎ ㄷ ㄹ ㄹㄱ ㄹㅁ ㄹㅂ ㄹㅅ ㄹㅌ ㄹㅍ ㄹㅎ ㅁ ㅂ ㅂㅅ ㅅ ㅆ ㅇ ㅈ ㅊ ㅋ ㅌ ㅍ ㅎ'.split(' ');
// 누른 글쇠의 순서로 푼다. 조합하는 동안의 "기", "김ㅅ", "김서여" 도 김서연을 찾는다
const PAIR = { ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ' };
const apart = text => text.replace(/[ㄳ-ㅄ]/g, c => PAIR[c] ?? c);   // ㄱ, ㅅ 을 이어 치면 ㄳ 으로 들어오는 입력기가 있다
const strokes = text => apart(text).replace(/[가-힣]/g, c => { const n = c.charCodeAt(0) - 0xAC00; return FIRST[Math.floor(n / 588)] + VOWEL[Math.floor(n / 28) % 21] + LAST[n % 28]; });
/** 찾을 말이 모두 들어 있는가. 첫소리만 넣어도 찾는다(ㄱㅅㅇ → 김서연). */
export function match(text, query) {
  const all = plain(text);
  return plain(query).split(' ').every(word => /^[ㄱ-ㅎ]+$/.test(word) ? all.includes(word) || initials(all).includes(apart(word)) : strokes(all).includes(strokes(word)));
}

/** 앞과 뒤의 글쇠. 오른쪽에서 왼쪽으로 쓰는 글에서는 바뀐다. */
export const rtl = near => getComputedStyle(near).direction === 'rtl';
export const sides = near => rtl(near) ? ['ArrowRight', 'ArrowLeft'] : ['ArrowLeft', 'ArrowRight'];

/** 지금 있는 것과 나중에 그린 것에 한 번씩 부른다. 돌려준 함수로 멈춘다. */
export function grown(selector, run) {
  const every = root => { if (root.matches?.(selector)) run(root); for (const e of root.querySelectorAll(selector)) run(e); };
  every(document);
  const watch = new MutationObserver(changes => { for (const { addedNodes } of changes) for (const node of addedNodes) if (node.nodeType === 1) every(node); });
  watch.observe(document.documentElement, { subtree: true, childList: true });
  return () => watch.disconnect();
}

/** 방향키로 옮길 다음 항목. 끝에서 처음으로 돈다. */
export function next(items, now, key, [back, forward]) {
  const at = items.indexOf(now), to = { [forward]: at + 1, [back]: at < 0 ? -1 : at - 1, Home: 0, End: -1 }[key];
  return to === undefined ? undefined : items.at(to % items.length);
}
let word = '', timer;
/** 글자를 누르면 그 글자로 시작하는 항목으로 간다. */
export function typed(items, now, event, name = e => e.textContent) {
  if (event.key.length !== 1 || event.key === ' ' || event.ctrlKey || event.metaKey || event.altKey) return undefined;
  clearTimeout(timer);
  timer = setTimeout(() => { word = ''; }, 600);
  word += event.key.toLowerCase();
  const from = items.indexOf(now) + (word.length === 1 ? 1 : 0), turn = [...items.slice(from), ...items.slice(0, from)];
  return turn.find(e => { const text = plain(name(e)); return text.startsWith(word) || initials(text).startsWith(word); });
}

/** 문서에서 이벤트를 받는다. 나중에 그린 부품도 된다. 두 번 불러도 한 번만 연결된다. */
export function connector(start) {
  let connected;
  return () => {
    if (connected) return connected;
    const stop = new AbortController(), ends = [];
    start((type, run, capture = false) => document.addEventListener(type, run, { signal: stop.signal, capture }), end => ends.push(end));
    connected = { disconnect() { stop.abort(); for (const end of ends) end(); connected = undefined; } };
    return connected;
  };
}
export const inside = (event, selector) => event.target.closest?.(selector) ?? null;
/** 한글처럼 조합 중인 글쇠. Safari 는 조합을 끝낸 Enter 를 229 로 보낸다. */
export const composing = event => event.isComposing || event.keyCode === 229;

// ── 입력에 초점을 둔 채 고르는 목록(Combobox, CommandPalette, Autocomplete) ──
let count = 0;
export const options = list => list ? [...list.querySelectorAll('[role="option"]')] : [];
export const open = list => options(list).filter(e => !e.closest('[hidden]') && e.getAttribute('aria-disabled') !== 'true');
export const nameOf = option => {
  if (option.dataset.label) return option.dataset.label;
  const copy = option.cloneNode(true);
  for (const e of copy.querySelectorAll('[aria-hidden="true"], .qf-avatar, .qf-combobox__desc, .qf-autocomplete__desc')) e.remove();
  return copy.textContent.replace(/\s+/g, ' ').trim();
};

/** 지금 가리키는 항목. 초점은 입력에 남는다. */
export function point(input, list, option) {
  for (const old of list.querySelectorAll('[data-active]')) old.removeAttribute('data-active');
  if (!option) { input.removeAttribute('aria-activedescendant'); return; }
  option.id ||= `qf-option-${++count}`;
  option.setAttribute('data-active', '');
  input.setAttribute('aria-activedescendant', option.id);
  const o = option.getBoundingClientRect(), l = list.getBoundingClientRect();
  if (o.top < l.top) list.scrollTop -= l.top - o.top + 4; else if (o.bottom > l.bottom) list.scrollTop += o.bottom - l.bottom + 4;
}
export function sift(list, query) {
  for (const option of options(list)) option.hidden = !match(option.textContent, query);
  for (const group of list.querySelectorAll('[role="group"]')) group.hidden = !group.querySelector('[role="option"]:not([hidden])');
  const none = list.querySelector('.qf-combobox__empty, .qf-command-palette__empty, .qf-autocomplete__empty');
  if (!none) return;
  const found = options(list).some(e => !e.hidden);
  if (none.hidden && !found) say(list, none.textContent);   // 초점이 입력에 있어 보이는 글만으로는 알 수 없다
  none.hidden = found;
}
/** 서버에서 받은 항목으로 바뀌면 부른다. */
export function watch(list, run) {
  const eye = new MutationObserver(() => { if (list.ariaBusy !== 'true') run(); });
  eye.observe(list, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-busy'] });
  return () => eye.disconnect();
}
