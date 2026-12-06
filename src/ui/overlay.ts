// 3D 위에 띄우는 HTML 패널(한 번에 하나)
let current: { el: HTMLElement; onClose?: () => void } | null = null;
export const overlayState = { open: false, onChange: (_open: boolean) => {} };

export function openOverlay(content: HTMLElement, onClose?: () => void) {
  closeOverlay();
  const el = document.createElement('div');
  el.className = 'overlay';
  el.addEventListener('pointerdown', (e) => { if (e.target === el) closeOverlay(); });
  el.append(content);
  document.getElementById('app')!.append(el);
  current = { el, onClose };
  overlayState.open = true;
  overlayState.onChange(true);
  content.querySelector<HTMLElement>('[autofocus]')?.focus();
  return el;
}

export function closeOverlay() {
  if (!current) return;
  const c = current;
  current = null;
  c.el.remove();
  c.onClose?.();
  overlayState.open = false;
  overlayState.onChange(false);
  (document.getElementById('scene') as HTMLElement | null)?.focus();
}

addEventListener('keydown', (e) => { if (e.key === 'Escape' && current) { e.preventDefault(); closeOverlay(); } });

export function h(html: string) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
}
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function panel(title: string, sub: string, body: HTMLElement | string) {
  const p = h(`<section class="panel" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <header><div class="h">${sub}<h2>${esc(title)}</h2></div><button class="x" type="button" aria-label="닫기">✕</button></header>
    <div class="body"></div></section>`);
  p.querySelector('.x')!.addEventListener('click', () => closeOverlay());
  const b = p.querySelector('.body')!;
  if (typeof body === 'string') b.innerHTML = body; else b.append(body);
  return p;
}
