import * as THREE from 'three';
import type { AlpineTimeOfDay } from '../types';

/**
 * High-resolution procedural PBR texture suite:
 * - Authentic BMW Roundel emblem & Start/Stop button cap
 * - Metallic car-paint micro-flake normal/roughness maps
 * - Perforated Nappa leather & twill carbon fiber
 * - Brushed aluminum & drilled steel brake rotor
 * - Detailed asphalt road with gritty dust shoulders & wear tracks
 * - Realistic alpine rock/slate/snow detail textures & sand/gravel grain
 * - Hairpin chevron corner sign texture
 * - 2048x1024 HDR-feel Alpine Sky Panorama with sunlit clouds & distant ridges
 * - Volumetric smoke & sand-dust cloud puffs + contact shadow
 * - Live curved BMW iDrive dual display canvas
 */

export function createBmwLogoTexture(size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  ctx.clearRect(0, 0, size, size);

  const chromeGrad = ctx.createLinearGradient(0, 0, size, size);
  chromeGrad.addColorStop(0, '#ffffff');
  chromeGrad.addColorStop(0.24, '#8d96a1');
  chromeGrad.addColorStop(0.48, '#f5f8fc');
  chromeGrad.addColorStop(0.75, '#59616a');
  chromeGrad.addColorStop(1, '#e6eaef');

  ctx.beginPath();
  ctx.arc(c, c, c * 0.985, 0, Math.PI * 2);
  ctx.fillStyle = chromeGrad;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(c, c, c * 0.92, 0, Math.PI * 2);
  ctx.fillStyle = '#040507';
  ctx.fill();

  const ringSheen = ctx.createRadialGradient(c * 0.72, c * 0.54, size * 0.04, c, c, c * 0.92);
  ringSheen.addColorStop(0, 'rgba(255,255,255,0.28)');
  ringSheen.addColorStop(0.45, 'rgba(255,255,255,0.04)');
  ringSheen.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.beginPath();
  ctx.arc(c, c, c * 0.92, 0, Math.PI * 2);
  ctx.fillStyle = ringSheen;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(c, c, c * 0.61, 0, Math.PI * 2);
  ctx.fillStyle = chromeGrad;
  ctx.fill();

  const rInner = c * 0.57;
  // Quadrants
  const qColors = ['#1c69d4', '#ffffff', '#1c69d4', '#ffffff'];
  const qStarts = [Math.PI, Math.PI * 1.5, 0, Math.PI * 0.5];
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.arc(c, c, rInner, qStarts[i], qStarts[i] + Math.PI * 0.5);
    ctx.closePath();
    ctx.fillStyle = qColors[i];
    ctx.fill();
  }

  ctx.strokeStyle = '#dde2e8';
  ctx.lineWidth = size * 0.017;
  ctx.beginPath();
  ctx.moveTo(c - rInner, c);
  ctx.lineTo(c + rInner, c);
  ctx.moveTo(c, c - rInner);
  ctx.lineTo(c, c + rInner);
  ctx.stroke();

  const dome = ctx.createRadialGradient(c * 0.78, c * 0.66, size * 0.02, c, c, rInner);
  dome.addColorStop(0, 'rgba(255,255,255,0.46)');
  dome.addColorStop(0.48, 'rgba(255,255,255,0.05)');
  dome.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.beginPath();
  ctx.arc(c, c, rInner, 0, Math.PI * 2);
  ctx.fillStyle = dome;
  ctx.fill();

  const textRadius = c * 0.765;
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(size * 0.145)}px "Plus Jakarta Sans", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const drawChar = (char: string, angleRad: number) => {
    ctx.save();
    ctx.translate(c + Math.cos(angleRad) * textRadius, c + Math.sin(angleRad) * textRadius);
    ctx.rotate(angleRad + Math.PI / 2);
    ctx.fillText(char, 0, 0);
    ctx.restore();
  };
  drawChar('B', -Math.PI * 0.74);
  drawChar('M', -Math.PI * 0.5);
  drawChar('W', -Math.PI * 0.26);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createStartButtonFaceTexture(size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  const grad = ctx.createRadialGradient(c * 0.68, c * 0.58, size * 0.04, c, c, c);
  grad.addColorStop(0, '#5aa0f8');
  grad.addColorStop(0.42, '#1c69d4');
  grad.addColorStop(0.84, '#004f8c');
  grad.addColorStop(1, '#002747');
  ctx.beginPath();
  ctx.arc(c, c, c, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(c, c, c * 0.85, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.48)';
  ctx.lineWidth = size * 0.02;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(size * 0.145)}px "Barlow Condensed", Arial, sans-serif`;
  ctx.fillText('START', c, c - size * 0.125);
  ctx.font = `600 ${Math.round(size * 0.08)}px "Plus Jakarta Sans", Arial, sans-serif`;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText('ENGINE', c, c + size * 0.02);

  ctx.strokeStyle = 'rgba(255,255,255,0.52)';
  ctx.lineWidth = size * 0.008;
  ctx.beginPath();
  ctx.moveTo(c - size * 0.18, c + size * 0.11);
  ctx.lineTo(c + size * 0.18, c + size * 0.11);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = `600 ${Math.round(size * 0.1)}px "Barlow Condensed", Arial, sans-serif`;
  ctx.fillText('STOP', c, c + size * 0.21);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Micro metallic paint flake bump/roughness map for ultra-real automotive clearcoat depth */
export function createCarPaintFlakeTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 105 + Math.floor(Math.random() * 68);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return tex;
}

export function createLeatherTexture(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = '#111419';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);

  // Subtle leather pebble grain
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 0.8 + Math.random() * 1.4;
    const v = 14 + Math.floor(Math.random() * 16);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bv = 110 + Math.floor(Math.random() * 90);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Fine perforated sport leather dimples
  for (let y = 8; y < size; y += 16) {
    for (let x = 8; x < size; x += 16) {
      const ox = (y / 16) % 2 === 0 ? 0 : 8;
      ctx.fillStyle = '#060709';
      ctx.beginPath();
      ctx.arc((x + ox) % size, y, 1.4, 0, Math.PI * 2);
      ctx.fill();
      bCtx.fillStyle = '#202020';
      bCtx.beginPath();
      bCtx.arc((x + ox) % size, y, 1.6, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);
  return { map, bumpMap };
}

export function createBrakeRotorTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const m = size / 2;

  ctx.fillStyle = '#7e8690';
  ctx.fillRect(0, 0, size, size);

  // Concentric brushed steel rotor grooves
  for (let r = 42; r < 124; r += 3) {
    ctx.strokeStyle = r % 6 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(20,24,30,0.26)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(m, m, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Dark inner hat
  ctx.fillStyle = '#1b1f26';
  ctx.beginPath();
  ctx.arc(m, m, 44, 0, Math.PI * 2);
  ctx.fill();

  // Cross-drilled M ceramic ventilation holes
  ctx.fillStyle = '#0e1116';
  for (let i = 0; i < 18; i++) {
    const baseAngle = (i / 18) * Math.PI * 2;
    for (let j = 0; j < 3; j++) {
      const rr = 60 + j * 22;
      const a = baseAngle + j * 0.08;
      ctx.beginPath();
      ctx.arc(m + Math.cos(a) * rr, m + Math.sin(a) * rr, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTireTreadTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#606060';
  ctx.fillRect(0, 0, size, size);

  // Sport tire circumferential grooves + angled sipes
  ctx.fillStyle = '#181818';
  for (const x of [52, 108, 148, 204]) {
    ctx.fillRect(x, 0, 12, size);
  }
  ctx.strokeStyle = '#202020';
  ctx.lineWidth = 5;
  for (let y = 0; y < size; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(100, y + 18);
    ctx.moveTo(256, y);
    ctx.lineTo(156, y + 18);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  return tex;
}

export function createCarbonFiberTexture(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 128;
  const cMap = document.createElement('canvas');
  cMap.width = size;
  cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  ctx.fillStyle = '#0c0e12';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#404040';
  bCtx.fillRect(0, 0, size, size);

  const step = 16;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const parity = ((x / step) + (y / step)) % 2 === 0;
      const g = ctx.createLinearGradient(x, y, x + step, y + step);
      if (parity) {
        g.addColorStop(0, '#14171d');
        g.addColorStop(0.5, '#303640');
        g.addColorStop(1, '#0e1015');
      } else {
        g.addColorStop(0, '#0b0d11');
        g.addColorStop(0.5, '#1e242d');
        g.addColorStop(1, '#101318');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x, y, step, step);
      bCtx.fillStyle = parity ? '#c8c8c8' : '#585858';
      bCtx.fillRect(x + 1, y + 1, step - 2, step - 2);
    }
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(8, 8);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(8, 8);
  bumpMap.anisotropy = 4;
  return { map, bumpMap };
}

/** Realistic dark honeycomb radiator & intercooler mesh texture behind BMW twin kidneys */
export function createRadiatorGrilleTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#05070a';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#1b2028';
  ctx.lineWidth = 2;
  const step = 16;
  for (let y = 0; y <= size; y += step) {
    for (let x = 0; x <= size; x += step) {
      const ox = (y / step) % 2 === 0 ? 0 : step * 0.5;
      ctx.beginPath();
      ctx.moveTo(x + ox, y - 5);
      ctx.lineTo(x + ox + 6, y);
      ctx.lineTo(x + ox + 6, y + 6);
      ctx.lineTo(x + ox, y + 11);
      ctx.lineTo(x + ox - 6, y + 6);
      ctx.lineTo(x + ox - 6, y);
      ctx.closePath();
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 6);
  return tex;
}

/** Authentic BMW M4 Competition rear decklid emblem texture */
export function createM4DeckBadgeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);

  // Subtle M diagonal stripes
  const stripes = ['#4d90e8', '#1c69d4', '#e6eaef'];
  stripes.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(16 + i * 16, 48);
    ctx.lineTo(30 + i * 16, 16);
    ctx.lineTo(42 + i * 16, 16);
    ctx.lineTo(28 + i * 16, 48);
    ctx.closePath();
    ctx.fill();
  });

  ctx.fillStyle = '#e6eaef';
  ctx.font = 'italic 800 36px "Barlow Condensed", Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('M4', 76, 34);
  ctx.fillStyle = '#9aa2ac';
  ctx.font = '700 13px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('COMPETITION', 132, 36);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Crisp German/Euro DIN rear license plate with custom user name */
export function renderLicensePlateToCanvas(canvas: HTMLCanvasElement, rawText: string): void {
  const w = canvas.width;
  const h = canvas.height;
  const pctx = canvas.getContext('2d');
  if (!pctx) return;

  const clean = (rawText || 'M · M4 G82').toUpperCase().slice(0, 11);

  pctx.fillStyle = '#edf2f7';
  pctx.fillRect(0, 0, w, h);

  // Subtle vertical metallic sheen
  const sheen = pctx.createLinearGradient(0, 0, 0, h);
  sheen.addColorStop(0, 'rgba(255,255,255,0.45)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(180,192,208,0.22)');
  pctx.fillStyle = sheen;
  pctx.fillRect(0, 0, w, h);

  // Bavarian Blue Euro band
  pctx.fillStyle = '#1c69d4';
  pctx.fillRect(0, 0, 56, h);

  // Euro circle stars ring (subtle crisp white ring)
  pctx.strokeStyle = 'rgba(255,255,255,0.85)';
  pctx.lineWidth = 1.8;
  pctx.setLineDash([2.5, 4.5]);
  pctx.beginPath();
  pctx.arc(28, 30, 13, 0, Math.PI * 2);
  pctx.stroke();
  pctx.setLineDash([]);

  pctx.fillStyle = '#ffffff';
  pctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
  pctx.textAlign = 'center';
  pctx.textBaseline = 'alphabetic';
  pctx.fillText('D', 28, 88);

  // Embossed plate border
  pctx.strokeStyle = '#0b0e14';
  pctx.lineWidth = 6;
  pctx.strokeRect(3, 3, w - 6, h - 6);

  // Auto-fit stamped plate text cleanly within remaining width
  let fontSize = 58;
  pctx.font = `800 ${fontSize}px "Barlow Condensed", "Plus Jakarta Sans", sans-serif`;
  while (pctx.measureText(clean).width > w - 84 && fontSize > 30) {
    fontSize -= 2;
    pctx.font = `800 ${fontSize}px "Barlow Condensed", "Plus Jakarta Sans", sans-serif`;
  }

  pctx.fillStyle = '#0a0d12';
  pctx.textAlign = 'center';
  pctx.textBaseline = 'middle';
  pctx.fillText(clean, 56 + (w - 56) / 2, h / 2 + 2);
}

/** High-resolution asphalt texture with dusty sand/gravel edges & bump detail */
export function createRoadTexture(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = w;
  rCanvas.height = h;
  const rCtx = rCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = w;
  bCanvas.height = h;
  const bCtx = bCanvas.getContext('2d')!;

  // Rich alpine charcoal asphalt
  ctx.fillStyle = '#181c22';
  ctx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#b0b0b0';
  rCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Subtle tire wear sheen tracks
  for (const tx of [0.28, 0.41, 0.59, 0.72]) {
    const grad = ctx.createLinearGradient(tx * w - 50, 0, tx * w + 50, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.5, 'rgba(8,10,14,0.42)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(tx * w - 50, 0, 100, h);

    const rGrad = rCtx.createLinearGradient(tx * w - 50, 0, tx * w + 50, 0);
    rGrad.addColorStop(0, 'rgba(180,180,180,0)');
    rGrad.addColorStop(0.5, 'rgba(80,80,80,0.72)');
    rGrad.addColorStop(1, 'rgba(180,180,180,0)');
    rCtx.fillStyle = rGrad;
    rCtx.fillRect(tx * w - 50, 0, 100, h);
  }

  // Asphalt mineral aggregate & micro-cracks
  for (let i = 0; i < 65000; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const v = 18 + Math.floor(Math.random() * 52);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
    const bv = 70 + Math.floor(Math.random() * 115);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, 2, 2);
  }

  // Realistic wind-blown desert/mountain sand dust encroaching onto road edges!
  for (const edge of [0, 1]) {
    const grad = ctx.createLinearGradient(
      edge === 0 ? 0 : w,
      0,
      edge === 0 ? 155 : w - 155,
      0
    );
    grad.addColorStop(0, 'rgba(196, 178, 150, 0.72)');
    grad.addColorStop(0.35, 'rgba(176, 158, 132, 0.34)');
    grad.addColorStop(1, 'rgba(176, 158, 132, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(edge === 0 ? 0 : w - 155, 0, 155, h);
  }

  // Scattered sand grains & fine gravel along shoulders
  for (let i = 0; i < 12000; i++) {
    const onLeft = Math.random() > 0.5;
    const spread = Math.pow(Math.random(), 2.2) * 145;
    const x = onLeft ? spread : w - spread;
    const y = Math.random() * h;
    const shade = 165 + Math.floor(Math.random() * 55);
    ctx.fillStyle = `rgba(${shade}, ${Math.round(shade * 0.91)}, ${Math.round(shade * 0.78)}, 0.65)`;
    ctx.fillRect(x, y, 2 + Math.random() * 2, 2 + Math.random() * 2);
  }

  // Crisp alpine white shoulder edge lines (slightly weathered by sand)
  ctx.fillStyle = 'rgba(235, 240, 245, 0.85)';
  ctx.fillRect(52, 0, 16, h);
  ctx.fillRect(w - 68, 0, 16, h);

  // Dashed white center line
  ctx.fillStyle = 'rgba(226, 232, 238, 0.88)';
  for (let y = 24; y < h; y += 160) {
    ctx.fillRect(w / 2 - 8, y, 16, 86);
  }

  // Subtle shoulder apex kerbs (crisp white & Bavarian blue racing touch)
  for (let y = 0; y < h; y += 128) {
    ctx.fillStyle = (y / 128) % 2 === 0 ? 'rgba(238, 242, 246, 0.88)' : 'rgba(28, 105, 212, 0.88)';
    ctx.fillRect(0, y, 18, 128);
    ctx.fillRect(w - 18, y, 18, 128);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  return { map, roughnessMap, bumpMap };
}

/** Realistic layered alpine rock/slate/shale detail texture for mountain cliffs */
export function createRockDetailTexture(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = '#9aa0a6';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Horizontal sedimentary cliff strata
  for (let y = 0; y < size; y += 6) {
    const shade = 128 + Math.sin(y * 0.08) * 28 + (Math.random() - 0.5) * 32;
    ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 5})`;
    ctx.fillRect(0, y, size, 6 + Math.random() * 4);
    bCtx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
    bCtx.fillRect(0, y, size, 6 + Math.random() * 4);
  }

  // Cracked mineral grain & pebble flecks
  for (let i = 0; i < 24000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 90 + Math.floor(Math.random() * 110);
    ctx.fillStyle = `rgba(${v},${v},${v},0.28)`;
    ctx.fillRect(x, y, 2 + Math.random() * 4, 2 + Math.random() * 3);
    bCtx.fillStyle = `rgba(${v},${v},${v},0.42)`;
    bCtx.fillRect(x, y, 2 + Math.random() * 4, 2);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(18, 18);

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(18, 18);
  return { map, bumpMap };
}

/** Crisp black/white/blue chevron hairpin warning sign */
export function createChevronSignTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090b0f';
  ctx.fillRect(0, 0, 256, 192);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 182);

  // Left-pointing bold chevron arrow for left cliff hairpin
  ctx.fillStyle = '#1c69d4';
  ctx.beginPath();
  ctx.moveTo(188, 26);
  ctx.lineTo(126, 26);
  ctx.lineTo(54, 96);
  ctx.lineTo(126, 166);
  ctx.lineTo(188, 166);
  ctx.lineTo(116, 96);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(212, 26);
  ctx.lineTo(182, 26);
  ctx.lineTo(110, 96);
  ctx.lineTo(182, 166);
  ctx.lineTo(212, 166);
  ctx.lineTo(140, 96);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Dense soft volumetric white tire smoke puff with multi-lobe organic cloud silhouette */
export function createSmokeTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const lobes = [
    { x: 128, y: 128, r: 96, a: 0.65 },
    { x: 96, y: 118, r: 66, a: 0.5 },
    { x: 158, y: 112, r: 68, a: 0.48 },
    { x: 118, y: 154, r: 64, a: 0.45 },
    { x: 146, y: 150, r: 60, a: 0.42 },
  ];
  for (const l of lobes) {
    const grad = ctx.createRadialGradient(l.x, l.y, 4, l.x, l.y, l.r);
    grad.addColorStop(0, `rgba(248, 251, 255, ${l.a})`);
    grad.addColorStop(0.42, `rgba(222, 232, 245, ${l.a * 0.58})`);
    grad.addColorStop(1, 'rgba(195, 208, 224, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Warm alpine sand/gravel dust puff kicked up from road shoulder during drifting */
export function createSandDustTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const lobes = [
    { x: 128, y: 132, r: 98, a: 0.62 },
    { x: 92, y: 122, r: 70, a: 0.45 },
    { x: 162, y: 120, r: 72, a: 0.44 },
  ];
  for (const l of lobes) {
    const grad = ctx.createRadialGradient(l.x, l.y, 4, l.x, l.y, l.r);
    grad.addColorStop(0, `rgba(220, 200, 170, ${l.a})`);
    grad.addColorStop(0.45, `rgba(188, 168, 140, ${l.a * 0.55})`);
    grad.addColorStop(1, 'rgba(155, 138, 114, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  const grad = ctx.createRadialGradient(c, c, 10, c, c, c);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.92)');
  grad.addColorStop(0.52, 'rgba(0, 0, 0, 0.48)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

/**
 * 2048x1024 High-Dynamic-Range style Alpine Sky Panorama supporting Midday, Golden Hour & Night.
 */
export function createAlpineSkyTexture(timeOfDay: AlpineTimeOfDay = 'midday'): THREE.CanvasTexture {
  const w = 2048;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  if (timeOfDay === 'night') {
    skyGrad.addColorStop(0.0, '#010308');
    skyGrad.addColorStop(0.24, '#040a16');
    skyGrad.addColorStop(0.42, '#0a182e');
    skyGrad.addColorStop(0.50, '#182b47');
    skyGrad.addColorStop(0.56, '#0d1522');
    skyGrad.addColorStop(0.76, '#05080d');
    skyGrad.addColorStop(1.0, '#020305');
  } else if (timeOfDay === 'golden_hour') {
    skyGrad.addColorStop(0.0, '#08172e');
    skyGrad.addColorStop(0.22, '#17365e');
    skyGrad.addColorStop(0.39, '#4c6d94');
    skyGrad.addColorStop(0.48, '#c2b09c');
    skyGrad.addColorStop(0.51, '#f4dec2');
    skyGrad.addColorStop(0.56, '#758296');
    skyGrad.addColorStop(0.75, '#1d2430');
    skyGrad.addColorStop(1.0, '#06090e');
  } else {
    skyGrad.addColorStop(0.0, '#041226'); // Deep stratospheric alpine blue
    skyGrad.addColorStop(0.22, '#0d2e5c'); // Crisp Bavarian sky
    skyGrad.addColorStop(0.38, '#3668aa'); // Bright mid sky
    skyGrad.addColorStop(0.47, '#8db4dc'); // Atmospheric Rayleigh band
    skyGrad.addColorStop(0.505, '#eef3f9'); // Radiant mountain horizon haze
    skyGrad.addColorStop(0.55, '#8699b0'); // Distant valley mist
    skyGrad.addColorStop(0.72, '#222b36'); // Dark slate lower reflections
    skyGrad.addColorStop(1.0, '#06090e'); // Ground occlusion bounce
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle crisp alpine starfield at night
  if (timeOfDay === 'night') {
    for (let s = 0; s < 420; s++) {
      const sx = ((s * 7919) % w);
      const sy = ((s * 3571) % Math.round(h * 0.44));
      const r = (s % 5 === 0) ? 1.5 : 0.9;
      ctx.fillStyle = `rgba(220, 235, 255, ${0.3 + (s % 7) * 0.1})`;
      ctx.fillRect(sx, sy, r, r);
    }
  }

  // Radiant sun or moon disc + atmospheric corona
  const sunX = w * 0.24;
  const sunY = timeOfDay === 'golden_hour' ? h * 0.455 : timeOfDay === 'night' ? h * 0.30 : h * 0.36;
  const corona = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, timeOfDay === 'night' ? 220 : 390);
  if (timeOfDay === 'night') {
    corona.addColorStop(0, 'rgba(235, 245, 255, 0.95)');
    corona.addColorStop(0.06, 'rgba(180, 210, 250, 0.35)');
    corona.addColorStop(0.32, 'rgba(65, 110, 175, 0.08)');
    corona.addColorStop(1, 'rgba(10, 24, 46, 0)');
  } else if (timeOfDay === 'golden_hour') {
    corona.addColorStop(0, 'rgba(255, 250, 236, 1.0)');
    corona.addColorStop(0.06, 'rgba(255, 224, 178, 0.9)');
    corona.addColorStop(0.22, 'rgba(225, 175, 128, 0.35)');
    corona.addColorStop(1, 'rgba(76, 109, 148, 0)');
  } else {
    corona.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    corona.addColorStop(0.045, 'rgba(255, 252, 245, 0.96)');
    corona.addColorStop(0.16, 'rgba(205, 224, 248, 0.45)');
    corona.addColorStop(0.42, 'rgba(110, 158, 220, 0.16)');
    corona.addColorStop(1, 'rgba(54, 104, 170, 0)');
  }
  ctx.fillStyle = corona;
  ctx.fillRect(0, 0, w, h);

  // Layered alpine clouds
  const cloudCount = timeOfDay === 'night' ? 32 : 65;
  for (let i = 0; i < cloudCount; i++) {
    const cx = ((i * 5113) % w);
    const cy = h * (0.12 + ((i * 97) % 100) * 0.0034);
    const rw = 90 + ((i * 173) % 260);
    const rh = 8 + ((i * 31) % 26);
    const distSun = Math.abs(cx - sunX) / w;
    const sunBoost = Math.max(0, 1 - distSun * 2.5);
    const alpha = (timeOfDay === 'night' ? 0.04 : 0.08) + ((i % 9) * 0.016) + sunBoost * 0.12;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, rh / rw);
    const cg = ctx.createRadialGradient(0, -rw * 0.18, 0, 0, 0, rw);
    if (timeOfDay === 'golden_hour') {
      cg.addColorStop(0, `rgba(255, 228, 198, ${alpha})`);
      cg.addColorStop(0.55, `rgba(195, 172, 165, ${alpha * 0.55})`);
      cg.addColorStop(1, 'rgba(90, 115, 150, 0)');
    } else if (timeOfDay === 'night') {
      cg.addColorStop(0, `rgba(80, 110, 150, ${alpha})`);
      cg.addColorStop(0.6, `rgba(30, 50, 80, ${alpha * 0.5})`);
      cg.addColorStop(1, 'rgba(10, 20, 35, 0)');
    } else {
      cg.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      cg.addColorStop(0.55, `rgba(218, 232, 248, ${alpha * 0.55})`);
      cg.addColorStop(1, 'rgba(140, 175, 220, 0)');
    }
    ctx.beginPath();
    ctx.arc(0, 0, rw, 0, Math.PI * 2);
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.restore();
  }

  // Painted distant alpine ridge silhouettes embedded in horizon
  for (let layer = 0; layer < 2; layer++) {
    ctx.beginPath();
    const baseLine = h * (0.502 + layer * 0.015);
    ctx.moveTo(0, h * 0.62);
    for (let x = 0; x <= w; x += 16) {
      const n =
        Math.sin(x * 0.008 + layer * 2.1) * 32 +
        Math.sin(x * 0.023 - layer * 1.4) * 18 +
        Math.cos(x * 0.052 + layer * 0.7) * 9;
      ctx.lineTo(x, baseLine - Math.abs(n) * (layer === 0 ? 1.15 : 0.72));
    }
    ctx.lineTo(w, h * 0.62);
    ctx.closePath();
    if (timeOfDay === 'night') {
      ctx.fillStyle = layer === 0 ? 'rgba(22, 34, 52, 0.78)' : 'rgba(12, 18, 28, 0.88)';
    } else if (timeOfDay === 'golden_hour') {
      ctx.fillStyle = layer === 0 ? 'rgba(128, 128, 152, 0.55)' : 'rgba(56, 62, 78, 0.72)';
    } else {
      ctx.fillStyle = layer === 0 ? 'rgba(142, 164, 194, 0.52)' : 'rgba(66, 82, 104, 0.65)';
    }
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

/**
 * Live curved BMW iDrive dual display canvas updated dynamically each frame.
 */
export class CockpitClusterCanvas {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 300;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.render({
      powered: false,
      bootSweep: 0,
      rpm: 0,
      speedKmh: 0,
      gearLabel: 'P',
      isSlowMo: false,
      driftDeg: 0,
    });
  }

  public render(state: {
    powered: boolean;
    bootSweep: number;
    rpm: number;
    speedKmh: number;
    gearLabel: string;
    isSlowMo: boolean;
    driftDeg: number;
    driveModeLabel?: string;
    exhaustOpen?: boolean;
  }): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = '#030508';
    ctx.fillRect(0, 0, w, h);

    if (!state.powered) {
      const offGrad = ctx.createLinearGradient(0, 0, w, h);
      offGrad.addColorStop(0, '#04060a');
      offGrad.addColorStop(0.5, '#0e131b');
      offGrad.addColorStop(1, '#040609');
      ctx.fillStyle = offGrad;
      ctx.fillRect(0, 0, w, h);
      this.texture.needsUpdate = true;
      return;
    }

    const topGlow = ctx.createLinearGradient(0, 0, w, 0);
    topGlow.addColorStop(0, '#000000');
    topGlow.addColorStop(0.25, '#1c69d4');
    topGlow.addColorStop(0.5, '#ffffff');
    topGlow.addColorStop(0.75, '#1c69d4');
    topGlow.addColorStop(1, '#000000');
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, w, 4);

    const bgGlow = ctx.createRadialGradient(290, 150, 20, 290, 150, 290);
    bgGlow.addColorStop(0, 'rgba(28, 105, 212, 0.28)');
    bgGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = bgGlow;
    ctx.fillRect(0, 0, w * 0.6, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(585, 26);
    ctx.lineTo(585, h - 26);
    ctx.stroke();

    const rpmNorm = Math.min(1, Math.max(0, state.rpm / 8000));
    const displayRpmNorm = state.bootSweep < 1 ? Math.sin(state.bootSweep * Math.PI) : rpmNorm;

    const barLeft = 42;
    const barRight = 540;
    const barY = 74;
    const barSegments = 30;
    for (let i = 0; i < barSegments; i++) {
      const t = i / (barSegments - 1);
      const sx = barLeft + t * (barRight - barLeft);
      const segH = 12 + t * 26;
      const active = t <= displayRpmNorm;
      if (active) {
        ctx.fillStyle = t > 0.78 ? '#ffffff' : t > 0.45 ? '#4d90e8' : '#1c69d4';
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
      }
      ctx.fillRect(sx, barY - segH * 0.45, 11, segH);
    }

    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.font = '600 16px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    for (let k = 1; k <= 8; k++) {
      ctx.fillText(String(k), barLeft + (k / 8) * (barRight - barLeft), 114);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 112px "Barlow Condensed", sans-serif';
    ctx.fillText(String(Math.round(state.speedKmh)).padStart(3, ' '), 46, 226);

    ctx.fillStyle = '#8a9199';
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('KM/H', 52, 260);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#1c69d4';
    ctx.fillRect(268, 146, 108, 104);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 72px "Barlow Condensed", sans-serif';
    ctx.fillText(state.gearLabel, 322, 222);

    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '600 15px "IBM Plex Mono", monospace';
    ctx.fillText('SPORT PLUS', 322, 274);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#d4dae2';
    ctx.font = '600 44px "IBM Plex Mono", monospace';
    ctx.fillText((state.rpm / 1000).toFixed(1), 542, 206);
    ctx.fillStyle = '#7c848e';
    ctx.font = '500 17px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('×1000 RPM', 542, 236);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 26px "Barlow Condensed", sans-serif';
    ctx.fillText('BMW  LIVE  COCKPIT', 620, 62);
    ctx.fillStyle = '#4d90e8';
    ctx.font = '600 17px "IBM Plex Mono", monospace';
    ctx.fillText('ALPINE PASS · 2,140 M', 620, 92);

    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(640, 230);
    ctx.lineTo(760, 230);
    ctx.bezierCurveTo(855, 230, 865, 140, 770, 140);
    ctx.lineTo(670, 140);
    ctx.stroke();

    ctx.strokeStyle = '#1c69d4';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(640, 230);
    ctx.lineTo(760, 230);
    if (Math.abs(state.driftDeg) > 5) {
      ctx.bezierCurveTo(835, 230, 848, 175, 815, 152);
    }
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(Math.abs(state.driftDeg) > 5 ? 815 : 740, Math.abs(state.driftDeg) > 5 ? 152 : 230, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = state.isSlowMo ? '#4d90e8' : '#c4c9cf';
    ctx.font = '600 19px "IBM Plex Mono", monospace';
    ctx.fillText(
      state.isSlowMo
        ? 'SLOW MOTION ACTIVE'
        : Math.abs(state.driftDeg) > 8
          ? `SLIP ${Math.round(Math.abs(state.driftDeg))}°`
          : `${state.driveModeLabel ?? 'M xDRIVE'} · ${state.exhaustOpen === false ? 'COMFORT' : 'M SOUND'}`,
      620,
      268
    );

    this.texture.needsUpdate = true;
  }
}
