import * as THREE from 'three/webgpu';

export const FONT = "'Pretendard Variable', Pretendard, sans-serif";

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 줄바꿈(한글은 글자 단위) */
export function wrap(g: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/(\s+)/)) {
    const test = line + word;
    if (g.measureText(test).width <= maxW) { line = test; continue; }
    if (line.trim()) lines.push(line.trim());
    line = word.trimStart();
    while (g.measureText(line).width > maxW) {
      let i = line.length;
      while (i > 1 && g.measureText(line.slice(0, i)).width > maxW) i--;
      lines.push(line.slice(0, i));
      line = line.slice(i);
    }
  }
  if (line.trim()) lines.push(line.trim());
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = lines[maxLines - 1].replace(/.$/, '…');
  }
  return lines;
}

export function woodTexture(base = '#c9a77f') {
  const tex = canvasTexture(512, 512, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, 512, 512);
    const rows = 8;
    for (let r = 0; r < rows; r++) {
      const y = (r * 512) / rows;
      const off = (r % 2) * 180 + (r * 97) % 120;
      for (let x = -off; x < 512; x += 300) {
        const shade = ((r * 31 + x) % 7) / 7;
        g.fillStyle = `rgba(${shade > .5 ? '255,240,220' : '90,60,30'},${0.05 + shade * 0.05})`;
        g.fillRect(x, y, 300, 512 / rows);
        g.fillStyle = 'rgba(70,45,25,.25)';
        g.fillRect(x, y, 2, 512 / rows);
      }
      g.fillStyle = 'rgba(70,45,25,.28)';
      g.fillRect(0, y, 512, 2);
      for (let i = 0; i < 6; i++) {
        g.strokeStyle = 'rgba(90,60,30,.06)';
        g.beginPath();
        const yy = y + 6 + i * 9;
        g.moveTo(0, yy);
        g.bezierCurveTo(150, yy + 4, 350, yy - 4, 512, yy);
        g.stroke();
      }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function concreteTexture(base = '#ebe5dc') {
  const tex = canvasTexture(256, 256, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '120,105,90'},${rnd() * 0.06})`;
      g.fillRect(rnd() * 256, rnd() * 256, 2, 2);
    }
    g.fillStyle = 'rgba(120,105,90,.12)';
    g.fillRect(0, 0, 256, 1); g.fillRect(0, 0, 1, 256);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
