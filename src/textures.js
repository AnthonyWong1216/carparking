import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function configureRepeat(tex, rx, ry) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Deterministic pseudo-random for crisp repeatable procedural textures.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createAsphaltTexture(repeatX = 10, repeatY = 10) {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rand = seeded(101);

  ctx.fillStyle = '#333840';
  ctx.fillRect(0, 0, size, size);

  // Subtle aggregate grain
  for (let i = 0; i < 16000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 38 + Math.floor(rand() * 38);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.45)`;
    ctx.fillRect(x, y, rand() < 0.8 ? 1.5 : 2.5, rand() < 0.8 ? 1.5 : 2.5);
  }

  // Slight tire sheen patches
  for (let i = 0; i < 24; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 30 + rand() * 55;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, rand() < 0.5 ? 'rgba(20,23,28,0.16)' : 'rgba(90,96,108,0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const tex = new THREE.CanvasTexture(c);
  return configureRepeat(tex, repeatX, repeatY);
}

export function createConcreteFloorTexture(repeatX = 8, repeatY = 8, dark = false) {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rand = seeded(dark ? 303 : 202);

  ctx.fillStyle = dark ? '#3e4248' : '#585d64';
  ctx.fillRect(0, 0, size, size);

  // Soft mottled concrete variation
  for (let i = 0; i < 11000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const base = dark ? 52 : 76;
    const v = base + Math.floor(rand() * 28);
    ctx.fillStyle = `rgba(${v},${v + 1},${v + 3},0.28)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Slab expansion joints
  ctx.strokeStyle = dark ? 'rgba(22,24,28,0.55)' : 'rgba(38,42,48,0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.stroke();

  ctx.strokeStyle = dark ? 'rgba(95,100,108,0.16)' : 'rgba(130,136,144,0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(2, 2, size - 4, size - 4);

  // Faint tire wear smudges
  for (let i = 0; i < 10; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 40 + rand() * 70;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, 'rgba(20,22,25,0.16)');
    g.addColorStop(1, 'rgba(20,22,25,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const tex = new THREE.CanvasTexture(c);
  return configureRepeat(tex, repeatX, repeatY);
}

export function createHazardStripeTexture(repeatX = 1, repeatY = 1, redWhite = false) {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');

  ctx.fillStyle = redWhite ? '#dc2626' : '#f5b800';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = redWhite ? '#f1f5f9' : '#181a1f';
  const step = 64;
  for (let i = -size; i < size * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + step * 0.5, 0);
    ctx.lineTo(i + step * 0.5 - size, size);
    ctx.lineTo(i - size, size);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  return configureRepeat(tex, repeatX, repeatY);
}

export function createWallTexture(colorTop = '#7b828c', colorBottom = '#4b525c', stripeColor = null) {
  const w = 512;
  const h = 256;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const rand = seeded(404);

  ctx.fillStyle = colorTop;
  ctx.fillRect(0, 0, w, h * 0.58);
  ctx.fillStyle = colorBottom;
  ctx.fillRect(0, h * 0.58, w, h * 0.42);

  if (stripeColor) {
    ctx.fillStyle = stripeColor;
    ctx.fillRect(0, h * 0.55, w, h * 0.06);
  }

  for (let i = 0; i < 4000; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  return configureRepeat(tex, 4, 1);
}

export function createSignTexture(title, subtitle = '', bg = '#1e293b', fg = '#f8fafc', accent = '#f59e0b') {
  const c = makeCanvas(512, 220);
  const ctx = c.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 54px -apple-system, BlinkMacSystemFont, "PingFang HK", "Noto Sans TC", sans-serif';
  ctx.fillText(title, c.width / 2, subtitle ? 86 : 112);

  if (subtitle) {
    ctx.fillStyle = accent;
    ctx.font = 'bold 34px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(subtitle, c.width / 2, 152);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createFloorLabelTexture(text, sub = '', color = 'rgba(248, 250, 252, 0.82)') {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 78px -apple-system, BlinkMacSystemFont, "PingFang HK", sans-serif';
  ctx.fillText(text, c.width / 2, sub ? 96 : 128);
  if (sub) {
    ctx.font = '800 48px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(sub, c.width / 2, 178);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createLicensePlateTexture(text = 'HK 8821', bg = '#f8fafc', fg = '#111827') {
  const c = makeCanvas(256, 72);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, c.width - 4, c.height - 4);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 40px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBumpTexture(repeatX = 10, repeatY = 10, grain = 0.5, slabs = false) {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rand = seeded(slabs ? 707 : 606);

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  const count = Math.floor(14000 * grain);
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 90 + Math.floor(rand() * 88);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, rand() < 0.7 ? 1.5 : 2.5, rand() < 0.7 ? 1.5 : 2.5);
  }

  if (slabs) {
    ctx.strokeStyle = '#383838';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

export function createBrushedMetalTexture() {
  const c = makeCanvas(256, 64);
  const ctx = c.getContext('2d');
  const rand = seeded(808);
  ctx.fillStyle = '#9aa3af';
  ctx.fillRect(0, 0, 256, 64);
  for (let y = 0; y < 64; y++) {
    const v = 135 + Math.floor(rand() * 38);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.45)`;
    ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTextureBundle() {
  return {
    asphalt: createAsphaltTexture(12, 12),
    asphaltBump: createBumpTexture(12, 12, 0.9, false),
    concrete: createConcreteFloorTexture(9, 9, false),
    concreteDark: createConcreteFloorTexture(9, 9, true),
    concreteBump: createBumpTexture(9, 9, 0.45, true),
    hazard: createHazardStripeTexture(1, 2, false),
    hazardRed: createHazardStripeTexture(2, 1, true),
    wallGarage: createWallTexture('#8a919b', '#4d5560', '#f5b800'),
    wallHK: createWallTexture('#9aa09a', '#266858', '#facc15'),
    leatherBump: createBumpTexture(6, 6, 0.7, false),
    brushedMetal: createBrushedMetalTexture(),
  };
}

// Live digital/analog cockpit instrument cluster drawn onto a CanvasTexture.
export class DashboardCluster {
  constructor() {
    this.canvas = makeCanvas(512, 176);
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this._lastUpdate = 0;
  }

  update(state, nowMs) {
    // Cap redraws ~30Hz for crisp gauges with negligible overhead
    if (nowMs - this._lastUpdate < 30) return;
    this._lastUpdate = nowMs;

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, w, h);

    // Subtle bezel glow
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(30, 64, 115, 0.25)');
    grad.addColorStop(1, 'rgba(6, 9, 14, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Top indicator strip
    const blinkOn = Math.floor(nowMs / 360) % 2 === 0;
    this._drawArrow(ctx, 56, 26, -1, state.signal === 'left' && blinkOn);
    this._drawArrow(ctx, w - 56, 26, 1, state.signal === 'right' && blinkOn);

    // Handbrake warning (P)
    ctx.save();
    ctx.font = 'bold 18px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const hbColor = state.handbrake ? '#ef4444' : '#242c38';
    ctx.strokeStyle = hbColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w / 2 - 44, 26, 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = hbColor;
    ctx.fillText('P', w / 2 - 44, 27);
    // Low speed / ready dot
    ctx.fillStyle = state.gear === 'D' || state.gear === 'R' ? '#22c55e' : '#334155';
    ctx.font = 'bold 12px ui-monospace, monospace';
    ctx.fillText('READY', w / 2 + 28, 26);
    ctx.restore();

    // Left dial: Speedometer (ETS2 warm amber accent, 0–20 km/h scaled for parking precision)
    const speedKmh = Math.abs(state.speed) * 3.6;
    this._drawGauge(ctx, 108, 106, 62, speedKmh / 18, speedKmh < 10 ? speedKmh.toFixed(1) : Math.round(speedKmh).toString(), 'km/h', '#f59e0b');

    // Right dial: RPM / Power (800–5000 RPM)
    const rpmNorm = Math.max(0, Math.min(1, (state.rpm - 700) / 4300));
    this._drawGauge(ctx, w - 108, 106, 62, rpmNorm, (state.rpm / 1000).toFixed(1), 'x1k RPM', rpmNorm > 0.72 ? '#ef4444' : '#38bdf8');

    // Center gear indicator (P / R / N / D)
    const gears = ['P', 'R', 'N', 'D'];
    ctx.font = 'bold 20px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const startX = w / 2 - 54;
    gears.forEach((g, idx) => {
      const gx = startX + idx * 36;
      const active = state.gear === g;
      if (active) {
        ctx.fillStyle = g === 'R' ? '#ef4444' : g === 'D' ? '#22c55e' : g === 'P' ? '#38bdf8' : '#f59e0b';
        ctx.beginPath();
        ctx.roundRect(gx - 14, 52, 28, 30, 6);
        ctx.fill();
        ctx.fillStyle = '#070a0f';
      } else {
        ctx.fillStyle = '#475569';
      }
      ctx.fillText(g, gx, 67);
    });

    // Mini proximity radar indicator inside cluster
    this._drawMiniSensors(ctx, w / 2, 126, state.sensors);

    this.texture.needsUpdate = true;
  }

  _drawArrow(ctx, x, y, dir, active) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-2, -11);
    ctx.lineTo(-2, -5);
    ctx.lineTo(-14, -5);
    ctx.lineTo(-14, 5);
    ctx.lineTo(-2, 5);
    ctx.lineTo(-2, 11);
    ctx.closePath();
    ctx.fillStyle = active ? '#22c55e' : '#1e293b';
    ctx.fill();
    ctx.restore();
  }

  _drawGauge(ctx, cx, cy, r, norm, bigText, unitText, accent) {
    const start = Math.PI * 0.78;
    const sweep = Math.PI * 1.44;
    const clamped = Math.max(0, Math.min(1, norm));

    // Background arc
    ctx.beginPath();
    ctx.arc(cx, cy, r, start, start + sweep);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Active arc
    ctx.beginPath();
    ctx.arc(cx, cy, r, start, start + sweep * clamped);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Needle
    const ang = start + sweep * clamped;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * (r - 12), cy + Math.sin(ang) * (r - 12));
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 28px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(bigText, cx, cy + 20);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(unitText, cx, cy + 40);
  }

  _drawMiniSensors(ctx, cx, cy, sensors) {
    // Simple stylized car outline with front (top) and rear (bottom) sensor dots
    ctx.save();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - 16, cy - 22, 32, 44, 7);
    ctx.stroke();

    if (sensors && sensors.zones) {
      const colorFor = (d) => {
        if (d > 2.2) return '#1e293b';
        if (d > 1.3) return '#22c55e';
        if (d > 0.7) return '#f59e0b';
        if (d > 0.35) return '#f97316';
        return '#ef4444';
      };
      const front = sensors.zones.slice(0, 4);
      const rear = sensors.zones.slice(4, 8);
      front.forEach((d, i) => {
        const px = cx - 18 + i * 12;
        ctx.fillStyle = colorFor(d);
        ctx.fillRect(px - 4, cy - 31, 8, 5);
      });
      rear.forEach((d, i) => {
        const px = cx - 18 + i * 12;
        ctx.fillStyle = colorFor(d);
        ctx.fillRect(px - 4, cy + 26, 8, 5);
      });
    }
    ctx.restore();
  }
}
