import React, { useEffect, useRef } from 'react';
import type { ClubKitPalette } from '../../game/clubs';

interface CartoonPlayerParams {
  x: number;
  y: number;
  scale: number;
  dirSign: 1 | -1;
  jersey: string;
  jerseyShade: string;
  shorts: string;
  socks: string;
  skinTone: string;
  hairColor: string;
  number: number;
  stride: number;
  lean?: number;
}

/**
 * Draws an illustrated footballer avatar matching the match renderer's
 * anatomical proportions, depth-tinted outlines, facial detail, jersey shading & boots.
 */
function drawGameStylePlayer(ctx: CanvasRenderingContext2D, p: CartoonPlayerParams): void {
  const s = p.scale;
  const dirSign = p.dirSign;
  const outline = 'rgba(12, 18, 22, 0.48)';
  const lw = Math.max(0.85, 1.05 * s);

  ctx.save();
  ctx.translate(p.x, p.y);

  // Soft grounded contact shadow + subtle directional stadium cast shadow
  ctx.fillStyle = 'rgba(6, 16, 8, 0.24)';
  ctx.beginPath();
  ctx.ellipse(3.5 * s, 2.2 * s, 16.5 * s, 5.4 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(5, 14, 6, 0.36)';
  ctx.beginPath();
  ctx.ellipse(0, 1.4 * s, 12.2 * s, 4.4 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  const bob = Math.abs(Math.sin(p.stride)) * 1.9 * s;
  ctx.translate(0, -bob);
  ctx.rotate((p.lean ?? 0.08) * dirSign);

  const legSwing = Math.sin(p.stride) * 7.2 * s;
  const armSwing = -Math.sin(p.stride) * 5.2 * s;

  const drawLeg = (offsetX: number, swing: number, isFront: boolean) => {
    const hipX = offsetX;
    const hipY = -16.2 * s;
    const kneeX = hipX + swing * 0.62 + dirSign * 1.4 * s;
    const kneeY = -8.8 * s - Math.max(0, swing * dirSign * 0.16);
    const footX = hipX + swing;
    const footY = -1 * s - Math.max(0, isFront ? swing * dirSign * 0.22 : -swing * dirSign * 0.22);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Thigh (skin)
    ctx.strokeStyle = outline;
    ctx.lineWidth = 5.8 * s;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.stroke();
    ctx.strokeStyle = p.skinTone;
    ctx.lineWidth = 4.4 * s;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.stroke();

    // Knee cap shade
    ctx.fillStyle = isFront ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)';
    ctx.beginPath();
    ctx.arc(kneeX, kneeY, 1.9 * s, 0, Math.PI * 2);
    ctx.fill();

    // Football sock (calf -> ankle)
    ctx.strokeStyle = outline;
    ctx.lineWidth = 5.2 * s;
    ctx.beginPath();
    ctx.moveTo(kneeX, kneeY + 0.5 * s);
    ctx.lineTo(footX, footY - 1.4 * s);
    ctx.stroke();
    ctx.strokeStyle = p.socks;
    ctx.lineWidth = 3.9 * s;
    ctx.beginPath();
    ctx.moveTo(kneeX, kneeY + 0.5 * s);
    ctx.lineTo(footX, footY - 1.4 * s);
    ctx.stroke();

    // Subtle sock fold band
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.moveTo(kneeX - 1.8 * s, kneeY + 1.6 * s);
    ctx.lineTo(kneeX + 1.8 * s, kneeY + 1.6 * s);
    ctx.stroke();

    // Sculpted leather football boot
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.moveTo(footX - 2.1 * s, footY + 0.4 * s);
    ctx.quadraticCurveTo(footX - 2.2 * s, footY - 1.9 * s, footX + dirSign * 0.4 * s, footY - 2.1 * s);
    ctx.quadraticCurveTo(footX + dirSign * 3.8 * s, footY - 1.2 * s, footX + dirSign * 5.2 * s, footY + 0.2 * s);
    ctx.lineTo(footX - 1.8 * s, footY + 0.7 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.beginPath();
    ctx.ellipse(footX + dirSign * 2.1 * s, footY - 0.8 * s, 1.5 * s, 0.42 * s, 0.14 * dirSign, 0, Math.PI * 2);
    ctx.fill();
  };

  drawLeg(-3.0 * s, -legSwing, false);
  drawLeg(3.0 * s, legSwing, true);

  // Shorts with subtle depth crease
  ctx.fillStyle = p.shorts;
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.roundRect(-7.4 * s, -22.2 * s, 14.8 * s, 9.2 * s, 2.8 * s);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(-0.5 * s, -17.5 * s, 1.0 * s, 4.4 * s);

  const drawArm = (shX: number, elX: number, handX: number, sleeveFill: string, isFront: boolean) => {
    const shY = -33.6 * s;
    const elY = -28 * s;
    const handY = -22.5 * s;
    ctx.lineCap = 'round';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 4.6 * s;
    ctx.beginPath();
    ctx.moveTo(elX, elY);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    ctx.strokeStyle = p.skinTone;
    ctx.lineWidth = 3.2 * s;
    ctx.beginPath();
    ctx.moveTo(elX, elY);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 5.4 * s;
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo(elX, elY);
    ctx.stroke();
    ctx.strokeStyle = sleeveFill;
    ctx.lineWidth = 4.0 * s;
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo(elX, elY);
    ctx.stroke();
    if (isFront) {
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(shX + dirSign * 0.4 * s, shY - 0.5 * s, 1.4 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  drawArm(-6.2 * s * dirSign, -8.2 * s * dirSign + armSwing * 0.55, -9.2 * s * dirSign + armSwing, p.jerseyShade, false);

  // Athletic V-taper Torso / Jersey
  const torsoGrad = ctx.createLinearGradient(-9 * s, -37 * s, 9 * s, -21 * s);
  torsoGrad.addColorStop(0, p.jerseyShade);
  torsoGrad.addColorStop(0.5, p.jersey);
  torsoGrad.addColorStop(1, p.jerseyShade);
  ctx.fillStyle = torsoGrad;
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(-4.8 * s, -37.2 * s);
  ctx.quadraticCurveTo(0, -38.2 * s, 4.8 * s, -37.2 * s);
  ctx.quadraticCurveTo(9.4 * s, -35.8 * s, 8.8 * s, -31.8 * s);
  ctx.quadraticCurveTo(8.1 * s, -26.5 * s, 7.2 * s, -20.8 * s);
  ctx.quadraticCurveTo(0, -19.8 * s, -7.2 * s, -20.8 * s);
  ctx.quadraticCurveTo(-8.1 * s, -26.5 * s, -8.8 * s, -31.8 * s);
  ctx.quadraticCurveTo(-9.4 * s, -35.8 * s, -4.8 * s, -37.2 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle fabric light fold & crew collar
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.ellipse(-2.5 * s, -34.2 * s, 3.8 * s, 1.4 * s, -0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.78)';
  ctx.lineWidth = Math.max(1.0, 1.4 * s);
  ctx.beginPath();
  ctx.arc(0, -37.2 * s, 3.2 * s, 0.2, Math.PI - 0.2);
  ctx.stroke();

  const isLightJersey = p.jersey.toLowerCase() === '#f8fafc' || p.jersey.toLowerCase() === '#f1f5f9';
  ctx.fillStyle = isLightJersey ? '#0f172a' : 'rgba(255,255,255,0.95)';
  ctx.font = `800 ${Math.max(8, 9.0 * s)}px "Barlow Condensed", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), 0.3 * s, -28.0 * s);

  drawArm(6.2 * s * dirSign, 8.2 * s * dirSign - armSwing * 0.55, 9.2 * s * dirSign - armSwing, p.jersey, true);

  // Neck
  ctx.fillStyle = p.skinTone;
  ctx.fillRect(-1.8 * s + dirSign * 0.2 * s, -39.4 * s, 3.6 * s, 3.4 * s);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(-1.8 * s + dirSign * 0.2 * s, -39.4 * s, 3.6 * s, 1.5 * s);

  // Modeled Head & Subtle Facial Features
  const hx = dirSign * 0.7 * s;
  const hy = -43.5 * s;
  const skinGrad = ctx.createRadialGradient(hx + dirSign * 1.4 * s, hy - 1.5 * s, 0.8 * s, hx, hy, 6.8 * s);
  skinGrad.addColorStop(0, p.skinTone);
  skinGrad.addColorStop(1, 'rgba(0,0,0,0.2)');
  ctx.fillStyle = p.skinTone;
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.ellipse(hx, hy, 5.4 * s, 6.1 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = skinGrad;
  ctx.fill();
  ctx.stroke();

  // Subtle eyes & brow
  ctx.fillStyle = '#18181b';
  const eyeX1 = hx + dirSign * 0.4 * s;
  const eyeX2 = hx + dirSign * 2.8 * s;
  ctx.beginPath();
  ctx.arc(eyeX1, hy - 0.2 * s, 0.62 * s, 0, Math.PI * 2);
  ctx.arc(eyeX2, hy - 0.2 * s, 0.62 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p.hairColor;
  ctx.lineWidth = Math.max(0.75, 0.9 * s);
  ctx.beginPath();
  ctx.moveTo(eyeX1 - 0.8 * s, hy - 1.45 * s);
  ctx.lineTo(eyeX1 + 0.8 * s, hy - 1.55 * s);
  ctx.moveTo(eyeX2 - 0.75 * s, hy - 1.55 * s);
  ctx.lineTo(eyeX2 + 0.85 * s, hy - 1.35 * s);
  ctx.stroke();

  // Styled Hair Cap with Natural Sheen
  ctx.fillStyle = p.hairColor;
  ctx.beginPath();
  ctx.ellipse(hx - dirSign * 0.4 * s, hy - 3.6 * s, 5.6 * s, 3.3 * s, -0.06 * dirSign, Math.PI, Math.PI * 2);
  ctx.quadraticCurveTo(hx + dirSign * 5.2 * s, hy - 1.8 * s, hx + dirSign * 4.4 * s, hy - 1.8 * s);
  ctx.quadraticCurveTo(hx, hy - 3.2 * s, hx - dirSign * 5.4 * s, hy - 1.1 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.ellipse(hx - dirSign * 0.6 * s, hy - 5.1 * s, 2.4 * s, 0.95 * s, -0.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawGameStyleBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  z: number,
  radius: number,
  rotation: number
): void {
  // Ground shadow strictly below ball
  const heightNorm = Math.min(1, z / 32);
  ctx.save();
  ctx.fillStyle = `rgba(6, 20, 4, ${(0.42 * (1 - heightNorm * 0.4)).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(x, y + 1, radius * 1.15 * (1 - heightNorm * 0.2), radius * 0.52 * (1 - heightNorm * 0.2), 0, 0, Math.PI * 2);
  ctx.fill();

  // Ball sphere lifted by z
  const by = y - radius * 0.78 - z;
  ctx.translate(x, by);
  const grad = ctx.createRadialGradient(-radius * 0.3, -radius * 0.35, radius * 0.1, 0, 0, radius);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.74, '#f1f5f9');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  // Classic rotated pentagons
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, radius - 0.6, 0, Math.PI * 2);
  ctx.clip();
  ctx.rotate(rotation);
  ctx.fillStyle = '#111827';
  const drawPent = (px: number, py: number, pr: number) => {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      const vx = px + Math.cos(a) * pr;
      const vy = py + Math.sin(a) * pr;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fill();
  };
  drawPent(0, 0, radius * 0.38);
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
    drawPent(Math.cos(a) * radius * 0.94, Math.sin(a) * radius * 0.94, radius * 0.32);
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(18, 24, 20, 0.56)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Live 2D cartoon gameplay scene inside the Exhibition mode card,
 * rendered with Striker Five's exact player sprites, outlines, football & striped pitch.
 */
export const ExhibitionCardArtwork: React.FC<{ className?: string }> = ({ className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const w = 320;
    const h = 152;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;

    const render = (tSec: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Realistic muted olive-emerald mowed stadium pitch
      const stripeCount = 8;
      const stripeW = w / stripeCount;
      for (let i = 0; i < stripeCount; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#2e5d24' : '#386e2b';
        ctx.fillRect(i * stripeW, 0, stripeW + 0.5, h);
      }

      // Soft top vignette to blend seamlessly below the navy card header
      const topShade = ctx.createLinearGradient(0, 0, 0, 34);
      topShade.addColorStop(0, 'rgba(13, 42, 16, 0.36)');
      topShade.addColorStop(1, 'rgba(13, 42, 16, 0)');
      ctx.fillStyle = topShade;
      ctx.fillRect(0, 0, w, 34);

      // Crisp white midfield pitch marking
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, 0);
      ctx.lineTo(w * 0.5, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.68, 44, 18, 0, 0, Math.PI * 2);
      ctx.stroke();

      const phase = prefersReduced ? 0.8 : tSec * 3.8;
      const drift = prefersReduced ? 0 : Math.sin(tSec * 1.6) * 5;
      const ballBounce = prefersReduced ? 0 : Math.abs(Math.sin(tSec * 3.2)) * 4.5;

      // Controlled Blue Player Glow Ring
      ctx.strokeStyle = 'rgba(56, 232, 255, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(96 + drift, 118, 25, 11, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Blue #9 Attacker (Azure United) — exact Striker Five sprite style!
      drawGameStylePlayer(ctx, {
        x: 96 + drift,
        y: 118,
        scale: 1.52,
        dirSign: 1,
        jersey: '#59baf0',
        jerseyShade: '#3593cc',
        shorts: '#f4f7fb',
        socks: '#4eaee6',
        skinTone: '#dfa980',
        hairColor: '#2a221d',
        number: 9,
        stride: phase,
        lean: 0.12,
      });

      // Red #11 Opponent (Crimson FC) closing down
      drawGameStylePlayer(ctx, {
        x: 226 - drift * 0.8,
        y: 118,
        scale: 1.52,
        dirSign: -1,
        jersey: '#c8232c',
        jerseyShade: '#96151d',
        shorts: '#b51c25',
        socks: '#b81d26',
        skinTone: '#b87d56',
        hairColor: '#1f1a17',
        number: 11,
        stride: phase + 1.4,
        lean: 0.11,
      });

      // Classic Striker Five Football with synchronized shadow
      drawGameStyleBall(ctx, 160 + drift * 0.5, 122, ballBounce, 11.5, prefersReduced ? 0.3 : tSec * 2.4);
    };

    const startTs = performance.now();
    if (prefersReduced) {
      render(0);
      return;
    }

    const tick = (now: number) => {
      render((now - startTs) / 1000);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Football Blitz 2027 2D match preview artwork"
      className={`block h-full w-full object-cover ${className}`}
    />
  );
};

/**
 * Compact 2D kit preview sprite rendered in Exhibition Match Setup using the
 * exact Football Blitz 2027 player proportions and live club kit palette.
 */
export const PlayerKitPreview: React.FC<{
  kit: ClubKitPalette;
  facing?: 1 | -1;
  number?: number;
  skinTone?: string;
  hairColor?: string;
}> = ({
  kit,
  facing = 1,
  number = 9,
  skinTone = '#dfa980',
  hairColor = '#2a221d',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 96;
    const h = 96;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Mini turf disc beneath player boots
    ctx.fillStyle = '#4ba825';
    ctx.beginPath();
    ctx.ellipse(w / 2, h - 13, 32, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    drawGameStylePlayer(ctx, {
      x: w / 2,
      y: h - 14,
      scale: 1.48,
      dirSign: facing,
      jersey: kit.jersey,
      jerseyShade: kit.jerseyShade,
      shorts: kit.shorts,
      socks: kit.socks,
      skinTone,
      hairColor,
      number,
      stride: 0.45,
      lean: 0.05,
    });
  }, [kit, facing, number, skinTone, hairColor]);

  return (
    <canvas
      ref={canvasRef}
      width={96}
      height={96}
      aria-hidden="true"
      className="h-[74px] w-[74px] sm:h-[88px] sm:w-[88px] shrink-0"
    />
  );
};

/**
 * Live 2D cartoon showcase scene inside the unlocked Player Career mode card on MainMenu,
 * rendered with Football Blitz 2027's exact player sprites, outlines, ball & striped pitch.
 */
export const PlayerCareerCardArtwork: React.FC<{ className?: string }> = ({ className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const w = 320;
    const h = 152;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;

    const render = (tSec: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Realistic muted olive-emerald mowed stadium pitch
      const stripeCount = 8;
      const stripeW = w / stripeCount;
      for (let i = 0; i < stripeCount; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#2e5d24' : '#386e2b';
        ctx.fillRect(i * stripeW, 0, stripeW + 0.5, h);
      }

      // Soft top vignette below card header
      const topShade = ctx.createLinearGradient(0, 0, 0, 34);
      topShade.addColorStop(0, 'rgba(13, 42, 16, 0.36)');
      topShade.addColorStop(1, 'rgba(13, 42, 16, 0)');
      ctx.fillStyle = topShade;
      ctx.fillRect(0, 0, w, 34);

      // Penalty arc / centre spot pitch line accent
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.78, 62, 22, 0, 0, Math.PI * 2);
      ctx.stroke();

      const phase = prefersReduced ? 0.65 : tSec * 3.5;
      const drift = prefersReduced ? 0 : Math.sin(tSec * 1.4) * 4;
      const ballBounce = prefersReduced ? 0 : Math.abs(Math.sin(tSec * 3.0)) * 4;

      // Golden star spotlight ring under the created career player
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(w * 0.44 + drift, 120, 29, 12, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Star Career #10 Player in Football Blitz 2027 Navy & Gold Kit
      drawGameStylePlayer(ctx, {
        x: w * 0.44 + drift,
        y: 119,
        scale: 1.62,
        dirSign: 1,
        jersey: '#1d4ed8',
        jerseyShade: '#1e3a8a',
        shorts: '#0f172a',
        socks: '#facc15',
        skinTone: '#dfa980',
        hairColor: '#1c1816',
        number: 10,
        stride: phase,
        lean: 0.1,
      });

      // Football at their feet
      drawGameStyleBall(
        ctx,
        w * 0.44 + 48 + drift * 0.7,
        123,
        ballBounce,
        11.5,
        prefersReduced ? 0.4 : tSec * 2.6
      );
    };

    const startTs = performance.now();
    if (prefersReduced) {
      render(0);
      return;
    }

    const tick = (now: number) => {
      render((now - startTs) / 1000);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Football Blitz 2027 Player Career 2D preview artwork"
      className={`block h-full w-full object-cover ${className}`}
    />
  );
};

/**
 * Live 2D cartoon footballer preview for Player Career creation, home, and profile screens.
 * Uses the exact Football Blitz 2027 player proportions, outline weight, boots, and hair cap.
 */
export const CreatedPlayerAvatar: React.FC<{
  shirtNumber: number;
  skinTone: string;
  hairColor: string;
  isGoalkeeper?: boolean;
  heightCm?: number;
  className?: string;
}> = ({
  shirtNumber,
  skinTone,
  hairColor,
  isGoalkeeper = false,
  heightCm = 180,
  className = 'h-[118px] w-[118px]',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 132;
    const h = 132;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Subtle height scale factor (160cm -> 0.93x, 205cm -> 1.07x)
    const heightScale = 1 + Math.max(-0.07, Math.min(0.07, ((heightCm - 180) / 25) * 0.07));

    // Realistic stadium turf plinth beneath player boots
    const turfGrad = ctx.createRadialGradient(w / 2, h - 18, 6, w / 2, h - 18, 46);
    turfGrad.addColorStop(0, '#3e772c');
    turfGrad.addColorStop(1, '#1e3e19');
    ctx.fillStyle = turfGrad;
    ctx.beginPath();
    ctx.ellipse(w / 2, h - 18, 44, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isGoalkeeper ? 'rgba(245, 196, 66, 0.58)' : 'rgba(148, 197, 232, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    drawGameStylePlayer(ctx, {
      x: w / 2 - 4,
      y: h - 20,
      scale: 1.92 * heightScale,
      dirSign: 1,
      jersey: isGoalkeeper ? '#f59e0b' : '#1d4ed8',
      jerseyShade: isGoalkeeper ? '#b45309' : '#1e3a8a',
      shorts: '#0f172a',
      socks: isGoalkeeper ? '#facc15' : '#38bdf8',
      skinTone,
      hairColor,
      number: shirtNumber,
      stride: 0.42,
      lean: 0.04,
    });

    drawGameStyleBall(ctx, w / 2 + 28, h - 16, 0, 9.5, 0.4);
  }, [shirtNumber, skinTone, hairColor, isGoalkeeper, heightCm]);

  return (
    <canvas
      ref={canvasRef}
      width={132}
      height={132}
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    />
  );
};

