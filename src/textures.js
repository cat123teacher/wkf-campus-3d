import * as THREE from 'three';

/**
 * Cached Procedural PBR Texture Library (src/textures.js)
 * - Generates seamless 256x256 to 512x512 CanvasTextures once at startup and caches them
 * - Zero external image downloads; preserves full mobile FPS
 */

const _cache = new Map();

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTex(canvas, repeatX = 1, repeatY = 1, isSRGB = true, anisotropy = 4) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function getContactShadowTexture() {
  if (_cache.has('contactShadow')) return _cache.get('contactShadow');
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0.0, 'rgba(15, 23, 42, 0.42)');
  g.addColorStop(0.55, 'rgba(15, 23, 42, 0.18)');
  g.addColorStop(1.0, 'rgba(15, 23, 42, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _cache.set('contactShadow', tex);
  return tex;
}

/** 1. Warm Ivory-White Architectural Cladding Facade (Modern HK School) */
export function getWarmFacadeTextures(anisotropy = 4) {
  if (_cache.has('warmFacade')) return _cache.get('warmFacade');
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const bump = makeCanvas(512, 512);
  const bctx = bump.getContext('2d');

  ctx.fillStyle = '#f5f0e6';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#d8d8d8';
  bctx.fillRect(0, 0, 512, 512);

  // Subtle architectural tile courses
  const rows = 8;
  const cols = 4;
  const rh = 512 / rows;
  const cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const shade = Math.floor(Math.random() * 6 - 3);
      ctx.fillStyle = `rgb(${246 + shade},${241 + shade},${231 + shade})`;
      ctx.fillRect(col * cw + 2, r * rh + 2, cw - 4, rh - 4);
      bctx.fillStyle = `rgb(${212 + shade},${212 + shade},${212 + shade})`;
      bctx.fillRect(col * cw + 2, r * rh + 2, cw - 4, rh - 4);
    }
  }
  // Fine stucco grain
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(130,115,95,0.04)';
    ctx.fillRect(x, y, 2, 2);
  }

  const out = {
    map: finalizeTex(c, 5, 4, true, anisotropy),
    bumpMap: finalizeTex(bump, 5, 4, false, anisotropy),
  };
  _cache.set('warmFacade', out);
  return out;
}

/** 2. Light Warm Ivory Polished Terrazzo / Corridor Large-Format Tiles */
export function getPolishedTerrazzoTextures(anisotropy = 4) {
  if (_cache.has('terrazzo')) return _cache.get('terrazzo');
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const bump = makeCanvas(512, 512);
  const bctx = bump.getContext('2d');

  ctx.fillStyle = '#d6cfc2';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#606060';
  bctx.fillRect(0, 0, 512, 512);

  const grid = 4;
  const sz = 512 / grid;
  const gap = 3;
  const flecks = ['#cbbca8', '#e5dfd5', '#b5a897', '#ffffff', '#94a3b8'];

  for (let r = 0; r < grid; r++) {
    for (let col = 0; col < grid; col++) {
      const v = Math.floor(Math.random() * 6 - 3);
      ctx.fillStyle = `rgb(${238 + v},${232 + v},${220 + v})`;
      ctx.fillRect(col * sz + gap, r * sz + gap, sz - gap * 2, sz - gap * 2);
      bctx.fillStyle = '#e6e6e6';
      bctx.fillRect(col * sz + gap, r * sz + gap, sz - gap * 2, sz - gap * 2);

      // Subtle polished terrazzo stone flecks
      for (let f = 0; f < 36; f++) {
        ctx.fillStyle = flecks[f % flecks.length];
        ctx.globalAlpha = 0.25;
        ctx.fillRect(
          col * sz + gap + Math.random() * (sz - gap * 2 - 4),
          r * sz + gap + Math.random() * (sz - gap * 2 - 4),
          2 + Math.random() * 3,
          2 + Math.random() * 3
        );
      }
      ctx.globalAlpha = 1;
    }
  }

  const out = {
    map: finalizeTex(c, 8, 8, true, anisotropy),
    bumpMap: finalizeTex(bump, 8, 8, false, anisotropy),
  };
  _cache.set('terrazzo', out);
  return out;
}

/** 3. Vivid Dual-Tone Mowed Stripe Soccer Pitch Turf + Crisp White Pitch Lines */
export function getVividSoccerPitchTexture(anisotropy = 4) {
  if (_cache.has('soccerPitch')) return _cache.get('soccerPitch');
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');

  // Alternating vibrant emerald & fresh meadow mowed stripes
  const stripes = 12;
  const sh = 512 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#3fb950';
    ctx.fillRect(0, i * sh, 512, sh + 1);
  }

  // Fine organic grass blade micro-speckle
  for (let i = 0; i < 4500; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,220,0.07)' : 'rgba(12,68,22,0.09)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  // Crisp Pure White Pitch Markings (Boundary, Center Line, Center Circle & Penalty Boxes)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.lineWidth = 5;
  ctx.strokeRect(18, 18, 476, 476);

  // Halfway line & center circle
  ctx.beginPath();
  ctx.moveTo(18, 256);
  ctx.lineTo(494, 256);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(256, 256, 56, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(256, 256, 5, 0, Math.PI * 2);
  ctx.fill();

  // North & South penalty boxes
  ctx.strokeRect(136, 18, 240, 86);
  ctx.strokeRect(136, 408, 240, 86);
  ctx.strokeRect(192, 18, 128, 34);
  ctx.strokeRect(192, 460, 128, 34);

  const tex = finalizeTex(c, 1, 1, true, anisotropy);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  _cache.set('soccerPitch', tex);
  return tex;
}

/** 4. Terracotta EPDM Running Track Granules */
export function getEPDMTrackTextures(anisotropy = 4) {
  if (_cache.has('epdmTrack')) return _cache.get('epdmTrack');
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c4553d';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle =
      Math.random() > 0.5 ? 'rgba(255,215,195,0.12)' : 'rgba(95,28,16,0.14)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  const tex = finalizeTex(c, 10, 10, true, anisotropy);
  _cache.set('epdmTrack', tex);
  return tex;
}

/** 5. Warm Light Maple Classroom Flooring & Architectural Wood Louvers */
export function getWarmMapleWoodTexture(anisotropy = 4) {
  if (_cache.has('mapleWood')) return _cache.get('mapleWood');
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dfbe92';
  ctx.fillRect(0, 0, 256, 256);

  const planks = 8;
  const pw = 256 / planks;
  for (let i = 0; i < planks; i++) {
    const shade = Math.floor(Math.random() * 14 - 7);
    ctx.fillStyle = `rgb(${224 + shade},${191 + shade},${146 + shade})`;
    ctx.fillRect(i * pw + 1, 0, pw - 2, 256);
    ctx.fillStyle = 'rgba(130, 82, 35, 0.14)';
    ctx.fillRect(i * pw, 0, 1.5, 256);
  }
  const tex = finalizeTex(c, 5, 5, true, anisotropy);
  _cache.set('mapleWood', tex);
  return tex;
}

/** 6. Fine Asphalt Road Granules */
export function getAsphaltTexture(anisotropy = 4) {
  if (_cache.has('asphalt')) return _cache.get('asphalt');
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#47515c';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    const v = 52 + Math.floor(Math.random() * 44);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 9})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const tex = finalizeTex(c, 12, 12, true, anisotropy);
  _cache.set('asphalt', tex);
  return tex;
}
