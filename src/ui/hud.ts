import type { AreaId } from '../../shared/layout';
import { roomMeta } from '../wiki';

const el = (html: string) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement; };

export class Hud {
  root: HTMLElement;
  areaChip: HTMLElement;
  buttons: HTMLElement;
  prompt: HTMLButtonElement;
  toast: HTMLElement;
  notice: HTMLElement;
  badge: HTMLElement;
  private toastTimer = 0;
  private noticeTimer = 0;

  constructor(root: HTMLElement, touch: boolean) {
    this.root = root;
    const top = el(`<div id="hud-top" class="hud"><div id="area-chip" class="chip"><span class="dot"></span><span class="n">로비</span></div><div id="hud-buttons"></div></div>`);
    this.areaChip = top.querySelector('#area-chip')!;
    this.buttons = top.querySelector('#hud-buttons')!;
    this.prompt = el(`<button id="prompt" class="hidden" type="button"></button>`) as HTMLButtonElement;
    this.toast = el(`<div id="toast"><div class="name"></div><div class="intro"></div><div class="line"></div></div>`);
    this.notice = el(`<div id="notice" role="status" aria-live="polite"></div>`);
    this.badge = el(`<div id="badge"></div>`);
    root.append(top, this.prompt, this.toast, this.notice, this.badge);
    if (touch) root.append(el(`<div id="joy-hint">여기를 눌러<br>움직이기</div>`));
    else root.append(el(`<div id="help"><b>W A S D</b> 이동 · <b>Shift</b> 달리기 · <b>끌기</b> 둘러보기 · <b>E</b> 읽기 · <b>M</b> 지도</div>`));
  }

  addButton(label: string, icon: string, onClick: () => void) {
    const b = el(`<button class="icon-btn" type="button"><span aria-hidden="true">${icon}</span><span class="label">${label}</span><span class="count"></span></button>`) as HTMLButtonElement;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', onClick);
    this.buttons.append(b);
    return b;
  }

  setArea(id: AreaId) {
    const m = roomMeta(id);
    this.areaChip.querySelector('.n')!.textContent = m.name;
    (this.areaChip.querySelector('.dot') as HTMLElement).style.background = m.color;
  }

  showRoomIntro(id: AreaId) {
    const m = roomMeta(id);
    this.toast.querySelector('.name')!.textContent = m.name;
    this.toast.querySelector('.intro')!.textContent = m.intro;
    (this.toast.querySelector('.line') as HTMLElement).style.background = m.color;
    this.toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('show'), 2600);
  }

  say(text: string, ms = 2600) {
    this.notice.textContent = text;
    this.notice.classList.add('show');
    clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => this.notice.classList.remove('show'), ms);
  }

  setPrompt(text: string | null, touch: boolean) {
    if (!text) { this.prompt.classList.add('hidden'); return; }
    this.prompt.innerHTML = `${touch ? '' : '<kbd>E</kbd>'}<span class="t"></span>`;
    this.prompt.querySelector('.t')!.textContent = text;
    this.prompt.classList.remove('hidden');
  }
}
