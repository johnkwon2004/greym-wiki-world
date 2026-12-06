// 품질 3단계 + FPS 기반 자동 하향
export type Level = 0 | 1 | 2;
export const LEVEL_NAMES = ['낮음', '보통', '높음'] as const;

export interface Preset { dpr: number; shadows: boolean; shadowSize: number; roomLights: boolean }
export const PRESETS: Record<Level, Preset> = {
  0: { dpr: 1, shadows: false, shadowSize: 512, roomLights: false },
  1: { dpr: 1.5, shadows: true, shadowSize: 1024, roomLights: true },
  2: { dpr: 2, shadows: true, shadowSize: 2048, roomLights: true },
};

export const isMobile = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;

export class Quality {
  level: Level;
  readonly target: number;
  fps = 0;
  auto = true;
  private warmup = 5;
  private frames = 0;
  private time = 0;
  private fpsFrames = 0;
  private fpsTime = 0;

  constructor(start?: Level) {
    this.target = isMobile ? 30 : 60;
    this.level = start ?? (isMobile ? 0 : 2);
  }

  /** 매 프레임 호출. 품질을 낮춰야 하면 true. */
  tick(dt: number): boolean {
    this.fpsFrames++; this.fpsTime += dt;
    if (this.fpsTime >= 0.5) { this.fps = this.fpsFrames / this.fpsTime; this.fpsFrames = 0; this.fpsTime = 0; }
    if (!this.auto || this.level === 0) return false;
    if (dt > 0.5) return false; // 탭 전환 등으로 생긴 긴 멈춤은 무시
    if (this.warmup > 0) { this.warmup -= dt; return false; }
    this.frames++; this.time += dt;
    if (this.time < 3) return false;
    const avg = this.frames / this.time;
    this.frames = 0; this.time = 0;
    if (avg < this.target * 0.85) {
      this.level = (this.level - 1) as Level;
      this.warmup = 4;
      return true;
    }
    return false;
  }

  set(level: Level) { this.level = level; this.auto = false; }
}
