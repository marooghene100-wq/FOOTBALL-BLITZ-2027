import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Droplets,
  HeartPulse,
  Pause,
  Play,
  RotateCcw,
  Trees,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import aquaticPoolBackdrop from '../../../assets/images/card_aquatic_pool_real_1797798067621.jpg';
import {
  createParkWalkState,
  createSwimRecoveryState,
  getStrokeStyleMeta,
  stepParkWalk,
  stepSwimRecovery,
  type ParkWalkState,
  type SwimRecoveryState,
  type SwimStrokeStyle,
  type WellnessKind,
} from '../../../game/openWorld/wellnessEngine';
import type { OpenWorldTimeOfDay } from '../../../game/openWorld/types';

interface WellnessActivityOverlayProps {
  kind: WellnessKind;
  playerName: string;
  playerSkinTone?: string;
  playerHairColor?: string;
  timeOfDay: OpenWorldTimeOfDay;
  walletBalance: number;
  canClaimRewardToday: boolean;
  onComplete: (result: { kind: WellnessKind; photoTaken?: boolean }) => void;
  onClose: () => void;
}

const CANVAS_W = 1000;
const CANVAS_H = 520;

const STROKE_STYLES: SwimStrokeStyle[] = ['freestyle', 'breaststroke', 'backstroke'];

class WellnessAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted = false;

  private ensure(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (!this.noiseBuffer && this.ctx) {
        const len = Math.floor(this.ctx.sampleRate * 0.6);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.04 * white) / 1.04;
          data[i] = last * 2.2 + white * 0.25;
        }
        this.noiseBuffer = buf;
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  playSplash(intensity = 0.7): void {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620 + intensity * 480, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.28 + intensity * 0.14);
    filter.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09 + intensity * 0.09, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34 + intensity * 0.18);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.56);
  }

  playChime(notes: number[]): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.001, now + idx * 0.09);
      gain.gain.linearRampToValueAtTime(0.075, now + idx * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.09 + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.46);
    });
  }

  playStep(): void {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340 + Math.random() * 140;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.032, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.095);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.12);
  }

  playShutter(): void {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.09);
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawArticulatedSwimmer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: 1 | -1,
  strokeStyle: SwimStrokeStyle,
  strokePhase: number,
  kickPhase: number,
  skinTone: string,
  hairColor: string,
  capColor: string,
  suitColor: string,
  turnProgress: number, // 0 = normal, >0 = executing flip turn
  scale = 1
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * scale, scale);

  // Subtle flip-turn somersault tuck
  if (turnProgress > 0) {
    const tuck = Math.sin(turnProgress * Math.PI);
    ctx.rotate(turnProgress * Math.PI * 1.15);
    ctx.scale(1 - tuck * 0.34, 1 + tuck * 0.14);
  }

  // Body roll illusion for freestyle/backstroke
  const roll =
    strokeStyle === 'breaststroke' ? 0 : Math.sin(strokePhase) * 0.16;

  // Underwater drop shadow
  ctx.save();
  ctx.translate(-3, 7);
  ctx.fillStyle = 'rgba(2, 44, 73, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 34, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Legs & fluttering / frog kick
  if (strokeStyle === 'breaststroke') {
    const frog = (Math.sin(strokePhase - 0.8) + 1) * 0.5;
    const kneeBend = Math.sin(frog * Math.PI);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.strokeStyle = skinTone;
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-12, side * 5);
      const kneeX = -26 + kneeBend * 4;
      const kneeY = side * (6 + kneeBend * 12);
      const footX = -42 + kneeBend * 9;
      const footY = side * (5 + kneeBend * 15);
      ctx.lineTo(kneeX, kneeY);
      ctx.lineTo(footX, footY);
      ctx.stroke();

      // Foot white foam wake
      if (kneeBend > 0.35) {
        ctx.fillStyle = `rgba(224, 247, 255, ${(kneeBend * 0.45).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(footX - 3, footY, 6, 3, side * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  } else {
    // Alternating flutter kick
    for (const side of [-1, 1]) {
      const k = Math.sin(kickPhase + (side === 1 ? 0 : Math.PI));
      const len = 29 + k * 2.5;
      const spread = side * 5 + k * 2.4;
      ctx.strokeStyle = skinTone;
      ctx.lineWidth = 6.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-12, side * 5);
      ctx.lineTo(-12 - len, spread);
      ctx.stroke();

      // Flutter splash froth at feet
      if (k > 0.25) {
        ctx.fillStyle = `rgba(240, 249, 255, ${(0.28 + k * 0.38).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(-12 - len - 3, spread, 5.5 + k * 3, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Swimsuit trunks / lower torso
  ctx.fillStyle = suitColor;
  ctx.beginPath();
  ctx.ellipse(-9, 0, 11, 8.8 - Math.abs(roll) * 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Back/chest torso
  ctx.fillStyle = strokeStyle === 'backstroke' ? skinTone : skinTone;
  ctx.beginPath();
  ctx.ellipse(5, 0, 17, 10.2 - Math.abs(roll) * 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle torso shading (shoulder blades for freestyle/breaststroke, chest line for backstroke)
  if (strokeStyle === 'backstroke') {
    ctx.fillStyle = suitColor;
    ctx.beginPath();
    ctx.ellipse(-4, 0, 10.5, 8.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(2, -4);
    ctx.lineTo(10, -4);
    ctx.moveTo(2, 4);
    ctx.lineTo(10, 4);
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.ellipse(8, -2, 10, 5.5, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Arms!
  const drawArm = (side: -1 | 1, angle: number, overWater: boolean, reach = 1) => {
    ctx.save();
    ctx.translate(14, side * 9.5);
    const ex = Math.cos(angle) * 14 * reach;
    const ey = side * Math.sin(angle) * 12 * reach + (overWater ? side * 3 : side * 2);
    const hx = Math.cos(angle * 0.72) * 28 * reach;
    const hy = Math.sin(angle) * side * 14 * reach + (overWater ? side * 5 : side * 4);

    if (overWater) {
      // Soft arm shadow on water beneath lifted elbow
      ctx.strokeStyle = 'rgba(2, 54, 88, 0.25)';
      ctx.lineWidth = 6.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.lineTo(ex + 2, ey + 6);
      ctx.lineTo(hx + 2, hy + 5);
      ctx.stroke();
    }

    ctx.globalAlpha = overWater ? 1 : 0.74;
    ctx.strokeStyle = skinTone;
    ctx.lineWidth = overWater ? 6.2 : 5.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(ex, ey);
    ctx.lineTo(hx, hy);
    ctx.stroke();

    // Hand entry splash ring
    if (!overWater && Math.abs(hx) > 19) {
      ctx.fillStyle = 'rgba(224, 247, 255, 0.5)';
      ctx.beginPath();
      ctx.arc(hx, hy, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  if (strokeStyle === 'breaststroke') {
    const p = Math.sin(strokePhase); // -1..1
    const sweepAngle = 0.2 + ((p + 1) * 0.5) * 1.65;
    const reach = 0.85 + Math.cos(strokePhase * 0.5) * 0.2;
    drawArm(-1, sweepAngle, p > 0.6, reach);
    drawArm(1, sweepAngle, p > 0.6, reach);
  } else {
    // Alternating Freestyle / Backstroke arms
    for (const side of [-1, 1] as const) {
      const phase = strokePhase + (side === 1 ? 0 : Math.PI);
      const s = Math.sin(phase);
      const c = Math.cos(phase);
      const overWater = s > 0;
      const angle = overWater ? Math.PI * (0.1 + (1 - c) * 0.35) : Math.PI * (0.85 - (1 - c) * 0.35);
      drawArm(side, strokeStyle === 'backstroke' ? angle * 0.92 : angle, overWater, 1);
    }
  }

  // Head (with swim cap & side breathing turn)
  const breathTurn =
    strokeStyle === 'freestyle' && Math.sin(strokePhase) > 0.55
      ? (Math.sin(strokePhase) - 0.55) * 0.85
      : 0;
  ctx.save();
  ctx.translate(23, breathTurn * 2.4);
  ctx.rotate(breathTurn * 0.45);

  if (strokeStyle === 'backstroke') {
    // Face-up head: skin face + cap on forehead/back + goggles
    ctx.fillStyle = capColor;
    ctx.beginPath();
    ctx.arc(-1, 0, 8.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = skinTone;
    ctx.beginPath();
    ctx.ellipse(2, 0, 6.2, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Goggles facing skyward
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0.5, -5.2, 3.2, 4.0);
    ctx.fillRect(0.5, 1.2, 3.2, 4.0);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(1.1, -4.5, 2.0, 2.6);
    ctx.fillRect(1.1, 1.9, 2.0, 2.6);
  } else {
    // Face-down / side-breathing head
    ctx.fillStyle = skinTone;
    ctx.beginPath();
    ctx.arc(1, 0, 8.4, 0, Math.PI * 2);
    ctx.fill();
    // Hair peek at nape
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.arc(-4.5, 0, 4.8, 0, Math.PI * 2);
    ctx.fill();
    // Swim cap
    ctx.fillStyle = capColor;
    ctx.beginPath();
    ctx.arc(0.5, 0, 8.6, Math.PI * 0.45, Math.PI * 1.55);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(2, 0, 7.6, 8.1, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cap highlight
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(1, -2.5, 4.4, 2.2, -0.2, 0, Math.PI * 2);
    ctx.fill();
    // Goggles strap & lenses when turning to breathe or lifting for breaststroke
    if (breathTurn > 0.12 || (strokeStyle === 'breaststroke' && Math.sin(strokePhase) > 0.35)) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4.5, -5, 2.4, 3.8);
      ctx.fillRect(4.5, 1.2, 2.4, 3.8);
    }
  }
  ctx.restore();

  // Subtle bow wave around head
  ctx.strokeStyle = 'rgba(240, 249, 255, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(23, 0, 12.5, -0.95, 0.95);
  ctx.stroke();

  ctx.restore();
}

function drawSwimScene(
  ctx: CanvasRenderingContext2D,
  state: SwimRecoveryState,
  playerSkinTone: string,
  playerHairColor: string,
  playerName: string,
  callout: { text: string; alpha: number } | null
): void {
  const deckTop = 58;
  const deckBot = 462;
  const poolX = 56;
  const poolW = CANVAS_W - 112;
  const poolY = deckTop;
  const poolH = deckBot - deckTop;

  // 1. Warm Architectural Travertine Stone Pool Deck
  const deckGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  deckGrad.addColorStop(0, '#cfc5b4');
  deckGrad.addColorStop(0.5, '#c2b6a3');
  deckGrad.addColorStop(1, '#afa28f');
  ctx.fillStyle = deckGrad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Subtle stone tile seams
  ctx.strokeStyle = 'rgba(68, 60, 48, 0.16)';
  ctx.lineWidth = 1;
  for (let tx = 0; tx < CANVAS_W; tx += 52) {
    ctx.beginPath();
    ctx.moveTo(tx, 0);
    ctx.lineTo(tx, deckTop);
    ctx.moveTo(tx, deckBot);
    ctx.lineTo(tx, CANVAS_H);
    ctx.stroke();
  }
  // Honed limestone coping lip
  ctx.fillStyle = '#ddd4c4';
  ctx.fillRect(poolX - 10, poolY - 10, poolW + 20, poolH + 20);
  ctx.strokeStyle = '#8b8070';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(poolX - 10, poolY - 10, poolW + 20, poolH + 20);

  // 2. Calm Deep Teal Heated Indoor Pool Water
  const waterGrad = ctx.createLinearGradient(poolX, poolY, poolX, poolY + poolH);
  waterGrad.addColorStop(0, '#0f5c70');
  waterGrad.addColorStop(0.28, '#147287');
  waterGrad.addColorStop(0.52, '#177e91');
  waterGrad.addColorStop(0.8, '#0f5c70');
  waterGrad.addColorStop(1, '#0b4557');
  ctx.fillStyle = waterGrad;
  ctx.fillRect(poolX, poolY, poolW, poolH);

  // Pool inner wall shadow (gives crisp 3D depth!)
  const wallShadow = ctx.createLinearGradient(poolX, poolY, poolX, poolY + 26);
  wallShadow.addColorStop(0, 'rgba(3, 35, 62, 0.42)');
  wallShadow.addColorStop(1, 'rgba(3, 35, 62, 0)');
  ctx.fillStyle = wallShadow;
  ctx.fillRect(poolX, poolY, poolW, 26);

  const sideShadowL = ctx.createLinearGradient(poolX, 0, poolX + 18, 0);
  sideShadowL.addColorStop(0, 'rgba(3, 35, 62, 0.35)');
  sideShadowL.addColorStop(1, 'rgba(3, 35, 62, 0)');
  ctx.fillStyle = sideShadowL;
  ctx.fillRect(poolX, poolY, 18, poolH);

  // Subtle floor ceramic tile grid under water
  ctx.save();
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.1)';
  ctx.lineWidth = 1;
  for (let gx = poolX + 36; gx < poolX + poolW; gx += 36) {
    ctx.beginPath();
    ctx.moveTo(gx, poolY);
    ctx.lineTo(gx, poolY + poolH);
    ctx.stroke();
  }
  for (let gy = poolY + 34; gy < poolY + poolH; gy += 34) {
    ctx.beginPath();
    ctx.moveTo(poolX, gy);
    ctx.lineTo(poolX + poolW, gy);
    ctx.stroke();
  }
  ctx.restore();

  // 3. Underwater Lane Lines with Iconic T-Bars (3 wide lanes)
  const laneCount = 3;
  const laneHeight = poolH / laneCount;
  for (let l = 0; l < laneCount; l++) {
    const cy = poolY + laneHeight * (l + 0.5);
    const lineLeft = poolX + 52;
    const lineRight = poolX + poolW - 52;
    ctx.fillStyle = l === 1 ? 'rgba(15, 23, 42, 0.78)' : 'rgba(15, 23, 42, 0.58)';
    ctx.fillRect(lineLeft, cy - 4, lineRight - lineLeft, 8);
    // T-bars at both ends
    ctx.fillRect(lineLeft - 6, cy - 22, 8, 44);
    ctx.fillRect(lineRight - 2, cy - 22, 8, 44);

    // Subtle distance markers on top deck
    if (l === 0) {
      ctx.fillStyle = '#334155';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('0m', poolX + 2, deckTop - 22);
      ctx.fillText('12.5m', poolX + poolW * 0.5, deckTop - 22);
      ctx.fillText('25m', poolX + poolW - 4, deckTop - 22);
    }

    // Lane number plate on left deck
    drawRoundedRect(ctx, 18, cy - 13, 24, 26, 5);
    ctx.fillStyle = l === 1 ? '#0ea5e9' : '#334155';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(l + 1), 30, cy);
  }

  // 4. Animated Caustic Light Shimmer
  ctx.save();
  ctx.beginPath();
  ctx.rect(poolX, poolY, poolW, poolH);
  ctx.clip();
  const t = state.elapsedSec;
  for (let i = 0; i < 8; i++) {
    const cx = poolX + ((i * 145 + t * 24) % (poolW + 160)) - 80;
    const cy = poolY + 40 + ((i * 97) % (poolH - 60)) + Math.sin(t * 1.4 + i) * 14;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 78);
    grad.addColorStop(0, 'rgba(224, 247, 255, 0.16)');
    grad.addColorStop(1, 'rgba(224, 247, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 78, 0, Math.PI * 2);
    ctx.fill();
  }
  // Slanted skylight reflections
  for (let i = 0; i < 3; i++) {
    const sx = poolX + 120 + i * 270 + Math.sin(t * 0.4 + i) * 18;
    const beam = ctx.createLinearGradient(sx, poolY, sx + 90, poolY + poolH);
    beam.addColorStop(0, 'rgba(255, 255, 255, 0.13)');
    beam.addColorStop(0.5, 'rgba(255, 255, 255, 0.05)');
    beam.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(sx, poolY);
    ctx.lineTo(sx + 88, poolY);
    ctx.lineTo(sx + 160, poolY + poolH);
    ctx.lineTo(sx + 62, poolY + poolH);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 5. Floating Lane Divider Ropes (between lanes 1-2 and 2-3)
  for (let div = 1; div < laneCount; div++) {
    const ry = poolY + laneHeight * div;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(poolX, ry + 3);
    ctx.lineTo(poolX + poolW, ry + 3);
    ctx.stroke();

    const segW = 14;
    const count = Math.floor(poolW / segW);
    for (let s = 0; s < count; s++) {
      const sx = poolX + s * segW + 2;
      const bob = Math.sin(t * 2.8 + s * 0.35 + div) * 1.1;
      const isEndZone = s < 8 || s >= count - 8;
      ctx.fillStyle = isEndZone
        ? s % 2 === 0
          ? '#ef4444'
          : '#f8fafc'
        : s % 3 === 0
        ? '#2563eb'
        : '#f8fafc';
      drawRoundedRect(ctx, sx, ry - 4.5 + bob, segW - 2, 9, 3);
      ctx.fill();
    }
  }

  // 6. Expanding Water Ripples
  for (const r of state.ripples) {
    const rx = poolX + r.x * poolW;
    const ry = poolY + r.y * poolH;
    ctx.strokeStyle = `rgba(240, 249, 255, ${(r.alpha * 0.65).toFixed(3)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(rx, ry, r.radius, r.radius * 0.56, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 7. Rising Underwater Bubble Trails
  for (const b of state.bubbles) {
    const bx = poolX + b.x * poolW;
    const by = poolY + b.y * poolH;
    const ratio = Math.max(0, b.life / b.maxLife);
    ctx.fillStyle = `rgba(224, 247, 255, ${(ratio * 0.65).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(bx, by, b.radius * (0.65 + (1 - ratio) * 0.45), 0, Math.PI * 2);
    ctx.fill();
  }

  // 8. Ambient Swimmers in Lanes 1 & 3
  for (const os of state.otherSwimmers) {
    const ox = poolX + os.xNorm * poolW;
    const oy = poolY + os.laneY * poolH;
    drawArticulatedSwimmer(
      ctx,
      ox,
      oy,
      os.dir,
      'freestyle',
      os.strokePhase,
      os.strokePhase * 2.4,
      os.skinTone,
      '#1e293b',
      os.capColor,
      os.suitColor,
      0,
      0.92
    );
  }

  // 9. Highlight Player's Center Lane Slightly & Draw Main Swimmer
  const px = poolX + state.xNorm * poolW;
  const py = poolY + state.laneY * poolH;
  const turnProgress = state.turnTimer > 0 ? 1 - state.turnTimer / 0.56 : 0;

  // Player lane soft name badge inside pool deck top-center
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(playerName.toUpperCase(), poolX + 18, py - 50);

  drawArticulatedSwimmer(
    ctx,
    px,
    py,
    state.dir,
    state.strokeStyle,
    state.strokePhase,
    state.kickPhase,
    playerSkinTone || '#e2b48b',
    playerHairColor || '#1c1917',
    '#0ea5e9',
    '#0f172a',
    turnProgress,
    1.16
  );

  // 10. Airborne Splash Droplets
  for (const s of state.splashes) {
    const sx = poolX + s.x * poolW;
    const sy = poolY + s.y * poolH;
    const alpha = Math.max(0, s.life / s.maxLife);
    ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.92).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, s.size, 0, Math.PI * 2);
    ctx.fill();
  }

  // 11. Starting Blocks on Left Wall & Backstroke Pennants (5m markers)
  for (let l = 0; l < laneCount; l++) {
    const cy = poolY + laneHeight * (l + 0.5);
    drawRoundedRect(ctx, 43, cy - 16, 18, 32, 3);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(46, cy - 12, 12, 24);
  }
  for (const flagX of [poolX + poolW * 0.16, poolX + poolW * 0.84]) {
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(flagX, poolY - 6);
    ctx.lineTo(flagX, poolY + poolH + 6);
    ctx.stroke();
    for (let fy = poolY + 14; fy < poolY + poolH - 12; fy += 34) {
      ctx.fillStyle = Math.floor(fy / 34) % 2 === 0 ? '#0ea5e9' : '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(flagX, fy);
      ctx.lineTo(flagX + 10, fy + 8);
      ctx.lineTo(flagX, fy + 16);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 12. Subtle On-Canvas Callout (e.g. SMOOTH GLIDE! / Flip Turn!)
  if (callout && callout.alpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, callout.alpha);
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textW = ctx.measureText(callout.text).width + 28;
    const cy = Math.max(poolY + 34, py - 58);
    drawRoundedRect(ctx, px - textW / 2, cy - 16, textW, 32, 16);
    ctx.fillStyle = 'rgba(8, 47, 73, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#e0f2fe';
    ctx.fillText(callout.text, px, cy);
    ctx.restore();
  }
}

function drawParkScene(
  ctx: CanvasRenderingContext2D,
  state: ParkWalkState,
  timeOfDay: OpenWorldTimeOfDay,
  playerSkinTone: string,
  playerHairColor: string,
  photoFlashAlpha: number,
  callout: { text: string; alpha: number } | null
): void {
  const isNight = timeOfDay === 'night';
  const isEvening = timeOfDay === 'evening';
  const isMorning = timeOfDay === 'morning';

  // 1. Atmospheric Sky Gradient
  const sky = ctx.createLinearGradient(0, 0, 0, 260);
  if (isNight) {
    sky.addColorStop(0, '#070f26');
    sky.addColorStop(0.6, '#13244a');
    sky.addColorStop(1, '#1e3a5f');
  } else if (isEvening) {
    sky.addColorStop(0, '#1e3a5f');
    sky.addColorStop(0.45, '#be5e55');
    sky.addColorStop(0.85, '#f59e0b');
    sky.addColorStop(1, '#fde68a');
  } else if (isMorning) {
    sky.addColorStop(0, '#38bdf8');
    sky.addColorStop(0.6, '#bae6fd');
    sky.addColorStop(1, '#fef3c7');
  } else {
    sky.addColorStop(0, '#0ea5e9');
    sky.addColorStop(0.58, '#7dd3fc');
    sky.addColorStop(1, '#e0f2fe');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, CANVAS_W, 260);

  // Stars at night
  if (isNight) {
    ctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
    for (let i = 0; i < 36; i++) {
      const sx = (i * 97 + 31) % CANVAS_W;
      const sy = 16 + ((i * 53) % 120);
      const twinkle = 0.45 + 0.55 * Math.sin(state.elapsedSec * 2 + i);
      ctx.globalAlpha = twinkle;
      ctx.fillRect(sx, sy, i % 3 === 0 ? 2.4 : 1.5, i % 3 === 0 ? 2.4 : 1.5);
    }
    ctx.globalAlpha = 1;
  }

  // Sun / Moon Disc + Halo
  const sunX = isEvening ? 740 : isMorning ? 260 : 620;
  const sunY = isEvening ? 168 : isNight ? 72 : isMorning ? 92 : 76;
  const halo = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 120);
  halo.addColorStop(0, isNight ? 'rgba(226,232,240,0.45)' : 'rgba(254,243,199,0.75)');
  halo.addColorStop(1, 'rgba(254,243,199,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 120, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isNight ? '#e2e8f0' : isEvening ? '#ffedd5' : '#fef9c3';
  ctx.beginPath();
  ctx.arc(sunX, sunY, isNight ? 24 : 28, 0, Math.PI * 2);
  ctx.fill();

  // Drifting Clouds
  const cloudColor = isNight
    ? 'rgba(148, 163, 184, 0.14)'
    : isEvening
    ? 'rgba(255, 237, 213, 0.48)'
    : 'rgba(255, 255, 255, 0.72)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 250 - state.cameraX * 0.05 + state.elapsedSec * 6) % (CANVAS_W + 240)) - 120;
    const cy = 54 + (i % 3) * 32;
    ctx.fillStyle = cloudColor;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 48, 15, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 24, cy + 5, 28, 11, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 26, cy + 4, 30, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Parallax Distant Hills & City Skyline
  ctx.fillStyle = isNight ? '#162447' : isEvening ? '#6d4c5c' : '#64748b';
  ctx.beginPath();
  ctx.moveTo(0, 238);
  for (let x = 0; x <= CANVAS_W + 40; x += 40) {
    const h =
      202 -
      Math.sin((x + state.cameraX * 0.08) * 0.008) * 26 -
      Math.cos((x + state.cameraX * 0.08) * 0.019) * 12;
    ctx.lineTo(x, h);
  }
  ctx.lineTo(CANVAS_W, 245);
  ctx.lineTo(0, 245);
  ctx.closePath();
  ctx.fill();

  // Far forested shoreline bank
  ctx.fillStyle = isNight ? '#112a2e' : isEvening ? '#3b4a3f' : '#3d7a4f';
  ctx.beginPath();
  ctx.moveTo(0, 246);
  for (let x = 0; x <= CANVAS_W + 32; x += 32) {
    const wx = x + state.cameraX * 0.16;
    const ridge = 228 - Math.abs(Math.sin(wx * 0.021)) * 16 - Math.sin(wx * 0.05) * 5;
    ctx.lineTo(x, ridge);
  }
  ctx.lineTo(CANVAS_W, 250);
  ctx.lineTo(0, 250);
  ctx.closePath();
  ctx.fill();

  // 3. Shimmering Park Lake
  const lakeTop = 242;
  const lakeH = 148;
  const lakeGrad = ctx.createLinearGradient(0, lakeTop, 0, lakeTop + lakeH);
  if (isNight) {
    lakeGrad.addColorStop(0, '#102a43');
    lakeGrad.addColorStop(1, '#082032');
  } else if (isEvening) {
    lakeGrad.addColorStop(0, '#9c6655');
    lakeGrad.addColorStop(0.42, '#2d6a78');
    lakeGrad.addColorStop(1, '#123e4e');
  } else {
    lakeGrad.addColorStop(0, '#38bdf8');
    lakeGrad.addColorStop(0.45, '#0284c7');
    lakeGrad.addColorStop(1, '#0369a1');
  }
  ctx.fillStyle = lakeGrad;
  ctx.fillRect(0, lakeTop, CANVAS_W, lakeH);

  // Horizontal light shimmer column reflecting the sun/moon
  for (let i = 0; i < 18; i++) {
    const ry = lakeTop + 8 + i * 7.6;
    const rw = 24 + (i % 4) * 14 + Math.sin(state.elapsedSec * 2 + i) * 10;
    const rx = sunX - rw / 2 + Math.sin(state.elapsedSec * 1.4 + i * 0.9) * 14;
    ctx.fillStyle = isNight
      ? 'rgba(226, 232, 240, 0.22)'
      : isEvening
      ? 'rgba(254, 215, 170, 0.42)'
      : 'rgba(254, 249, 195, 0.36)';
    ctx.fillRect(rx, ry, rw, 2.6);
  }

  // Soft Ducks with V-Wakes
  for (const duck of state.ducks) {
    const dx = ((duck.x - state.cameraX * 0.28) % 1220 + 1220) % 1220 - 110;
    const dy = lakeTop + 26 + duck.y * (lakeH - 52) + Math.sin(duck.bobPhase) * 1.6;
    ctx.save();
    ctx.translate(dx, dy);
    // V-wake
    ctx.strokeStyle = 'rgba(240, 249, 255, 0.38)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-duck.dir * 8, 2);
    ctx.lineTo(-duck.dir * 28, -5);
    ctx.moveTo(-duck.dir * 8, 2);
    ctx.lineTo(-duck.dir * 28, 9);
    ctx.stroke();
    // Duck silhouette
    ctx.scale(duck.dir, 1);
    ctx.fillStyle = isNight ? '#94a3b8' : '#78350f';
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isNight ? '#64748b' : '#14532d';
    ctx.beginPath();
    ctx.arc(7, -5, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(10.5, -5.5);
    ctx.lineTo(15, -4);
    ctx.lineTo(10.5, -3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 4. Scenic Wooden Lake Pier (aligned with ~45% distance milestone!)
  const pierWorldX = state.targetDistanceM * 0.45 * 12.5 + 480;
  const pierScreenX = pierWorldX - state.cameraX;
  if (pierScreenX > -280 && pierScreenX < CANVAS_W + 240) {
    // Pier pilings & water reflections
    for (let p = 0; p < 5; p++) {
      const px = pierScreenX + p * 42;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.fillRect(px - 2, lakeTop + 124, 12, 34);
      ctx.fillStyle = '#5c3a21';
      ctx.fillRect(px, lakeTop + 88, 9, 58);
    }
    // Pier deck
    ctx.fillStyle = '#925d33';
    ctx.fillRect(pierScreenX - 10, lakeTop + 98, 200, 12);
    // Railing
    ctx.strokeStyle = '#784824';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(pierScreenX - 8, lakeTop + 76);
    ctx.lineTo(pierScreenX + 186, lakeTop + 76);
    ctx.stroke();

    // Small moored rowboat bobbing right beside the pier
    const boatBob = Math.sin(state.elapsedSec * 1.9) * 3;
    ctx.save();
    ctx.translate(pierScreenX + 225, lakeTop + 114 + boatBob);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-24, -6);
    ctx.lineTo(26, -6);
    ctx.quadraticCurveTo(22, 10, 0, 10);
    ctx.quadraticCurveTo(-20, 10, -24, -6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(-20, -4, 42, 4);
    ctx.restore();
  }

  // 5. Foreground Grass Verge & Cobblestone Lakeside Promenade
  const grassGrad = ctx.createLinearGradient(0, 384, 0, 422);
  grassGrad.addColorStop(0, isNight ? '#15302a' : isEvening ? '#3f6212' : '#22c55e');
  grassGrad.addColorStop(1, isNight ? '#0f241f' : isEvening ? '#2e4a14' : '#15803d');
  ctx.fillStyle = grassGrad;
  ctx.fillRect(0, 384, CANVAS_W, 40);

  // Cobblestone promenade path
  const pathGrad = ctx.createLinearGradient(0, 414, 0, CANVAS_H);
  pathGrad.addColorStop(0, isNight ? '#334155' : '#d6d3d1');
  pathGrad.addColorStop(1, isNight ? '#1e293b' : '#a8a29e');
  ctx.fillStyle = pathGrad;
  ctx.fillRect(0, 414, CANVAS_W, CANVAS_H - 414);

  // Repeating cobblestone joints scrolling cleanly
  const stoneScroll = ((state.cameraX % 64) + 64) % 64;
  ctx.strokeStyle = isNight ? 'rgba(15, 23, 42, 0.35)' : 'rgba(87, 83, 78, 0.25)';
  ctx.lineWidth = 1.4;
  for (let x = -stoneScroll; x < CANVAS_W + 64; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 416);
    ctx.lineTo(x - 14, CANVAS_H);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, 446);
  ctx.lineTo(CANVAS_W, 446);
  ctx.moveTo(0, 480);
  ctx.lineTo(CANVAS_W, 480);
  ctx.stroke();

  // 6. Repeating Park Lamp Posts, Benches & Swaying Trees (midground layer behind player)
  const spacing = 310;
  const startTile = Math.floor((state.cameraX - 180) / spacing);
  for (let ti = startTile; ti <= startTile + 5; ti++) {
    const sx = ti * spacing - state.cameraX;
    // Swaying Oak / Willow tree
    const sway = Math.sin(state.elapsedSec * 1.1 + ti) * 4;
    ctx.fillStyle = '#5c4033';
    ctx.fillRect(sx + 28, 290, 16, 108);
    ctx.fillStyle = isNight ? '#134e4a' : isEvening ? '#4d7c0f' : ti % 2 === 0 ? '#15803d' : '#16a34a';
    ctx.beginPath();
    ctx.arc(sx + 36 + sway, 268, 46, 0, Math.PI * 2);
    ctx.arc(sx + 6 + sway, 286, 30, 0, Math.PI * 2);
    ctx.arc(sx + 66 + sway, 288, 32, 0, Math.PI * 2);
    ctx.fill();

    // Wooden Park Bench
    if (ti % 2 === 0) {
      const bx = sx + 148;
      ctx.fillStyle = '#334155';
      ctx.fillRect(bx + 6, 392, 6, 20);
      ctx.fillRect(bx + 54, 392, 6, 20);
      ctx.fillStyle = '#854d0e';
      ctx.fillRect(bx, 384, 66, 7);
      ctx.fillRect(bx, 372, 66, 7);
    }

    // Iron Lamp Post (warm light cone at evening/night!)
    const lx = sx + 245;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(lx, 286, 6, 128);
    ctx.fillRect(lx - 8, 282, 22, 6);
    if (isNight || isEvening) {
      const glow = ctx.createRadialGradient(lx + 3, 282, 4, lx + 3, 282, 95);
      glow.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
      glow.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx + 3, 282, 95, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = isNight || isEvening ? '#fef08a' : '#e2e8f0';
    ctx.beginPath();
    ctx.arc(lx + 3, 279, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // 7. Articulated Side-View Walking Player
  const px = 415;
  const footY = 458;
  const stride = state.isWalking ? Math.sin(state.walkPhase) : 0;
  const oppStride = -stride;
  const bob = state.isWalking ? Math.abs(Math.sin(state.walkPhase)) * 5 : Math.sin(state.elapsedSec * 1.8) * 1.2;
  const facingDir = state.restingAtPier ? 1 : state.walkSpeedMps < -0.2 ? -1 : 1;

  ctx.save();
  ctx.translate(px, footY);
  // Contact shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 26, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.scale(facingDir, 1);

  const drawLeg = (s: number, back: boolean) => {
    const hipY = -48 - bob;
    const kneeX = s * 14;
    const kneeY = -25 - bob * 0.5;
    const ankleX = s * 24;
    const ankleY = -Math.max(0, -s * 4) - 2;
    ctx.strokeStyle = back ? '#1e293b' : '#334155';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(ankleX, ankleY);
    ctx.stroke();

    // Sneaker
    ctx.fillStyle = back ? '#cbd5e1' : '#f8fafc';
    drawRoundedRect(ctx, ankleX - 6, ankleY - 5, 18, 9, 4);
    ctx.fill();
  };

  // Back arm
  ctx.save();
  ctx.translate(0, -82 - bob);
  ctx.strokeStyle = '#065f46';
  ctx.lineWidth = 8.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(oppStride * 18, 28);
  ctx.stroke();
  ctx.fillStyle = playerSkinTone || '#e2b48b';
  ctx.beginPath();
  ctx.arc(oppStride * 18, 30, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Legs
  drawLeg(oppStride, true);
  drawLeg(stride, false);

  // Casual athletic zip hoodie torso
  drawRoundedRect(ctx, -14, -92 - bob, 28, 48, 9);
  ctx.fillStyle = '#047857';
  ctx.fill();
  ctx.fillStyle = '#10b981';
  ctx.fillRect(-1, -88 - bob, 3, 42);

  // Head
  const headY = -108 - bob;
  ctx.fillStyle = playerSkinTone || '#e2b48b';
  ctx.beginPath();
  ctx.arc(2, headY, 13.5, 0, Math.PI * 2);
  ctx.fill();
  // Hair
  ctx.fillStyle = playerHairColor || '#1c1917';
  ctx.beginPath();
  ctx.arc(0, headY - 3, 14, Math.PI * 0.85, Math.PI * 2.08);
  ctx.fill();
  // Eye looking toward lake / path
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(8.5, headY - 1, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Front arm
  ctx.save();
  ctx.translate(0, -82 - bob);
  ctx.strokeStyle = '#059669';
  ctx.lineWidth = 8.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(stride * 19, 28);
  ctx.stroke();
  ctx.fillStyle = playerSkinTone || '#e2b48b';
  ctx.beginPath();
  ctx.arc(stride * 19, 30, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();

  // 8. Drifting Golden Leaves
  for (const leaf of state.leaves) {
    ctx.save();
    ctx.translate(leaf.x, leaf.y);
    ctx.rotate(leaf.rot);
    ctx.fillStyle = leaf.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, leaf.size * 1.35, leaf.size * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 9. On-Canvas Milestone Callout
  if (callout && callout.alpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, callout.alpha);
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(callout.text).width + 32;
    drawRoundedRect(ctx, CANVAS_W / 2 - w / 2, 42, w, 36, 18);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(167, 243, 208, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ecfdf5';
    ctx.fillText(callout.text, CANVAS_W / 2, 60);
    ctx.restore();
  }

  // 10. Camera Shutter Flash Overlay
  if (photoFlashAlpha > 0.01) {
    ctx.fillStyle = `rgba(255, 255, 255, ${photoFlashAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }
}

export const WellnessActivityOverlay: React.FC<WellnessActivityOverlayProps> = ({
  kind,
  playerName,
  playerSkinTone = '#e2b48b',
  playerHairColor = '#1c1917',
  timeOfDay,
  walletBalance,
  canClaimRewardToday,
  onComplete,
  onClose,
}) => {
  const isSwim = kind === 'swim_recovery';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<WellnessAudio | null>(null);
  if (!audioRef.current) audioRef.current = new WellnessAudio();

  const swimRef = useRef<SwimRecoveryState>(createSwimRecoveryState({ targetLaps: 4, autoCruise: true }));
  const walkRef = useRef<ParkWalkState>(createParkWalkState({ targetDistanceM: 180, autoStroll: true }));
  const strokeQueuedRef = useRef<boolean>(false);
  const kickHeldRef = useRef<boolean>(false);
  const walkDirRef = useRef<-1 | 0 | 1>(0);
  const keysHeldRef = useRef<Set<string>>(new Set());
  const photoQueuedRef = useRef<boolean>(false);
  const restToggleRef = useRef<boolean>(false);
  const calloutRef = useRef<{ text: string; alpha: number } | null>(null);
  const photoFlashRef = useRef<number>(0);

  const [muted, setMuted] = useState(false);
  const [strokeStyle, setStrokeStyle] = useState<SwimStrokeStyle>('freestyle');
  const [autoMode, setAutoMode] = useState(true);
  const [resting, setResting] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [photoTaken, setPhotoTaken] = useState(false);
  const [hud, setHud] = useState({
    distanceM: 0,
    targetM: isSwim ? 100 : 180,
    laps: 0,
    targetLaps: 4,
    bpm: 92,
    perfectStrokes: 0,
    rhythm: 0,
    serenity: 28,
    visitedPier: false,
    elapsedSec: 0,
  });

  const canAffordSwim = !isSwim || walletBalance >= 35;
  const rewardEligible = canClaimRewardToday && canAffordSwim;

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (audioRef.current) audioRef.current.muted = next;
      return next;
    });
  }, []);

  const triggerStroke = useCallback(() => {
    strokeQueuedRef.current = true;
  }, []);

  const triggerPhoto = useCallback(() => {
    photoQueuedRef.current = true;
  }, []);

  const triggerRestToggle = useCallback(() => {
    restToggleRef.current = true;
  }, []);

  const handleRestart = useCallback(() => {
    swimRef.current = createSwimRecoveryState({ targetLaps: 4, strokeStyle, autoCruise: autoMode });
    walkRef.current = createParkWalkState({ targetDistanceM: 180, autoStroll: autoMode });
    calloutRef.current = null;
    photoFlashRef.current = 0;
    setCompleted(false);
    setPhotoTaken(false);
    setResting(false);
    setHud((prev) => ({
      ...prev,
      distanceM: 0,
      laps: 0,
      bpm: 92,
      perfectStrokes: 0,
      serenity: 28,
      visitedPier: false,
      elapsedSec: 0,
    }));
  }, [autoMode, strokeStyle]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        onClose();
        return;
      }
      if (isSwim && (k === ' ' || k === 'enter')) {
        e.preventDefault();
        if (!e.repeat) strokeQueuedRef.current = true;
        kickHeldRef.current = true;
      }
      if (!isSwim) {
        if (k === 'arrowright' || k === 'd') keysHeldRef.current.add('right');
        if (k === 'arrowleft' || k === 'a') keysHeldRef.current.add('left');
        if (k === 'p' && !e.repeat) photoQueuedRef.current = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (isSwim && (k === ' ' || k === 'enter')) {
        kickHeldRef.current = false;
      }
      if (!isSwim) {
        if (k === 'arrowright' || k === 'd') keysHeldRef.current.delete('right');
        if (k === 'arrowleft' || k === 'a') keysHeldRef.current.delete('left');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [isSwim, onClose]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = CANVAS_W * dpr;
    canvas.height = CANVAS_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (calloutRef.current) {
        calloutRef.current.alpha = Math.max(0, calloutRef.current.alpha - dt * 0.72);
        if (calloutRef.current.alpha <= 0) calloutRef.current = null;
      }
      if (photoFlashRef.current > 0) {
        photoFlashRef.current = Math.max(0, photoFlashRef.current - dt * 2.4);
      }

      if (isSwim) {
        const s = swimRef.current;
        const pressed = strokeQueuedRef.current;
        strokeQueuedRef.current = false;
        stepSwimRecovery(
          s,
          {
            strokePressed: pressed,
            kickHeld: kickHeldRef.current,
            strokeStyle,
            autoCruise: autoMode,
          },
          dt
        );

        for (const ev of s.events) {
          if (ev.kind === 'perfect_stroke') {
            audioRef.current?.playSplash(0.95);
            calloutRef.current = { text: ev.text ?? 'SMOOTH GLIDE!', alpha: 1.15 };
          } else if (ev.kind === 'stroke') {
            audioRef.current?.playSplash(0.45);
          } else if (ev.kind === 'splash') {
            audioRef.current?.playSplash(0.85);
          } else if (ev.kind === 'turn') {
            audioRef.current?.playSplash(1.0);
            audioRef.current?.playChime([523.25, 659.25]);
            calloutRef.current = { text: ev.text ?? 'Flip Turn!', alpha: 1.35 };
          } else if (ev.kind === 'complete') {
            audioRef.current?.playChime([523.25, 659.25, 783.99, 1046.5]);
            calloutRef.current = { text: '100m Complete!', alpha: 1.6 };
            setCompleted(true);
          }
        }

        drawSwimScene(ctx, s, playerSkinTone, playerHairColor, playerName, calloutRef.current);

        hudTimer += dt;
        if (hudTimer >= 0.08) {
          hudTimer = 0;
          setHud({
            distanceM: Math.round(s.distanceM),
            targetM: s.targetLaps * s.poolLengthM,
            laps: s.lapsCompleted,
            targetLaps: s.targetLaps,
            bpm: Math.round(s.heartRateBpm),
            perfectStrokes: s.perfectStrokes,
            rhythm: s.rhythmWindow,
            serenity: 0,
            visitedPier: false,
            elapsedSec: s.elapsedSec,
          });
        }
      } else {
        const w = walkRef.current;
        const heldRight = keysHeldRef.current.has('right');
        const heldLeft = keysHeldRef.current.has('left');
        const moveDir: -1 | 0 | 1 =
          walkDirRef.current !== 0
            ? walkDirRef.current
            : heldRight && !heldLeft
            ? 1
            : heldLeft && !heldRight
            ? -1
            : 0;
        const takePhoto = photoQueuedRef.current;
        photoQueuedRef.current = false;
        const restToggle = restToggleRef.current;
        restToggleRef.current = false;

        stepParkWalk(
          w,
          {
            moveDir,
            autoStroll: autoMode,
            takePhotoPressed: takePhoto,
            restAtPierToggle: restToggle,
          },
          dt
        );
        if (restToggle) setResting(w.restingAtPier);

        for (const ev of w.events) {
          if (ev.kind === 'step') {
            audioRef.current?.playStep();
          } else if (ev.kind === 'milestone') {
            audioRef.current?.playChime([392.0, 523.25]);
            calloutRef.current = { text: ev.text ?? 'Wooden Lake Pier', alpha: 1.5 };
          } else if (ev.kind === 'photo') {
            audioRef.current?.playShutter();
            photoFlashRef.current = 0.85;
            setPhotoTaken(true);
            calloutRef.current = { text: 'Photo Saved to Gallery!', alpha: 1.5 };
          } else if (ev.kind === 'complete') {
            audioRef.current?.playChime([392.0, 493.88, 587.33, 783.99]);
            calloutRef.current = { text: 'Walk Complete!', alpha: 1.6 };
            setCompleted(true);
          }
        }

        drawParkScene(
          ctx,
          w,
          timeOfDay,
          playerSkinTone,
          playerHairColor,
          photoFlashRef.current,
          calloutRef.current
        );

        hudTimer += dt;
        if (hudTimer >= 0.08) {
          hudTimer = 0;
          setHud({
            distanceM: Math.round(w.distanceM),
            targetM: w.targetDistanceM,
            laps: 0,
            targetLaps: 0,
            bpm: 0,
            perfectStrokes: 0,
            rhythm: 0,
            serenity: Math.round(w.serenity),
            visitedPier: w.visitedPier,
            elapsedSec: w.elapsedSec,
          });
        }
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [autoMode, isSwim, playerHairColor, playerName, playerSkinTone, strokeStyle, timeOfDay]);

  const progressPct = Math.min(100, (hud.distanceM / Math.max(1, hud.targetM)) * 100);
  const inSweetSpot = hud.rhythm >= 0.36 && hud.rhythm <= 0.72;

  return (
    <div
      data-testid={isSwim ? 'ow-swim-overlay' : 'ow-park-walk-overlay'}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#090f14]/92 backdrop-blur-sm p-2 sm:p-4 overflow-hidden"
    >
      {isSwim && (
        <img
          src={aquaticPoolBackdrop}
          alt=""
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 blur-[2px]"
        />
      )}
      <div className="relative z-10 w-full max-w-5xl rounded-lg border border-white/15 bg-[#0c131a]/95 shadow-2xl overflow-hidden flex flex-col max-h-[96vh]">
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-white/10 bg-[#08101e]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                isSwim ? 'bg-sky-500/20 text-sky-300' : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {isSwim ? <Waves className="h-5 w-5" /> : <Trees className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-extrabold text-white truncate">
                {isSwim ? 'Aquatic Centre Recovery Swim' : 'Relaxed Park & Lake Walk'}
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                {isSwim
                  ? rewardEligible
                    ? '€35 session · Fatigue -5%, Fitness +3%, Morale +2 on finish'
                    : !canAffordSwim
                    ? 'Practice swim (€35 needed for full recovery bonus)'
                    : 'Practice swim (daily recovery already claimed today)'
                  : canClaimRewardToday
                  ? 'Zero physical drain · Recovery +2%, Morale +3 on finish'
                  : 'Scenic lakeside stroll (daily walk bonus already claimed)'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="h-9 w-9 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-200 cursor-pointer"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              data-testid="ow-wellness-close"
              onClick={onClose}
              aria-label="Close activity"
              className="h-9 w-9 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Live Metrics Strip */}
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 px-4 py-2 bg-[#0d1a2e] border-b border-white/10 text-xs">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Distance</div>
            <div className="font-clock text-sm font-extrabold text-white tabular-nums">
              {hud.distanceM}m / {hud.targetM}m
            </div>
          </div>
          {isSwim ? (
            <>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Laps</div>
                <div className="font-clock text-sm font-extrabold text-sky-300 tabular-nums">
                  {hud.laps} / {hud.targetLaps}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Heart Rate</div>
                <div className="font-clock text-sm font-extrabold text-rose-300 tabular-nums inline-flex items-center gap-1">
                  <HeartPulse className="h-3.5 w-3.5" />
                  {hud.bpm} BPM
                </div>
              </div>
              <div className="hidden sm:block">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Smooth Glides</div>
                <div className="font-clock text-sm font-extrabold text-emerald-300 tabular-nums inline-flex items-center gap-1">
                  <Droplets className="h-3.5 w-3.5" />
                  {hud.perfectStrokes}
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Serenity</div>
                <div className="font-clock text-sm font-extrabold text-emerald-300 tabular-nums">
                  {hud.serenity}%
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Time</div>
                <div className="text-sm font-extrabold text-amber-200 capitalize">{timeOfDay}</div>
              </div>
              <div className="hidden sm:block">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Lake Pier</div>
                <div className="text-sm font-extrabold text-white">
                  {hud.visitedPier ? 'Visited' : 'Ahead'}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Interactive Canvas */}
        <div className="relative bg-slate-950 flex-1 min-h-0 flex items-center justify-center">
          <canvas
            ref={canvasRef}
            className="w-full h-auto max-h-[58vh] object-contain block"
          />

          {/* Completion Summary Overlay */}
          {completed && (
            <div
              data-testid="ow-wellness-complete"
              className="absolute inset-0 bg-slate-950/68 backdrop-blur-[2px] flex items-center justify-center p-4"
            >
              <div className="w-full max-w-md rounded-2xl border border-emerald-400/40 bg-[#0b1b2b]/95 p-5 text-center shadow-2xl">
                <CheckCircle2 className="h-10 w-10 text-emerald-400 mx-auto mb-2" />
                <div className="text-lg font-extrabold text-white">
                  {isSwim ? 'Recovery Swim Complete' : 'Park & Lake Walk Complete'}
                </div>
                <div className="mt-1 text-xs text-slate-300">
                  {isSwim
                    ? `${hud.targetM}m (${hud.targetLaps} laps) in ${hud.elapsedSec.toFixed(1)}s · ${hud.perfectStrokes} smooth glides`
                    : `${hud.targetM}m strolling · 100% Serenity${photoTaken ? ' · Scenic photo ready' : ''}`}
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    data-testid="ow-wellness-apply"
                    onClick={() => onComplete({ kind, photoTaken })}
                    className="min-h-[42px] px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Check className="h-4 w-4" />
                    <span>{isSwim ? 'Finish & Apply Recovery' : 'Finish Walk'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="min-h-[42px] px-4 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-white font-bold text-xs cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{isSwim ? 'Swim Again' : 'Walk Again'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Thin Progress Bar */}
        <div className="h-1.5 bg-slate-800 w-full">
          <div
            className={`h-full transition-all duration-150 ${isSwim ? 'bg-sky-400' : 'bg-emerald-400'}`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Controls Footer */}
        <div className="px-4 py-3 bg-[#08101e] border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5">
          {isSwim ? (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                {STROKE_STYLES.map((st) => {
                  const active = strokeStyle === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      data-testid={`ow-swim-style-${st}`}
                      onClick={() => setStrokeStyle(st)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border ${
                        active
                          ? 'border-sky-300 bg-sky-500/25 text-sky-200'
                          : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {getStrokeStyleMeta(st).label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setAutoMode((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border inline-flex items-center gap-1 ${
                    autoMode
                      ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/15 bg-white/5 text-slate-300'
                  }`}
                >
                  {autoMode ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>Auto-Swim</span>
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  data-testid="ow-swim-stroke-btn"
                  disabled={completed}
                  onPointerDown={() => {
                    kickHeldRef.current = true;
                    triggerStroke();
                  }}
                  onPointerUp={() => {
                    kickHeldRef.current = false;
                  }}
                  onPointerLeave={() => {
                    kickHeldRef.current = false;
                  }}
                  className={`min-h-[44px] px-5 rounded-xl font-extrabold text-sm cursor-pointer flex flex-col items-center justify-center min-w-[148px] transition-colors ${
                    completed
                      ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                      : inSweetSpot
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                      : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                  }`}
                >
                  <span>STROKE [SPACE]</span>
                  <span className="mt-1 h-1.5 w-28 rounded-full bg-slate-950/35 relative overflow-hidden">
                    <span
                      className="absolute inset-y-0 bg-white/45"
                      style={{ left: '36%', width: '36%' }}
                    />
                    <span
                      className="absolute inset-y-0 w-1.5 bg-white rounded-full"
                      style={{ left: `calc(${Math.round(hud.rhythm * 100)}% - 3px)` }}
                    />
                  </span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onPointerDown={() => {
                    walkDirRef.current = -1;
                  }}
                  onPointerUp={() => {
                    walkDirRef.current = 0;
                  }}
                  onPointerLeave={() => {
                    walkDirRef.current = 0;
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold border border-white/15 bg-white/5 hover:bg-white/10 text-white cursor-pointer"
                >
                  ← Walk Back
                </button>
                <button
                  type="button"
                  onPointerDown={() => {
                    walkDirRef.current = 1;
                  }}
                  onPointerUp={() => {
                    walkDirRef.current = 0;
                  }}
                  onPointerLeave={() => {
                    walkDirRef.current = 0;
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold border border-white/15 bg-white/5 hover:bg-white/10 text-white cursor-pointer"
                >
                  Walk Forward →
                </button>
                <button
                  type="button"
                  onClick={() => setAutoMode((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border inline-flex items-center gap-1 ${
                    autoMode
                      ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/15 bg-white/5 text-slate-300'
                  }`}
                >
                  {autoMode ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>Auto-Stroll</span>
                </button>
                <button
                  type="button"
                  onClick={triggerRestToggle}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border ${
                    resting
                      ? 'border-amber-300/60 bg-amber-500/20 text-amber-200'
                      : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {resting ? 'Resume Walking' : 'Rest & Look Out'}
                </button>
              </div>

              <button
                type="button"
                data-testid="ow-park-photo-btn"
                disabled={photoTaken}
                onClick={triggerPhoto}
                className={`min-h-[40px] px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                  photoTaken
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 cursor-default'
                    : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                }`}
              >
                <Camera className="h-4 w-4" />
                <span>{photoTaken ? 'Photo Captured' : 'Take Lakeside Photo'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
