import { wiki } from './wiki';
import type { RoomId } from '../shared/layout';

// 읽음·도장 진행도. 서버(DB)가 기준이고, 여기는 화면 표시와 임시 보관용.
const KEY = 'greym.progress.v1';

export class Progress {
  reads = new Set<string>();
  stamps = new Set<RoomId>();
  visits = new Map<string, number>();
  pendingReads = new Set<string>(); // 서버에 아직 못 보낸 읽음
  onChange: () => void = () => {};

  constructor() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
      for (const r of s.reads ?? []) this.reads.add(r);
      for (const r of s.pending ?? []) this.pendingReads.add(r);
    } catch { /* 무시 */ }
    this.recompute();
  }

  save() { localStorage.setItem(KEY, JSON.stringify({ reads: [...this.reads], pending: [...this.pendingReads] })); }

  /** 화면 표시용 도장 계산(서버 결과가 오면 덮어씀) */
  recompute() {
    for (const r of wiki.rooms) if (r.core.length && r.core.every((id) => this.reads.has(id))) this.stamps.add(r.id);
  }

  markRead(id: string) {
    const before = new Set(this.stamps);
    this.reads.add(id);
    this.recompute();
    this.save();
    this.onChange();
    return [...this.stamps].filter((s) => !before.has(s));
  }

  roomCount(id: RoomId) { const r = wiki.rooms.find((x) => x.id === id)!; return { read: r.core.filter((d) => this.reads.has(d)).length, total: r.core.length }; }
  get complete() { return wiki.rooms.every((r) => this.stamps.has(r.id)); }
}
