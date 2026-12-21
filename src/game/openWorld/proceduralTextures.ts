/**
 * FOOTBALL BLITZ 2027 — High-Craft Procedural Material Texture Cache (HTML5 Canvas)
 *
 * Generates reusable, memory-light tiled offscreen procedural textures that scale
 * cleanly across Low / Medium / High / Ultra texture quality tiers:
 * - Low/Medium: fast 64px ground & 48px facade tiles for low-end Android devices.
 * - High: crisp 96px ground & 64px facade tiles with richer aggregate & relief.
 * - Ultra: 128px high-definition mineral asphalt, honed pavers, brick mortar bevels,
 *   manicured striped football turf, and multi-band glass curtain-wall sky reflections.
 */

import type { TextureQuality } from '../graphicsSettings';
import type { BuildingMaterialKind, CityArchitectureTheme } from './types';

export interface ProceduralTextureAtlas {
  cityId: string;
  quality: TextureQuality;
  roadPattern: CanvasPattern | null;
  wetRoadPattern: CanvasPattern | null;
  pavementPattern: CanvasPattern | null;
  plazaPattern: CanvasPattern | null;
  grassPattern: CanvasPattern | null;
  pitchTurfPattern: CanvasPattern | null;
  materials: Record<BuildingMaterialKind, CanvasPattern | null>;
}

const atlasCache = new Map<string, ProceduralTextureAtlas>();

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeOffscreenPattern(
  hostCtx: CanvasRenderingContext2D,
  size: number,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void
): CanvasPattern | null {
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const c = off.getContext('2d');
  if (!c) return null;
  draw(c, size);
  return hostCtx.createPattern(off, 'repeat');
}

export function getProceduralTextureAtlas(
  ctx: CanvasRenderingContext2D,
  theme: CityArchitectureTheme,
  textureQuality: TextureQuality = 'high'
): ProceduralTextureAtlas {
  const tierKey = `${theme.cityId}:${textureQuality}`;
  const cached = atlasCache.get(tierKey);
  if (cached) return cached;

  const isUltra = textureQuality === 'ultra';
  const isHighOrUltra = textureQuality === 'high' || isUltra;
  const groundSize = isUltra ? 128 : textureQuality === 'high' ? 96 : 64;
  const wallSize = isUltra ? 96 : textureQuality === 'high' ? 64 : 48;
  const densityScale = (groundSize * groundSize) / (64 * 64);

  const rand = seededRand(theme.cityId.length * 997 + theme.layoutVariant * 31 + 17);

  // Seamless fine-grain mineral asphalt with subtle wear & stone aggregate
  const roadPattern = makeOffscreenPattern(ctx, groundSize, (c, s) => {
    c.fillStyle = theme.roadColor;
    c.fillRect(0, 0, s, s);
    const specks = Math.round(320 * densityScale);
    for (let i = 0; i < specks; i++) {
      const x = Math.floor(rand() * s);
      const y = Math.floor(rand() * s);
      const r = rand();
      c.fillStyle =
        r > 0.56
          ? 'rgba(255,255,255,0.06)'
          : r > 0.2
            ? 'rgba(0,0,0,0.14)'
            : 'rgba(148,163,184,0.08)';
      c.fillRect(x, y, r > 0.74 ? 2 : 1, 1);
    }
    if (isHighOrUltra) {
      // Fine micro-tar grain patches for natural road realism
      for (let i = 0; i < (isUltra ? 18 : 10); i++) {
        c.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.03)';
        c.beginPath();
        c.ellipse(rand() * s, rand() * s, 4 + rand() * 8, 2 + rand() * 4, rand() * Math.PI, 0, Math.PI * 2);
        c.fill();
      }
    }
  });

  // Seamless wet rain-slicked asphalt with cool sky reflections & specular glints
  const wetRoadPattern = makeOffscreenPattern(ctx, groundSize, (c, s) => {
    c.fillStyle = theme.roadColor;
    c.fillRect(0, 0, s, s);
    c.fillStyle = 'rgba(7, 15, 28, 0.38)';
    c.fillRect(0, 0, s, s);
    if (isHighOrUltra) {
      const sheen = c.createLinearGradient(0, 0, s, s);
      sheen.addColorStop(0, isUltra ? 'rgba(186,230,253,0.14)' : 'rgba(186,230,253,0.08)');
      sheen.addColorStop(0.5, 'rgba(15,23,42,0.02)');
      sheen.addColorStop(1, isUltra ? 'rgba(125,211,252,0.16)' : 'rgba(125,211,252,0.09)');
      c.fillStyle = sheen;
      c.fillRect(0, 0, s, s);
    }
    const specks = Math.round(250 * densityScale);
    for (let i = 0; i < specks; i++) {
      const x = Math.floor(rand() * s);
      const y = Math.floor(rand() * s);
      const r = rand();
      c.fillStyle =
        r > 0.65
          ? 'rgba(186,230,253,0.15)'
          : r > 0.35
            ? 'rgba(148,163,184,0.08)'
            : 'rgba(0,0,0,0.22)';
      c.fillRect(x, y, r > 0.78 ? 3 : 1, 1);
    }
  });

  // Isometric-aligned honed stone paving (30-degree diamond joints following world perspective)
  const pavementPattern = makeOffscreenPattern(ctx, groundSize, (c, s) => {
    c.fillStyle = theme.pavementColor;
    c.fillRect(0, 0, s, s);
    const specks = Math.round(190 * densityScale);
    for (let i = 0; i < specks; i++) {
      c.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.065)' : 'rgba(15,23,42,0.07)';
      c.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 2, 1);
    }
    const step = isUltra ? 22 : 24;
    c.strokeStyle = isHighOrUltra ? 'rgba(30, 41, 59, 0.13)' : 'rgba(30, 41, 59, 0.10)';
    c.lineWidth = isUltra ? 0.95 : 0.85;
    for (let k = -s; k <= s * 2; k += step) {
      c.beginPath();
      c.moveTo(k, 0);
      c.lineTo(k + s * 1.732, s);
      c.stroke();
      c.beginPath();
      c.moveTo(k, 0);
      c.lineTo(k - s * 1.732, s);
      c.stroke();
    }
    if (isUltra) {
      // Subtle top-left bevel highlight on stone joints
      c.strokeStyle = 'rgba(255,255,255,0.09)';
      c.lineWidth = 0.65;
      for (let k = -s + 1; k <= s * 2; k += step) {
        c.beginPath();
        c.moveTo(k, 0);
        c.lineTo(k + s * 1.732, s);
        c.stroke();
      }
    }
  });

  // Warm civic plaza isometric diamond stone pavers
  const plazaPattern = makeOffscreenPattern(ctx, groundSize, (c, s) => {
    c.fillStyle = theme.plazaColor;
    c.fillRect(0, 0, s, s);
    const specks = Math.round(165 * densityScale);
    for (let i = 0; i < specks; i++) {
      c.fillStyle = rand() > 0.5 ? 'rgba(255,250,240,0.09)' : 'rgba(65,50,35,0.08)';
      c.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 2, 2);
    }
    const step = 20;
    c.strokeStyle = 'rgba(72, 58, 42, 0.14)';
    c.lineWidth = 0.9;
    for (let k = -s; k <= s * 2; k += step) {
      c.beginPath();
      c.moveTo(k, 0);
      c.lineTo(k + s * 1.732, s);
      c.stroke();
      c.beginPath();
      c.moveTo(k, 0);
      c.lineTo(k - s * 1.732, s);
      c.stroke();
    }
  });

  // Natural park grass with organic blade dappling & sun-dappled turf patches
  const grassPattern = makeOffscreenPattern(ctx, groundSize, (c, s) => {
    c.fillStyle = theme.grassColor;
    c.fillRect(0, 0, s, s);
    c.fillStyle = 'rgba(255,255,255,0.038)';
    c.fillRect(0, 0, s, s / 2);
    const blades = Math.round(220 * densityScale);
    for (let i = 0; i < blades; i++) {
      const x = Math.floor(rand() * s);
      const y = Math.floor(rand() * s);
      const r = rand();
      c.fillStyle =
        r > 0.62
          ? 'rgba(18, 52, 22, 0.17)'
          : r > 0.25
            ? 'rgba(170, 225, 130, 0.12)'
            : 'rgba(120, 165, 85, 0.13)';
      c.fillRect(x, y, isUltra ? 1.5 : 2, isUltra ? 3 : 2);
    }
  });

  // Manicured stadium/training striped football turf
  const pitchTurfPattern = makeOffscreenPattern(ctx, groundSize, (c, s) => {
    c.fillStyle = '#25803b';
    c.fillRect(0, 0, s, s);
    c.fillStyle = isUltra ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.085)';
    c.fillRect(0, 0, s / 2, s);
    const blades = Math.round((isUltra ? 220 : 140) * densityScale);
    for (let i = 0; i < blades; i++) {
      c.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.075)' : 'rgba(220,255,190,0.09)';
      c.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), isUltra ? 2.5 : 2, 1);
    }
  });

  // Architectural facade texture overlays (drawn on top of shaded isometric walls)
  const materials: Record<BuildingMaterialKind, CanvasPattern | null> = {
    red_brick: makeOffscreenPattern(ctx, wallSize, (c, s) => {
      const rowH = isUltra ? 8 : 6;
      const colW = isUltra ? 20 : 16;
      for (let y = 0; y < s; y += rowH) {
        const off = Math.floor(y / rowH) % 2 === 0 ? 0 : colW / 2;
        for (let x = -colW; x < s; x += colW) {
          const r = rand();
          c.fillStyle =
            r > 0.68
              ? 'rgba(0,0,0,0.14)'
              : r < 0.28
                ? 'rgba(255,220,180,0.095)'
                : 'rgba(60,20,10,0.05)';
          c.fillRect(x + off + 1, y + 1, colW - 2, rowH - 2);
          if (isUltra) {
            c.fillStyle = 'rgba(255,255,255,0.045)';
            c.fillRect(x + off + 1, y + 1, colW - 2, 1);
          }
        }
      }
      c.strokeStyle = 'rgba(240, 232, 218, 0.22)';
      c.lineWidth = 0.9;
      for (let y = 0; y < s; y += rowH) {
        c.beginPath();
        c.moveTo(0, y + 0.5);
        c.lineTo(s, y + 0.5);
        c.stroke();
        const off = Math.floor(y / rowH) % 2 === 0 ? 0 : colW / 2;
        for (let x = off; x < s; x += colW) {
          c.beginPath();
          c.moveTo(x + 0.5, y);
          c.lineTo(x + 0.5, y + rowH);
          c.stroke();
        }
      }
    }),
    warm_stucco: makeOffscreenPattern(ctx, wallSize, (c, s) => {
      const grain = Math.round(180 * ((s * s) / (48 * 48)));
      for (let i = 0; i < grain; i++) {
        c.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(65,42,22,0.10)';
        c.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 2, 2);
      }
      c.fillStyle = 'rgba(0,0,0,0.05)';
      c.fillRect(0, Math.floor(s * 0.5), s, 1);
    }),
    terracotta_plaster: makeOffscreenPattern(ctx, wallSize, (c, s) => {
      const grain = Math.round(185 * ((s * s) / (48 * 48)));
      for (let i = 0; i < grain; i++) {
        c.fillStyle = rand() > 0.5 ? 'rgba(255,235,200,0.10)' : 'rgba(85,35,15,0.12)';
        c.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 2, 2);
      }
      c.fillStyle = 'rgba(0,0,0,0.065)';
      c.fillRect(0, Math.floor(s * 0.33), s, 1);
      c.fillRect(0, Math.floor(s * 0.78), s, 1);
    }),
    limestone: makeOffscreenPattern(ctx, wallSize, (c, s) => {
      const rowH = 12;
      const colW = 24;
      for (let y = 0; y < s; y += rowH) {
        const off = Math.floor(y / rowH) % 2 === 0 ? 0 : colW / 2;
        for (let x = -colW; x < s; x += colW) {
          if (rand() > 0.5) {
            c.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.065)';
            c.fillRect(x + off + 1, y + 1, colW - 2, rowH - 2);
          }
        }
      }
      c.strokeStyle = 'rgba(0,0,0,0.14)';
      c.lineWidth = 1;
      for (let y = 0; y < s; y += rowH) {
        c.beginPath();
        c.moveTo(0, y + 0.5);
        c.lineTo(s, y + 0.5);
        c.stroke();
        const off = Math.floor(y / rowH) % 2 === 0 ? 0 : colW / 2;
        for (let x = off; x < s; x += colW) {
          c.beginPath();
          c.moveTo(x + 0.5, y);
          c.lineTo(x + 0.5, y + rowH);
          c.stroke();
        }
      }
    }),
    marble_facade: makeOffscreenPattern(ctx, wallSize, (c, s) => {
      const half = s / 2;
      c.strokeStyle = 'rgba(90,82,70,0.15)';
      c.strokeRect(0.5, 0.5, half - 1, half - 1);
      c.strokeRect(half + 0.5, half + 0.5, half - 1, half - 1);
      c.strokeStyle = 'rgba(255,255,255,0.16)';
      c.beginPath();
      c.moveTo(3, half * 0.6);
      c.lineTo(half * 0.85, 5);
      c.moveTo(half + 2, s - 6);
      c.lineTo(s - 4, half + 4);
      c.stroke();
    }),
    concrete_panel: makeOffscreenPattern(ctx, wallSize, (c, s) => {
      c.strokeStyle = 'rgba(0,0,0,0.16)';
      c.strokeRect(0.5, 0.5, s - 1, s / 2 - 1);
      c.strokeRect(0.5, s / 2 + 0.5, s - 1, s / 2 - 1);
      c.fillStyle = 'rgba(0,0,0,0.19)';
      c.fillRect(5, 5, 2, 2);
      c.fillRect(s - 7, 5, 2, 2);
      c.fillRect(5, s / 2 + 5, 2, 2);
      c.fillRect(s - 7, s / 2 + 5, 2, 2);
      c.fillStyle = 'rgba(0,0,0,0.06)';
      c.fillRect(5, 7, 2, 9);
      c.fillRect(s - 7, 7, 2, 9);
    }),
    modern_glass: makeOffscreenPattern(ctx, wallSize, (c, s) => {
      c.fillStyle = 'rgba(186,230,253,0.19)';
      c.beginPath();
      c.moveTo(0, s * 0.36);
      c.lineTo(s * 0.36, 0);
      c.lineTo(s * 0.62, 0);
      c.lineTo(0, s * 0.62);
      c.closePath();
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.10)';
      c.beginPath();
      c.moveTo(s * 0.34, s);
      c.lineTo(s, s * 0.34);
      c.lineTo(s, s * 0.50);
      c.lineTo(s * 0.50, s);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(15,23,42,0.30)';
      c.lineWidth = 1;
      const cell = isUltra ? 16 : 12;
      for (let x = 0; x < s; x += cell) {
        c.beginPath();
        c.moveTo(x + 0.5, 0);
        c.lineTo(x + 0.5, s);
        c.stroke();
      }
      for (let y = 0; y < s; y += cell) {
        c.beginPath();
        c.moveTo(0, y + 0.5);
        c.lineTo(s, y + 0.5);
        c.stroke();
      }
    }),
    steel_cladding: makeOffscreenPattern(ctx, 32, (c, s) => {
      c.fillStyle = 'rgba(255,255,255,0.10)';
      for (let x = 0; x < s; x += 8) {
        c.fillRect(x, 0, 3, s);
      }
      c.fillStyle = 'rgba(0,0,0,0.13)';
      for (let x = 4; x < s; x += 8) {
        c.fillRect(x, 0, 1.5, s);
      }
    }),
    timber_stone: makeOffscreenPattern(ctx, wallSize, (c, s) => {
      c.strokeStyle = 'rgba(72,48,28,0.26)';
      c.lineWidth = 2;
      c.strokeRect(1, 1, s - 2, s - 2);
      c.beginPath();
      c.moveTo(0, s / 2);
      c.lineTo(s, s / 2);
      c.moveTo(s / 2, 0);
      c.lineTo(s / 2, s);
      c.moveTo(2, 2);
      c.lineTo(s / 2, s / 2);
      c.stroke();
    }),
  };

  const atlas: ProceduralTextureAtlas = {
    cityId: theme.cityId,
    quality: textureQuality,
    roadPattern,
    wetRoadPattern,
    pavementPattern,
    plazaPattern,
    grassPattern,
    pitchTurfPattern,
    materials,
  };
  atlasCache.set(tierKey, atlas);
  return atlas;
}
