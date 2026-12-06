// 키보드·마우스·터치(가상 조이스틱) 입력
export class Input {
  move = { x: 0, y: 0 }; // x: 오른쪽+, y: 앞+
  run = false;
  look = { dx: 0, dy: 0 };
  zoom = 0;
  enabled = true;
  private keys = new Set<string>();
  private joyId: number | null = null;
  private joyOrigin = { x: 0, y: 0 };
  private joyVec = { x: 0, y: 0 };
  private lookId: number | null = null;
  private last = { x: 0, y: 0 };
  private joyEl: HTMLDivElement;
  private joyKnob: HTMLElement;
  onKey: (code: string) => void = () => {};

  constructor(el: HTMLElement, root: HTMLElement) {
    this.joyEl = document.createElement('div');
    this.joyEl.id = 'joy';
    this.joyEl.className = 'hidden';
    this.joyEl.innerHTML = '<i></i>';
    root.append(this.joyEl);
    this.joyKnob = this.joyEl.querySelector('i')!;

    addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.closest?.('input, textarea')) return;
      this.keys.add(e.code);
      if (!e.repeat) this.onKey(e.code);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    el.addEventListener('pointerdown', (e) => this.down(e));
    addEventListener('pointermove', (e) => this.moveP(e));
    addEventListener('pointerup', (e) => this.up(e));
    addEventListener('pointercancel', (e) => this.up(e));
    el.addEventListener('wheel', (e) => { this.zoom += Math.sign(e.deltaY) * 0.6; e.preventDefault(); }, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private down(e: PointerEvent) {
    if (!this.enabled) return;
    if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.45 && this.joyId === null) {
      this.joyId = e.pointerId;
      this.joyOrigin = { x: e.clientX, y: e.clientY };
      this.joyVec = { x: 0, y: 0 };
      this.joyEl.style.left = `${e.clientX}px`;
      this.joyEl.style.top = `${e.clientY}px`;
      this.joyKnob.style.transform = '';
      this.joyEl.classList.remove('hidden');
      document.getElementById('joy-hint')?.remove();
    } else if (this.lookId === null) {
      this.lookId = e.pointerId;
      this.last = { x: e.clientX, y: e.clientY };
    }
  }
  private moveP(e: PointerEvent) {
    if (e.pointerId === this.joyId) {
      let dx = e.clientX - this.joyOrigin.x, dy = e.clientY - this.joyOrigin.y;
      const len = Math.hypot(dx, dy), max = 50;
      if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
      this.joyVec = { x: dx / max, y: -dy / max };
      this.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    } else if (e.pointerId === this.lookId) {
      this.look.dx += e.clientX - this.last.x;
      this.look.dy += e.clientY - this.last.y;
      this.last = { x: e.clientX, y: e.clientY };
    }
  }
  private up(e: PointerEvent) {
    if (e.pointerId === this.joyId) { this.joyId = null; this.joyVec = { x: 0, y: 0 }; this.joyEl.classList.add('hidden'); }
    if (e.pointerId === this.lookId) this.lookId = null;
  }

  /** 프레임마다 호출해 move/run 계산 */
  update() {
    const k = this.keys;
    let x = 0, y = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    const kl = Math.hypot(x, y);
    if (kl > 0) { x /= kl; y /= kl; }
    this.run = k.has('ShiftLeft') || k.has('ShiftRight');
    if (this.joyId !== null) {
      x = this.joyVec.x; y = this.joyVec.y;
      this.run = Math.hypot(x, y) > 0.92;
    }
    if (!this.enabled) { x = 0; y = 0; }
    this.move = { x, y };
  }

  consumeLook() { const l = this.look; this.look = { dx: 0, dy: 0 }; return this.enabled ? l : { dx: 0, dy: 0 }; }
  consumeZoom() { const z = this.zoom; this.zoom = 0; return z; }
  reset() { this.keys.clear(); this.joyId = null; this.lookId = null; this.joyEl.classList.add('hidden'); }
}
