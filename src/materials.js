import * as THREE from 'three';
import { isMobileDevice } from './scene.js';
import {
  getAsphaltTexture,
  getEPDMTrackTextures,
  getPolishedTerrazzoTextures,
  getVividSoccerPitchTexture,
  getWarmFacadeTextures,
  getWarmMapleWoodTexture,
} from './textures.js';

/**
 * Procedural PBR Texture & Material Library
 * Generates crisp canvas textures + bump/roughness maps so surfaces look architectural
 * and tactile rather than flat plastic blocks.
 */

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1, isSRGB = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 1. Red-brick Forecourt Paving (紅磚色前院廣場) */
function createRedBrickTextures() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const bump = makeCanvas(512, 512);
  const bctx = bump.getContext('2d');

  ctx.fillStyle = '#7f6d63';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#303030';
  bctx.fillRect(0, 0, 512, 512);

  const rows = 16;
  const cols = 8;
  const bh = 512 / rows;
  const bw = 512 / cols;
  const mortar = 3;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw / 2);
    for (let col = -1; col <= cols; col++) {
      const x = col * bw + offset;
      const y = r * bh;
      const shade = Math.floor(Math.random() * 24 - 12);
      const R = Math.min(255, Math.max(0, 166 + shade));
      const G = Math.min(255, Math.max(0, 86 + Math.floor(shade * 0.6)));
      const B = Math.min(255, Math.max(0, 66 + Math.floor(shade * 0.5)));
      ctx.fillStyle = `rgb(${R},${G},${B})`;
      ctx.fillRect(x + mortar, y + mortar, bw - mortar * 2, bh - mortar * 2);

      // Subtle speckle
      ctx.fillStyle = `rgba(255,245,230,${0.03 + Math.random() * 0.04})`;
      ctx.fillRect(x + mortar, y + mortar, bw - mortar * 2, (bh - mortar * 2) * 0.4);

      bctx.fillStyle = `rgb(${195 + shade},${195 + shade},${195 + shade})`;
      bctx.fillRect(x + mortar, y + mortar, bw - mortar * 2, bh - mortar * 2);
    }
  }

  return {
    map: finalizeTexture(c, 10, 4, true),
    bumpMap: finalizeTexture(bump, 10, 4, false),
  };
}

/** 2. Beige Large-Grid Non-Slip Atrium Tiles (米黃色大方格防滑磚) */
function createAtriumTileTextures() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const bump = makeCanvas(512, 512);
  const bctx = bump.getContext('2d');

  ctx.fillStyle = '#a89982';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#404040';
  bctx.fillRect(0, 0, 512, 512);

  const grid = 4;
  const size = 512 / grid;
  const gap = 4;

  for (let r = 0; r < grid; r++) {
    for (let col = 0; col < grid; col++) {
      const v = Math.floor(Math.random() * 10 - 5);
      ctx.fillStyle = `rgb(${214 + v},${194 + v},${162 + v})`;
      ctx.fillRect(col * size + gap, r * size + gap, size - gap * 2, size - gap * 2);

      // Fine matte grain
      for (let i = 0; i < 45; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(90,70,40,0.05)';
        ctx.fillRect(
          col * size + gap + Math.random() * (size - gap * 2),
          r * size + gap + Math.random() * (size - gap * 2),
          3,
          3
        );
      }

      bctx.fillStyle = '#d8d8d8';
      bctx.fillRect(col * size + gap, r * size + gap, size - gap * 2, size - gap * 2);
    }
  }

  return {
    map: finalizeTexture(c, 9, 8, true),
    bumpMap: finalizeTexture(bump, 9, 8, false),
  };
}

/** 3. Natural Striped Green Soccer Pitch with White Regulation Lines & Subtle Turf Wear */
function createSoccerPitchTexture() {
  const c = makeCanvas(1024, 2048);
  const ctx = c.getContext('2d');

  // Natural, desaturated alternating mowing stripes (12 horizontal bands along N-S)
  const bands = 12;
  const bandH = c.height / bands;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#376130' : '#437039';
    ctx.fillRect(0, i * bandH, c.width, bandH);
  }

  // Natural grass blade variation & subtle earthy wear patches
  for (let i = 0; i < 18000; i++) {
    ctx.fillStyle =
      Math.random() > 0.45 ? 'rgba(18, 40, 14, 0.08)' : 'rgba(195, 205, 165, 0.045)';
    ctx.fillRect(Math.random() * c.width, Math.random() * c.height, 3, 5);
  }

  // Subtle realistic turf wear in goal mouths & center circle
  const addWear = (cx, cy, r) => {
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    g.addColorStop(0, 'rgba(116, 102, 68, 0.24)');
    g.addColorStop(1, 'rgba(116, 102, 68, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  addWear(c.width / 2, 130, 120);
  addWear(c.width / 2, c.height - 130, 120);
  addWear(c.width / 2, c.height / 2, 160);

  // White pitch markings (slightly weathered off-white)
  ctx.strokeStyle = 'rgba(238, 240, 234, 0.88)';
  ctx.lineWidth = 10;
  const padX = 48;
  const padY = 56;
  const pw = c.width - padX * 2;
  const ph = c.height - padY * 2;

  // Outer boundary
  ctx.strokeRect(padX, padY, pw, ph);

  // Halfway line & center circle
  ctx.beginPath();
  ctx.moveTo(padX, c.height / 2);
  ctx.lineTo(c.width - padX, c.height / 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(c.width / 2, c.height / 2, 145, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(c.width / 2, c.height / 2, 12, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes (North & South)
  const penW = pw * 0.56;
  const penH = ph * 0.16;
  const goalBoxW = pw * 0.28;
  const goalBoxH = ph * 0.06;

  // North
  ctx.strokeRect((c.width - penW) / 2, padY, penW, penH);
  ctx.strokeRect((c.width - goalBoxW) / 2, padY, goalBoxW, goalBoxH);
  ctx.beginPath();
  ctx.arc(c.width / 2, padY + penH * 0.72, 105, 0.22 * Math.PI, 0.78 * Math.PI);
  ctx.stroke();

  // South
  ctx.strokeRect((c.width - penW) / 2, c.height - padY - penH, penW, penH);
  ctx.strokeRect((c.width - goalBoxW) / 2, c.height - padY - goalBoxH, goalBoxW, goalBoxH);
  ctx.beginPath();
  ctx.arc(c.width / 2, c.height - padY - penH * 0.72, 105, 1.22 * Math.PI, 1.78 * Math.PI);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 4. Outdoor Basketball Court Texture (15m x 28m, muted realistic acrylic) */
function createBasketballCourtTexture() {
  const c = makeCanvas(1024, 1900);
  const ctx = c.getContext('2d');

  // Muted architectural slate-green surround
  ctx.fillStyle = '#3d6359';
  ctx.fillRect(0, 0, c.width, c.height);

  // Inner court
  const padX = 56;
  const padY = 66;
  const cw = c.width - padX * 2;
  const ch = c.height - padY * 2;
  ctx.fillStyle = '#32544b';
  ctx.fillRect(padX, padY, cw, ch);

  // Acrylic texture grain & subtle court scuff wear
  for (let i = 0; i < 14000; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(220,225,220,0.035)' : 'rgba(10,20,18,0.06)';
    ctx.fillRect(Math.random() * c.width, Math.random() * c.height, 3, 4);
  }

  // Painted key areas (muted slate navy)
  const keyW = cw * 0.34;
  const keyH = ch * 0.2;
  ctx.fillStyle = '#2d4766';
  ctx.fillRect((c.width - keyW) / 2, padY, keyW, keyH);
  ctx.fillRect((c.width - keyW) / 2, c.height - padY - keyH, keyW, keyH);

  // Weathered white court markings
  ctx.strokeStyle = 'rgba(236, 238, 234, 0.88)';
  ctx.lineWidth = 9;
  ctx.strokeRect(padX, padY, cw, ch);

  // Center line & circle
  ctx.beginPath();
  ctx.moveTo(padX, c.height / 2);
  ctx.lineTo(c.width - padX, c.height / 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(c.width / 2, c.height / 2, 120, 0, Math.PI * 2);
  ctx.stroke();

  // Keys & free-throw circles + 3-point arcs
  ctx.strokeRect((c.width - keyW) / 2, padY, keyW, keyH);
  ctx.beginPath();
  ctx.arc(c.width / 2, padY + keyH, keyW / 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c.width / 2, padY + 90, cw * 0.43, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.stroke();

  ctx.strokeRect((c.width - keyW) / 2, c.height - padY - keyH, keyW, keyH);
  ctx.beginPath();
  ctx.arc(c.width / 2, c.height - padY - keyH, keyW / 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c.width / 2, c.height - padY - 90, cw * 0.43, 1.1 * Math.PI, 1.9 * Math.PI);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 5. 6-Story Teaching Block Facade (White wall + Grey verticals + Blue Aluminum Windows) */
function createTeachingFacadeTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');

  // Off-white concrete wall
  ctx.fillStyle = '#ecebe6';
  ctx.fillRect(0, 0, 512, 512);

  // Floor slab ledges (2 floors per tile)
  const floors = 2;
  const fh = 512 / floors;
  for (let f = 0; f < floors; f++) {
    const y0 = f * fh;
    // Horizontal sun-shading ledge
    ctx.fillStyle = '#dcdad2';
    ctx.fillRect(0, y0, 512, 22);
    ctx.fillStyle = '#c4c2ba';
    ctx.fillRect(0, y0 + 22, 512, 8);

    // 4 window bays with grey architectural piers
    const bays = 4;
    const bw = 512 / bays;
    for (let b = 0; b < bays; b++) {
      const x0 = b * bw;
      // Grey vertical accent pillar
      ctx.fillStyle = '#7e8389';
      ctx.fillRect(x0 + 4, y0 + 30, 18, fh - 40);

      // Window glass gradient
      const wx = x0 + 24;
      const wy = y0 + 36;
      const ww = bw - 32;
      const wh = fh - 90;
      const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      grad.addColorStop(0, '#5a7e9e');
      grad.addColorStop(0.45, '#89b0cf');
      grad.addColorStop(1, '#3b536b');
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);

      // Blue aluminum mullions & frames
      ctx.strokeStyle = '#2d578a';
      ctx.lineWidth = 5;
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(wx + ww / 2, wy);
      ctx.lineTo(wx + ww / 2, wy + wh);
      ctx.moveTo(wx, wy + wh * 0.35);
      ctx.lineTo(wx + ww, wy + wh * 0.35);
      ctx.stroke();

      // White spandrel panel below window
      ctx.fillStyle = '#f3f2ed';
      ctx.fillRect(wx, wy + wh + 5, ww, 42);
    }
  }

  return finalizeTexture(c, 4, 2.5, true);
}

/** 6. Iconic School Name & Crest Signboard (正門白色弧形門樓校名牌) */
function createSchoolSignTexture() {
  const c = makeCanvas(2048, 512);
  const ctx = c.getContext('2d');

  // Warm off-white architectural facade background
  ctx.fillStyle = '#f4f1ea';
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle architectural horizontal panel seam lines
  ctx.strokeStyle = 'rgba(180, 175, 165, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 110);
  ctx.lineTo(c.width, 110);
  ctx.moveTo(0, 420);
  ctx.lineTo(c.width, 420);
  ctx.stroke();

  // School Crest Emblem (left of text, matching reference photo)
  const cx = 360;
  const cy = 265;
  // Shield outer gold rim
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - 72, cy - 82);
  ctx.lineTo(cx + 72, cy - 82);
  ctx.lineTo(cx + 68, cy + 16);
  ctx.quadraticCurveTo(cx, cy + 102, cx, cy + 102);
  ctx.quadraticCurveTo(cx - 68, cy + 16, cx - 72, cy - 82);
  ctx.closePath();
  ctx.fillStyle = '#234a8c';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#d4a33a';
  ctx.stroke();

  // Inner emblem detail (white book / cross / waves)
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy - 12, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b93632';
  ctx.fillRect(cx - 8, cy - 42, 16, 60);
  ctx.fillRect(cx - 28, cy - 20, 56, 14);

  // Ribbon below shield
  ctx.fillStyle = '#c83b32';
  ctx.fillRect(cx - 84, cy + 68, 168, 22);
  ctx.restore();

  // Chinese School Name (Dark bronze/charcoal 3D lettering)
  ctx.fillStyle = '#2b2d30';
  ctx.font = '900 84px "PingFang HK", "Noto Sans TC", "Microsoft JhengHei", serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('香港浸會大學附屬學校王錦輝中小學', 480, 210);

  // Subtle metallic underline
  ctx.fillStyle = '#736c62';
  ctx.fillRect(480, 260, 1340, 4);

  // English School Name (2 lines matching reference photo)
  ctx.fillStyle = '#33363b';
  ctx.font = '800 44px "Segoe UI", Arial, sans-serif';
  ctx.fillText('HONG KONG BAPTIST UNIVERSITY AFFILIATED SCHOOL', 480, 308);
  ctx.font = '800 41px "Segoe UI", Arial, sans-serif';
  ctx.fillText('WONG KAM FAI SECONDARY AND PRIMARY SCHOOL', 480, 362);

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 7. Atrium Giant LED Screen Texture */
function createLEDScreenTexture() {
  const c = makeCanvas(1024, 576);
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, c.width, c.height);
  grad.addColorStop(0, '#1e3a8a');
  grad.addColorStop(0.5, '#5b2c83');
  grad.addColorStop(1, '#c0267a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  // Decorative bright bokeh circles
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.arc(170, 140, 110, 0, Math.PI * 2);
  ctx.arc(880, 420, 150, 0, Math.PI * 2);
  ctx.fill();

  // Inner light card
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(85, 70, c.width - 170, c.height - 140);

  ctx.fillStyle = '#4c1d95';
  ctx.font = '900 50px "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('王錦輝中小學 · 校園榮譽榜', c.width / 2, 185);

  ctx.fillStyle = '#1e3a8a';
  ctx.font = '700 32px "Segoe UI", sans-serif';
  ctx.fillText('HKBUAS WONG KAM FAI · EXCELLENCE AWARDS', c.width / 2, 255);

  ctx.fillStyle = '#d97706';
  ctx.font = '800 42px "Microsoft JhengHei", sans-serif';
  ctx.fillText('★ 歡迎蒞臨 3D 智慧校園導覽 ★', c.width / 2, 355);

  ctx.fillStyle = '#475569';
  ctx.font = '600 24px "Microsoft JhengHei", sans-serif';
  ctx.fillText('全人教育 · 啟迪潛能 · 勇於創新', c.width / 2, 430);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 8. Hanging Student Art Banner Texture (varying color patterns) */
export function createArtBannerTexture(bgHex, accentHex) {
  const c = makeCanvas(256, 192);
  const ctx = c.getContext('2d');
  // White border
  ctx.fillStyle = '#f8f8f6';
  ctx.fillRect(0, 0, 256, 192);
  // Colored artwork center
  ctx.fillStyle = bgHex;
  ctx.fillRect(14, 14, 228, 164);

  // Geometric snowflake / floral art pattern inspired by atrium photo
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.translate(128, 96);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -52);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -34, 8, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 9. Concrete / Stucco Noise Bump */
function createConcreteBump() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    const v = 100 + Math.floor(Math.random() * 55);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  return finalizeTexture(c, 8, 8, false);
}

/** 10. Running Track Weathered Terracotta Rubber Texture */
function createTrackTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#92483b';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 11000; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(220,185,170,0.07)' : 'rgba(50,16,10,0.12)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  return finalizeTexture(c, 16, 16, true);
}

/** 11. Realistic Waterproof Rooftop Membrane Texture (grey-taupe tiles + weathering) */
function createRoofWaterproofTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#8b8a82';
  ctx.fillRect(0, 0, 512, 512);

  // Rooftop thermal insulation tile grid
  const grid = 8;
  const s = 512 / grid;
  for (let r = 0; r < grid; r++) {
    for (let col = 0; col < grid; col++) {
      const v = Math.floor(Math.random() * 16 - 8);
      ctx.fillStyle = `rgb(${144 + v},${141 + v},${132 + v})`;
      ctx.fillRect(col * s + 2, r * s + 2, s - 4, s - 4);
    }
  }

  // Subtle rainwater staining & grit noise
  for (let i = 0; i < 6500; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(40,42,38,0.08)' : 'rgba(210,206,195,0.06)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }

  return finalizeTexture(c, 5, 5, true);
}

/**
 * Build and return the shared PBR Material Palette
 */
export function createMaterialLibrary() {
  const isMobile = isMobileDevice();
  const brick = createRedBrickTextures();
  const atriumTile = createAtriumTileTextures();
  const concreteBump = createConcreteBump();

  const aniso = isMobile ? 4 : 8;
  const terrazzo = getPolishedTerrazzoTextures(aniso);
  const warmFacade = getWarmFacadeTextures(aniso);
  const vividPitch = getVividSoccerPitchTexture(aniso);
  const epdmTrack = getEPDMTrackTextures(aniso);
  const mapleWood = getWarmMapleWoodTexture(aniso);
  const asphaltTex = getAsphaltTexture(aniso);

  return {
    // Ground & Floors
    redBrickPlaza: new THREE.MeshStandardMaterial({
      map: brick.map,
      bumpMap: brick.bumpMap,
      bumpScale: 0.035,
      roughness: 0.82,
      metalness: 0.04,
    }),
    atriumTile: new THREE.MeshStandardMaterial({
      map: terrazzo.map,
      bumpMap: terrazzo.bumpMap,
      bumpScale: 0.012,
      roughness: 0.28,
      metalness: 0.05,
      envMapIntensity: 0.85,
    }),
    terraceTile: new THREE.MeshStandardMaterial({
      map: terrazzo.map,
      color: 0xefe9dd,
      roughness: 0.45,
      metalness: 0.04,
    }),
    concrete: new THREE.MeshStandardMaterial({
      color: 0xe2dfd8,
      bumpMap: concreteBump,
      bumpScale: 0.018,
      roughness: 0.8,
      metalness: 0.04,
    }),
    darkConcrete: new THREE.MeshStandardMaterial({
      color: 0x8f949b,
      bumpMap: concreteBump,
      bumpScale: 0.025,
      roughness: 0.84,
      metalness: 0.06,
    }),
    asphalt: new THREE.MeshStandardMaterial({
      map: asphaltTex,
      bumpMap: concreteBump,
      bumpScale: 0.035,
      roughness: 0.88,
      metalness: 0.03,
    }),
    grassGround: new THREE.MeshStandardMaterial({
      color: 0x45853b,
      bumpMap: concreteBump,
      bumpScale: 0.025,
      roughness: 0.92,
      metalness: 0.0,
    }),
    soccerPitch: new THREE.MeshStandardMaterial({
      map: vividPitch,
      roughness: 0.86,
      metalness: 0.0,
    }),
    runningTrack: new THREE.MeshStandardMaterial({
      map: epdmTrack,
      bumpMap: concreteBump,
      bumpScale: 0.02,
      roughness: 0.82,
      metalness: 0.02,
    }),
    basketballCourt: new THREE.MeshStandardMaterial({
      map: createBasketballCourtTexture(),
      roughness: 0.72,
      metalness: 0.03,
    }),

    // Architecture (Warm Ivory-White Hong Kong Modern School Cladding — never flat grey!)
    whiteStucco: new THREE.MeshStandardMaterial({
      map: warmFacade.map,
      bumpMap: warmFacade.bumpMap,
      bumpScale: 0.018,
      color: 0xfaf6ee,
      roughness: 0.72,
      metalness: 0.04,
    }),
    roofWaterproof: new THREE.MeshStandardMaterial({
      map: createRoofWaterproofTexture(),
      bumpMap: concreteBump,
      bumpScale: 0.03,
      roughness: 0.92,
      metalness: 0.04,
    }),
    parapetCap: new THREE.MeshStandardMaterial({
      color: 0x9fa19d,
      roughness: 0.84,
      metalness: 0.08,
    }),
    hvacMetal: new THREE.MeshStandardMaterial({
      color: 0x767c82,
      roughness: 0.48,
      metalness: 0.62,
    }),
    architecturalGlass: new THREE.MeshStandardMaterial({
      color: 0x5d8eb0,
      roughness: 0.12,
      metalness: 0.52,
      envMapIntensity: 1.35,
    }),
    warmBeigeWall: new THREE.MeshStandardMaterial({
      color: 0xeadec9,
      bumpMap: concreteBump,
      bumpScale: 0.018,
      roughness: 0.74,
      metalness: 0.03,
    }),
    stonePier: new THREE.MeshStandardMaterial({
      color: 0xb7a082,
      bumpMap: concreteBump,
      bumpScale: 0.03,
      roughness: 0.85,
      metalness: 0.04,
    }),
    teachingFacade: new THREE.MeshStandardMaterial({
      map: createTeachingFacadeTexture(),
      roughness: 0.52,
      metalness: 0.14,
    }),
    schoolSign: new THREE.MeshStandardMaterial({
      map: createSchoolSignTexture(),
      roughness: 0.5,
      metalness: 0.08,
    }),
    ledScreen: new THREE.MeshStandardMaterial({
      map: createLEDScreenTexture(),
      emissive: 0xffffff,
      emissiveMap: createLEDScreenTexture(),
      emissiveIntensity: 0.62,
      roughness: 0.2,
      metalness: 0.1,
    }),

    // Metals & Accents
    darkMetal: new THREE.MeshStandardMaterial({
      color: 0x383e45,
      roughness: 0.42,
      metalness: 0.78,
    }),
    stainlessSteel: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.24,
      metalness: 0.86,
      envMapIntensity: 1.15,
    }),
    blueAluminum: new THREE.MeshStandardMaterial({
      color: 0x2f68a6,
      roughness: 0.32,
      metalness: 0.65,
      envMapIntensity: 1.0,
    }),
    yellowFoam: new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.52,
      metalness: 0.04,
    }),
    orangeWood: new THREE.MeshStandardMaterial({
      color: 0xd9772b,
      roughness: 0.42,
      metalness: 0.06,
    }),
    warmWood: new THREE.MeshStandardMaterial({
      map: mapleWood,
      color: 0xf4dec0,
      roughness: 0.52,
      metalness: 0.04,
    }),
    goldTrophy: new THREE.MeshStandardMaterial({
      color: 0xe6b83a,
      roughness: 0.22,
      metalness: 0.92,
    }),
    velvetGold: new THREE.MeshStandardMaterial({
      color: 0xd6b24c,
      roughness: 0.82,
      metalness: 0.08,
    }),
    whitePaintMetal: new THREE.MeshStandardMaterial({
      color: 0xf6f7f9,
      roughness: 0.32,
      metalness: 0.5,
    }),

    // Photorealistic Physical Glass (Desktop) / Lightweight Transparent Glass (Mobile — avoids heavy transmission FBO!)
    frostedGlass: isMobile
      ? new THREE.MeshStandardMaterial({
          color: 0xdde8ee,
          transparent: true,
          opacity: 0.42,
          roughness: 0.3,
          metalness: 0.1,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xdde8ee,
          transmission: 0.65,
          opacity: 0.42,
          transparent: true,
          roughness: 0.22,
          metalness: 0.05,
          ior: 1.5,
          thickness: 0.06,
          reflectivity: 0.65,
        }),
    clearCurtainGlass: isMobile
      ? new THREE.MeshStandardMaterial({
          color: 0xcbe4f5,
          transparent: true,
          opacity: 0.36,
          roughness: 0.12,
          metalness: 0.2,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xcbe4f5,
          transmission: 0.76,
          opacity: 0.52,
          transparent: true,
          roughness: 0.08,
          metalness: 0.08,
          ior: 1.52,
          thickness: 0.1,
          reflectivity: 0.85,
        }),
    skylightGlass: isMobile
      ? new THREE.MeshStandardMaterial({
          color: 0xd8eefc,
          transparent: true,
          opacity: 0.3,
          roughness: 0.15,
          metalness: 0.1,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xd8eefc,
          transmission: 0.78,
          opacity: 0.42,
          transparent: true,
          roughness: 0.1,
          metalness: 0.05,
          ior: 1.48,
          reflectivity: 0.8,
        }),
    wireFence: new THREE.MeshStandardMaterial({
      color: 0x3b4a42,
      roughness: 0.6,
      metalness: 0.55,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
    }),

    // Subtropical Deep Green Foliage (Hong Kong campus trees)
    treeBark: new THREE.MeshStandardMaterial({
      color: 0x4d3a2c,
      roughness: 0.94,
      metalness: 0.0,
    }),
    foliageGreen: new THREE.MeshStandardMaterial({
      color: 0x264424,
      roughness: 0.88,
      metalness: 0.0,
    }),
    foliageLight: new THREE.MeshStandardMaterial({
      color: 0x355931,
      roughness: 0.86,
      metalness: 0.0,
    }),
    foliageDark: new THREE.MeshStandardMaterial({
      color: 0x1e361d,
      roughness: 0.9,
      metalness: 0.0,
    }),
  };
}
