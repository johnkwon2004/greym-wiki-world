import { wiki } from './wiki';
import type { RoomId } from '../shared/layout';
import type { ProgressDto } from './api';

// 읽음·도장 진행도. 서버(DB)가 기준이고, 여기는 화면 표시와 임시 보관용.
const KEY = 'greym.progress.v1';

export class Progress {
  reads = new Set<string>();
  stamps = new Set<RoomId>();
  visits = new Map<string, number>();
  completedAt: string | null = null;
  pendingReads = new Set<string>(); // 서버에 아직 못 보낸 읽음
  onChange: () => void = () => {};

  constructor() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
      for (const r of s.reads ?? []) this.reads.add(r);
      for (const r of s.pending ?? []) this.pendingReads.add(r);
      this.completedAt = s.completedAt ?? null;
    } catch { /* 무시 */ }
    this.recompute();
  }

  save() { localStorage.setItem(KEY, JSON.stringify({ reads: [...this.reads], pending: [...this.pendingReads], completedAt: this.completedAt })); }

  /** 화면 표시용 도장 계산(서버 결과가 오면 덮어씀) */
  recompute() {
    for (const r of wiki.rooms) if (r.core.length && r.core.every((id) => this.reads.has(id))) this.stamps.add(r.id);
  }

  markRead(id: string) {
    const before = new Set(this.stamps);
    this.reads.add(id);
    this.pendingReads.add(id);
    this.recompute();
    if (this.complete && !this.completedAt) this.completedAt = new Date().toISOString();
    this.save();
    this.onChange();
    return [...this.stamps].filter((s) => !before.has(s));
  }

  /** 서버 결과로 덮어쓰기(서버가 기준) */
  applyServer(p: ProgressDto) {
    for (const r of p.reads) { this.reads.add(r); this.pendingReads.delete(r); }
    this.stamps = new Set(p.stamps as RoomId[]);
    this.recompute();
    this.completedAt = p.completedAt ?? (this.complete ? this.completedAt ?? new Date().toISOString() : null);
    this.save();
    this.onChange();
  }

  roomCount(id: RoomId) { const r = wiki.rooms.find((x) => x.id === id)!; return { read: r.core.filter((d) => this.reads.has(d)).length, total: r.core.length }; }
  get complete() { return wiki.rooms.every((r) => this.stamps.has(r.id)); }
}
