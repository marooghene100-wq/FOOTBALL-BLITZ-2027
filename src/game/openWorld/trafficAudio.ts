/**
 * FOOTBALL BLITZ 2027 — Subtle Offline Procedural Traffic & Crossing Audio
 *
 * Synthesizes gentle, distance-attenuated urban traffic hum, rare polite horn pips,
 * and UK Pelican crossing green-phase beeps using native Web Audio API.
 * Zero external audio assets required; 100% offline-safe & gracefully degrades when unavailable.
 */

import type { TrafficAudioTelemetry } from './trafficSimulation';

export class OpenWorldTrafficAudioController {
  private ctx: AudioContext | null = null;
  private humGain: GainNode | null = null;
  private humOsc: OscillatorNode | null = null;
  private muted: boolean = false;
  private lastBeepAt: number = 0;
  private lastHornAt: number = 0;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.humGain && this.ctx) {
      this.humGain.gain.setTargetAtTime(muted ? 0 : 0.015, this.ctx.currentTime, 0.12);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Soft low-pass filtered urban engine & tire hum
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 62;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 140;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();

      this.humOsc = osc;
      this.humGain = gain;
    } catch {
      // Gracefully disable audio if browser restricts Web Audio
      this.ctx = null;
    }
  }

  update(telemetry: TrafficAudioTelemetry, simTimeSec: number, isUkCrossing: boolean): void {
    if (!this.ctx || !this.humGain || !this.humOsc || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const targetHum = this.muted ? 0 : Math.min(0.032, telemetry.nearbyFlowIntensity * 0.03);
    this.humGain.gain.setTargetAtTime(targetHum, now, 0.18);
    this.humOsc.frequency.setTargetAtTime(56 + telemetry.nearbyFlowIntensity * 26, now, 0.2);

    if (this.muted) return;

    // Rare subtle double-pip urban horn (strict >= 8s cooldown)
    if (telemetry.hornTriggered && simTimeSec - this.lastHornAt >= 8.0) {
      this.lastHornAt = simTimeSec;
      this.playSubtleHorn(now);
    }

    // Authentic UK Pelican crossing beep (or subtle continental click) when standing by active green crossing
    if (telemetry.pelicanBeepActive && simTimeSec - this.lastBeepAt >= 0.42) {
      this.lastBeepAt = simTimeSec;
      this.playCrossingBeep(now, isUkCrossing);
    }
  }

  private playSubtleHorn(startTime: number): void {
    if (!this.ctx) return;
    try {
      for (const offset of [0, 0.14]) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 415;
        gain.gain.setValueAtTime(0.0001, startTime + offset);
        gain.gain.exponentialRampToValueAtTime(0.018, startTime + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + offset + 0.1);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(startTime + offset);
        osc.stop(startTime + offset + 0.11);
      }
    } catch {
      // ignore transient audio error
    }
  }

  private playCrossingBeep(startTime: number, isUk: boolean): void {
    if (!this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = isUk ? 2500 : 1280;
      const dur = isUk ? 0.075 : 0.04;
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(0.012, startTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + dur + 0.01);
    } catch {
      // ignore transient audio error
    }
  }

  dispose(): void {
    try {
      this.humOsc?.stop();
      if (this.ctx && this.ctx.state !== 'closed') {
        void this.ctx.close();
      }
    } catch {
      // ignore dispose errors
    }
    this.ctx = null;
    this.humGain = null;
    this.humOsc = null;
  }
}
