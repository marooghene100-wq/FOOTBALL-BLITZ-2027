import { useSyncExternalStore } from 'react';
import { PITCH_W, PENALTY_BOX_W } from './constants';
import type { MatchState, SoundEvent, SoundEventType } from './types';

export const STADIUM_AUDIO_STORAGE_KEY = 'fb2027_stadium_audio_mix_v1';

export interface StadiumAudioMixSettings {
  masterVolume: number;
  crowdVolume: number;
  sfxVolume: number;
  commentaryEnabled: boolean;
  commentaryVolume: number;
}

export const DEFAULT_STADIUM_AUDIO_MIX: StadiumAudioMixSettings = {
  masterVolume: 1.0,
  crowdVolume: 0.85,
  sfxVolume: 0.88,
  commentaryEnabled: true,
  commentaryVolume: 0.72,
};

function clamp01(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

function loadMixSettings(): StadiumAudioMixSettings {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_STADIUM_AUDIO_MIX };
    }
    const raw = window.localStorage.getItem(STADIUM_AUDIO_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STADIUM_AUDIO_MIX };
    const parsed = JSON.parse(raw) as Partial<StadiumAudioMixSettings>;
    return {
      masterVolume: clamp01(parsed.masterVolume, DEFAULT_STADIUM_AUDIO_MIX.masterVolume),
      crowdVolume: clamp01(parsed.crowdVolume, DEFAULT_STADIUM_AUDIO_MIX.crowdVolume),
      sfxVolume: clamp01(parsed.sfxVolume, DEFAULT_STADIUM_AUDIO_MIX.sfxVolume),
      commentaryEnabled:
        typeof parsed.commentaryEnabled === 'boolean'
          ? parsed.commentaryEnabled
          : DEFAULT_STADIUM_AUDIO_MIX.commentaryEnabled,
      commentaryVolume: clamp01(parsed.commentaryVolume, DEFAULT_STADIUM_AUDIO_MIX.commentaryVolume),
    };
  } catch {
    return { ...DEFAULT_STADIUM_AUDIO_MIX };
  }
}

function saveMixSettings(settings: StadiumAudioMixSettings): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STADIUM_AUDIO_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Non-fatal in private browsing / quota constrained environments
  }
}

/** Per-event minimum spacing in seconds so rapid collisions/touches never stack or clip */
const EVENT_COOLDOWN_SEC: Partial<Record<SoundEventType, number>> = {
  dribble: 0.16,
  footstep: 0.22,
  kick: 0.055,
  shoot: 0.08,
  header: 0.09,
  tackle: 0.12,
  net: 0.25,
  post: 0.18,
  save: 0.16,
  miss: 0.9,
  chant: 5.0,
  shout: 1.4,
  crowd_swell: 1.2,
  crowd_ooh: 1.1,
  crowd_gasp: 1.0,
  crowd_applause: 1.5,
  crowd_jeer: 2.2,
  crowd_whistle: 2.4,
  penalty_tension: 2.0,
  late_drama: 2.5,
  fulltime_ovation: 3.0,
  goal: 1.0,
  whistle: 0.18,
  whistle_long: 0.6,
  commentary: 2.2,
};

export const STADIUM_CHANT_IDS = [
  'terrace_clap_roar',
  'ultras_drum_cadence',
  'stadium_anthem_wave',
  'rising_clap_surge',
  'away_end_chorus',
] as const;
export type StadiumChantId = (typeof STADIUM_CHANT_IDS)[number];

class FootballAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private commentaryGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  // Reusable noise buffers (zero per-frame allocations)
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private brownNoiseBuffer: AudioBuffer | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;

  // Continuous stadium ambience bed nodes
  private ambienceStarted = false;
  private rumbleGain: GainNode | null = null;
  private crowdMidGain: GainNode | null = null;
  private crowdMidFilter: BiquadFilterNode | null = null;
  private crowdHighGain: GainNode | null = null;

  private muted = false;
  private mix: StadiumAudioMixSettings = loadMixSettings();
  private listeners = new Set<() => void>();

  // Dynamic stadium state
  private goalRoarEnergy = 0;
  private goalRoarIsHome = true;
  private anticipationEnergy = 0;
  private tensionDuckEnergy = 0;
  private chantCooldown = 4.2;
  private lastChantIndex = -1;
  private lastChantId: StadiumChantId | null = null;
  private ambienceTargetActive = false;
  private lastPlayedAt = new Map<SoundEventType, number>();
  private activeVoices = 0;
  private readonly maxVoices = 22;

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitChange(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  public getMixSettings(): StadiumAudioMixSettings {
    return this.mix;
  }

  public updateMixSettings(patch: Partial<StadiumAudioMixSettings>): void {
    this.mix = {
      masterVolume: clamp01(patch.masterVolume ?? this.mix.masterVolume, this.mix.masterVolume),
      crowdVolume: clamp01(patch.crowdVolume ?? this.mix.crowdVolume, this.mix.crowdVolume),
      sfxVolume: clamp01(patch.sfxVolume ?? this.mix.sfxVolume, this.mix.sfxVolume),
      commentaryEnabled:
        typeof patch.commentaryEnabled === 'boolean'
          ? patch.commentaryEnabled
          : this.mix.commentaryEnabled,
      commentaryVolume: clamp01(
        patch.commentaryVolume ?? this.mix.commentaryVolume,
        this.mix.commentaryVolume
      ),
    };
    saveMixSettings(this.mix);
    this.syncBusGains();
    this.emitChange();
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.initGraph();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private initGraph(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.setValueAtTime(-12, now);
    this.compressor.knee.setValueAtTime(16, now);
    this.compressor.ratio.setValueAtTime(4, now);
    this.compressor.attack.setValueAtTime(0.008, now);
    this.compressor.release.setValueAtTime(0.18, now);

    this.masterGain = this.ctx.createGain();
    this.crowdGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.commentaryGain = this.ctx.createGain();

    this.crowdGain.connect(this.compressor);
    this.sfxGain.connect(this.compressor);
    this.commentaryGain.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.buildNoiseBuffers();
    this.syncBusGains();
  }

  private buildNoiseBuffers(): void {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;

    // 1. Pink noise (4s seamless loop) — warm organic stadium crowd murmur
    const pinkLen = Math.floor(sr * 4);
    const pinkBuf = this.ctx.createBuffer(1, pinkLen, sr);
    const pink = pinkBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < pinkLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      pink[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.095;
      b6 = white * 0.115926;
    }
    // Crossfade last 1024 samples into start for seamless looping
    const fadeSamples = Math.min(1024, Math.floor(pinkLen * 0.05));
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      pink[pinkLen - fadeSamples + i] =
        pink[pinkLen - fadeSamples + i] * (1 - t) + pink[i] * t;
    }
    this.pinkNoiseBuffer = pinkBuf;

    // 2. Brown noise (3s seamless loop) — deep stadium bowl rumble
    const brownLen = Math.floor(sr * 3);
    const brownBuf = this.ctx.createBuffer(1, brownLen, sr);
    const brown = brownBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < brownLen; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      brown[i] = lastOut * 2.6;
    }
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      brown[brownLen - fadeSamples + i] =
        brown[brownLen - fadeSamples + i] * (1 - t) + brown[i] * t;
    }
    this.brownNoiseBuffer = brownBuf;

    // 3. Crisp white noise (1.2s) — SFX transients, net swish, turf slide, applause
    const whiteLen = Math.floor(sr * 1.2);
    const whiteBuf = this.ctx.createBuffer(1, whiteLen, sr);
    const whiteData = whiteBuf.getChannelData(0);
    for (let i = 0; i < whiteLen; i++) {
      whiteData[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuffer = whiteBuf;
  }

  private ensureAmbienceBed(): void {
    if (!this.ctx || !this.crowdGain || this.ambienceStarted) return;
    if (!this.pinkNoiseBuffer || !this.brownNoiseBuffer) return;

    const now = this.ctx.currentTime;

    // Layer 1: Low stadium bowl rumble
    const rumbleSrc = this.ctx.createBufferSource();
    rumbleSrc.buffer = this.brownNoiseBuffer;
    rumbleSrc.loop = true;
    const rumbleFilter = this.ctx.createBiquadFilter();
    rumbleFilter.type = 'bandpass';
    rumbleFilter.frequency.setValueAtTime(195, now);
    rumbleFilter.Q.setValueAtTime(0.85, now);
    this.rumbleGain = this.ctx.createGain();
    this.rumbleGain.gain.setValueAtTime(0.0001, now);
    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(this.rumbleGain);
    this.rumbleGain.connect(this.crowdGain);
    rumbleSrc.start(now);

    // Layer 2: Mid-band crowd murmur & dynamic excitement swell
    const midSrc = this.ctx.createBufferSource();
    midSrc.buffer = this.pinkNoiseBuffer;
    midSrc.loop = true;
    this.crowdMidFilter = this.ctx.createBiquadFilter();
    this.crowdMidFilter.type = 'bandpass';
    this.crowdMidFilter.frequency.setValueAtTime(760, now);
    this.crowdMidFilter.Q.setValueAtTime(0.95, now);
    this.crowdMidGain = this.ctx.createGain();
    this.crowdMidGain.gain.setValueAtTime(0.0001, now);
    midSrc.connect(this.crowdMidFilter);
    this.crowdMidFilter.connect(this.crowdMidGain);
    this.crowdMidGain.connect(this.crowdGain);
    midSrc.start(now);

    // Layer 3: High crowd roar & cheering shimmer (opens during goals & big chances)
    const highSrc = this.ctx.createBufferSource();
    highSrc.buffer = this.pinkNoiseBuffer;
    highSrc.loop = true;
    const highFilter = this.ctx.createBiquadFilter();
    highFilter.type = 'bandpass';
    highFilter.frequency.setValueAtTime(1650, now);
    highFilter.Q.setValueAtTime(1.1, now);
    this.crowdHighGain = this.ctx.createGain();
    this.crowdHighGain.gain.setValueAtTime(0.0001, now);
    highSrc.connect(highFilter);
    highFilter.connect(this.crowdHighGain);
    this.crowdHighGain.connect(this.crowdGain);
    highSrc.start(now, 1.35);

    this.ambienceStarted = true;
  }

  private syncBusGains(): void {
    if (!this.ctx || !this.masterGain || !this.crowdGain || !this.sfxGain || !this.commentaryGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const masterTarget = this.muted ? 0 : this.mix.masterVolume;
    this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.025);
    this.crowdGain.gain.setTargetAtTime(this.mix.crowdVolume, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.mix.sfxVolume, now, 0.02);
    this.commentaryGain.gain.setTargetAtTime(
      this.mix.commentaryEnabled ? this.mix.commentaryVolume : 0,
      now,
      0.03
    );
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncBusGains();
    this.emitChange();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setSfxVolume(volume: number): void {
    const clamped = clamp01(volume, DEFAULT_STADIUM_AUDIO_MIX.sfxVolume);
    this.updateMixSettings({ sfxVolume: clamped });
  }

  public getSfxVolume(): number {
    return this.mix.sfxVolume;
  }

  public setCrowdVolume(volume: number): void {
    const clamped = clamp01(volume, DEFAULT_STADIUM_AUDIO_MIX.crowdVolume);
    this.updateMixSettings({ crowdVolume: clamped });
  }

  public getCrowdVolume(): number {
    return this.mix.crowdVolume;
  }

  public setMasterVolume(volume: number): void {
    const clamped = clamp01(volume, DEFAULT_STADIUM_AUDIO_MIX.masterVolume);
    this.updateMixSettings({ masterVolume: clamped });
  }

  public getMasterVolume(): number {
    return this.mix.masterVolume;
  }

  /**
   * Drives the continuous living stadium atmosphere directly from real match state.
   * Safe to call every frame; uses zero per-frame allocations.
   */
  public updateStadiumAmbience(
    state: MatchState | null,
    dt: number,
    isActiveMatchScreen: boolean
  ): void {
    const shouldRun =
      isActiveMatchScreen &&
      Boolean(state) &&
      state?.phase !== 'TITLE_DEMO' &&
      !this.muted &&
      this.mix.crowdVolume > 0.005 &&
      this.mix.masterVolume > 0.005;

    this.ambienceTargetActive = shouldRun;

    if (!this.ctx || this.ctx.state !== 'running') return;
    if (shouldRun) {
      this.ensureAmbienceBed();
    }
    if (!this.ambienceStarted || !this.rumbleGain || !this.crowdMidGain || !this.crowdHighGain || !this.crowdMidFilter) {
      return;
    }

    const now = this.ctx.currentTime;
    if (!shouldRun || !state) {
      this.rumbleGain.gain.setTargetAtTime(0.0001, now, 0.14);
      this.crowdMidGain.gain.setTargetAtTime(0.0001, now, 0.14);
      this.crowdHighGain.gain.setTargetAtTime(0.0001, now, 0.14);
      return;
    }

    // Decay goal roar and tension duck smoothly
    if (this.goalRoarEnergy > 0) {
      const decayRate = state.phase === 'GOAL_CELEBRATION' ? 0.14 : 0.32;
      this.goalRoarEnergy = Math.max(0, this.goalRoarEnergy - dt * decayRate);
    }
    if (this.tensionDuckEnergy > 0) {
      this.tensionDuckEnergy = Math.max(0, this.tensionDuckEnergy - dt * 0.45);
    }

    // Compute live attacking danger / anticipation swell & late-match drama from real match state
    const distLeft = state.ball.x;
    const distRight = PITCH_W - state.ball.x;
    const minGoalDist = Math.min(distLeft, distRight);
    const scoreDiff = Math.abs(state.score.blue - state.score.red);
    const inExtraTime = (state.extraTimePeriod ?? 0) > 0;
    const halfProgress = state.elapsedHalfSec / Math.max(1, state.halfDurationSec);
    const isLateMinutes = (state.half === 2 && halfProgress > 0.78) || inExtraTime;
    const lateDramaBoost = isLateMinutes && scoreDiff <= 1 ? 0.24 : inExtraTime ? 0.16 : 0;

    let targetAnticipation = lateDramaBoost * 0.6;
    let isPenaltyHush = false;
    if (state.phase === 'LIVE') {
      if (minGoalDist < PENALTY_BOX_W * 1.18) {
        targetAnticipation = Math.max(targetAnticipation, Math.max(0.32, 1 - minGoalDist / (PENALTY_BOX_W * 1.18)));
      } else if (minGoalDist < PITCH_W * 0.34) {
        targetAnticipation = Math.max(targetAnticipation, 0.18 + lateDramaBoost * 0.5);
      }
      if (state.ball.isShot) {
        targetAnticipation = Math.min(1, targetAnticipation + 0.48);
      }
    } else if (state.phase === 'PENALTY_KICK') {
      isPenaltyHush = true;
      targetAnticipation = 0.55;
    } else if (state.phase === 'PENALTY_SHOOTOUT') {
      const soStage = state.penaltyShootout?.stage;
      isPenaltyHush = soStage === 'aiming' || soStage === 'runup';
      targetAnticipation = soStage === 'result' ? 0.75 : 0.48;
    } else if (state.phase === 'FREE_KICK' || state.phase === 'CORNER_KICK') {
      targetAnticipation = 0.44 + lateDramaBoost * 0.4;
    } else if (state.phase === 'GOAL_REPLAY') {
      targetAnticipation = 0.26;
    } else if (state.phase === 'FULLTIME') {
      targetAnticipation = 0.35;
    }

    this.anticipationEnergy +=
      (targetAnticipation - this.anticipationEnergy) *
      Math.min(1, dt * (targetAnticipation > this.anticipationEnergy ? 3.8 : 1.5));

    const excitement = Math.max(0, Math.min(1, state.crowdExcitement));
    const roarBoost = this.goalRoarEnergy * (this.goalRoarIsHome ? 1.05 : 0.55);
    const replayDuck = state.phase === 'GOAL_REPLAY' ? 0.64 : 1.0;
    const penaltyHushScale = isPenaltyHush ? 0.58 : 1.0;
    const duckFactor = replayDuck * penaltyHushScale * (1 - this.tensionDuckEnergy * 0.28);

    // Organic stadium breathing modulation so crowd always sounds alive and never static
    const organicWave =
      0.91 + 0.09 * Math.sin(state.time * 0.52) + 0.055 * Math.sin(state.time * 1.19);

    const rumbleLevel =
      (0.13 + excitement * 0.09 + this.anticipationEnergy * 0.11 + roarBoost * 0.24 + lateDramaBoost * 0.08) *
      organicWave *
      (isPenaltyHush ? 0.92 : replayDuck);
    const midLevel =
      (0.082 + excitement * 0.085 + this.anticipationEnergy * 0.13 + roarBoost * 0.29 + lateDramaBoost * 0.07) *
      organicWave *
      duckFactor;
    const highLevel =
      (0.018 + excitement * 0.025 + this.anticipationEnergy * 0.052 + roarBoost * 0.24) * duckFactor;
    const midFreq = 690 + this.anticipationEnergy * 360 + roarBoost * 560 - (isPenaltyHush ? 140 : 0);

    this.rumbleGain.gain.setTargetAtTime(Math.min(0.48, rumbleLevel), now, 0.12);
    this.crowdMidGain.gain.setTargetAtTime(Math.min(0.48, midLevel), now, 0.1);
    this.crowdHighGain.gain.setTargetAtTime(Math.min(0.35, highLevel), now, 0.1);
    this.crowdMidFilter.frequency.setTargetAtTime(Math.max(380, midFreq), now, 0.14);

    // Varied original stadium chants & supporter clapping during live play & celebrations (never repeats same chant twice)
    if (
      state.phase === 'LIVE' ||
      state.phase === 'GOAL_CELEBRATION' ||
      state.phase === 'CORNER_KICK' ||
      state.phase === 'FREE_KICK'
    ) {
      this.chantCooldown -= dt;
      if (this.chantCooldown <= 0) {
        const homeLeadingOrLevel = state.score.blue >= state.score.red;
        const preferAway = !homeLeadingOrLevel && state.ball.x < PITCH_W * 0.46;
        const nextChant = this.pickNextChant(preferAway);
        const chantStrength =
          state.phase === 'GOAL_CELEBRATION'
            ? 0.96
            : isLateMinutes
              ? 0.88
              : homeLeadingOrLevel
                ? 0.78
                : 0.62;
        this.playStadiumChant(nextChant, chantStrength);
        this.chantCooldown =
          state.phase === 'GOAL_CELEBRATION'
            ? 4.4
            : isLateMinutes
              ? 7.2 + Math.random() * 4.5
              : 8.8 + Math.random() * 6.5;
      }
    }
  }

  public stopStadiumAmbience(): void {
    this.ambienceTargetActive = false;
    this.goalRoarEnergy = 0;
    this.anticipationEnergy = 0;
    this.tensionDuckEnergy = 0;
    if (!this.ctx || !this.ambienceStarted || !this.rumbleGain || !this.crowdMidGain || !this.crowdHighGain) {
      return;
    }
    const now = this.ctx.currentTime;
    this.rumbleGain.gain.setTargetAtTime(0.0001, now, 0.08);
    this.crowdMidGain.gain.setTargetAtTime(0.0001, now, 0.08);
    this.crowdHighGain.gain.setTargetAtTime(0.0001, now, 0.08);
  }

  public isAmbienceActive(): boolean {
    return this.ambienceTargetActive;
  }

  public getLastChantId(): StadiumChantId | null {
    return this.lastChantId;
  }

  public pickNextChant(preferAway = false): StadiumChantId {
    if (preferAway && this.lastChantIndex !== 4) {
      this.lastChantIndex = 4;
      this.lastChantId = STADIUM_CHANT_IDS[4];
      return this.lastChantId;
    }
    const poolLen = preferAway ? STADIUM_CHANT_IDS.length : STADIUM_CHANT_IDS.length - 1;
    let nextIdx = Math.floor(Math.random() * poolLen);
    if (nextIdx === this.lastChantIndex) {
      nextIdx = (nextIdx + 1) % poolLen;
    }
    this.lastChantIndex = nextIdx;
    this.lastChantId = STADIUM_CHANT_IDS[nextIdx];
    return this.lastChantId;
  }

  public playEvents(events: SoundEvent[]): void {
    if (this.muted || this.mix.masterVolume <= 0.001 || events.length === 0) return;
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      const cooldown = EVENT_COOLDOWN_SEC[ev.type] ?? 0.05;
      const last = this.lastPlayedAt.get(ev.type) ?? -999;
      if (now - last < cooldown) continue;
      if (this.activeVoices >= this.maxVoices && ev.type !== 'goal' && ev.type !== 'whistle' && ev.type !== 'whistle_long') {
        continue;
      }
      this.lastPlayedAt.set(ev.type, now);
      this.playOne(ev);
    }
  }

  private trackVoice(durationSec: number): void {
    this.activeVoices += 1;
    setTimeout(() => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }, Math.ceil((durationSec + 0.05) * 1000));
  }

  private playOne(ev: SoundEvent): void {
    if (!this.ctx || !this.sfxGain || !this.crowdGain || !this.commentaryGain) return;
    const now = this.ctx.currentTime;
    const pitchJitter = 0.93 + Math.random() * 0.14;
    const intensity = Math.max(0.15, Math.min(1.25, ev.intensity ?? 0.85));

    switch (ev.type) {
      case 'kick': {
        this.trackVoice(0.11);
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(160 * pitchJitter, now);
        osc.frequency.exponentialRampToValueAtTime(48, now + 0.085);
        gain.gain.setValueAtTime(0.24 * intensity, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.1);
        // Subtle leather snap
        this.playFilteredNoise(this.sfxGain, this.whiteNoiseBuffer, 0.032, 920 * pitchJitter, 1.3, 0.09 * intensity);
        break;
      }
      case 'shoot': {
        this.trackVoice(0.18);
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220 * pitchJitter, now);
        osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
        gain.gain.setValueAtTime(0.36 * intensity, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.17);
        // Crisp boot-on-leather crack
        this.playFilteredNoise(this.sfxGain, this.whiteNoiseBuffer, 0.065, 860 * pitchJitter, 1.0, 0.18 * intensity);
        break;
      }
      case 'header': {
        this.trackVoice(0.12);
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(135 * pitchJitter, now);
        osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
        gain.gain.setValueAtTime(0.26 * intensity, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.11);
        this.playFilteredNoise(this.sfxGain, this.brownNoiseBuffer, 0.055, 380, 0.9, 0.12 * intensity);
        break;
      }
      case 'dribble': {
        this.trackVoice(0.06);
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(128 * pitchJitter, now);
        osc.frequency.exponentialRampToValueAtTime(64, now + 0.045);
        gain.gain.setValueAtTime(0.075 * intensity, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.055);
        break;
      }
      case 'footstep': {
        this.trackVoice(0.045);
        this.playFilteredNoise(this.sfxGain, this.whiteNoiseBuffer, 0.035, 420 * pitchJitter, 1.4, 0.035 * intensity);
        break;
      }
      case 'whistle': {
        this.playRefereeWhistleBlast(now, 0.28, 2820, 0.12);
        break;
      }
      case 'whistle_long': {
        // Authentic full-time / half-time referee whistle cadence: short-short-long!
        this.playRefereeWhistleBlast(now, 0.18, 2840, 0.12);
        this.playRefereeWhistleBlast(now + 0.26, 0.18, 2810, 0.12);
        this.playRefereeWhistleBlast(now + 0.54, 0.55, 2790, 0.135);
        break;
      }
      case 'net': {
        // Billowing goal net nylon ripple swish
        this.trackVoice(0.32);
        this.playSweptNoise(this.sfxGain, this.whiteNoiseBuffer, 0.28, 2100, 780, 1.3, 0.24 * intensity);
        break;
      }
      case 'post': {
        // Authentic metallic goalpost/crossbar resonance + crowd gasp
        this.trackVoice(0.45);
        const partials = [
          { freq: 520, amp: 0.18, dur: 0.34 },
          { freq: 885, amp: 0.12, dur: 0.26 },
          { freq: 1410, amp: 0.07, dur: 0.18 },
        ];
        for (const p of partials) {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(p.freq * pitchJitter, now);
          osc.frequency.exponentialRampToValueAtTime(p.freq * 0.88, now + p.dur);
          gain.gain.setValueAtTime(p.amp * intensity, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + p.dur);
          osc.connect(gain);
          gain.connect(this.sfxGain);
          osc.start(now);
          osc.stop(now + p.dur + 0.01);
        }
        this.playCrowdGroan(0.65);
        break;
      }
      case 'save': {
        // Crisp latex glove slap + crowd applause/gasp
        this.trackVoice(0.35);
        this.playFilteredNoise(this.sfxGain, this.whiteNoiseBuffer, 0.08, 1550 * pitchJitter, 1.1, 0.2 * intensity);
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(320 * pitchJitter, now);
        osc.frequency.exponentialRampToValueAtTime(98, now + 0.1);
        gain.gain.setValueAtTime(0.2 * intensity, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.12);
        // Quick stadium reaction swell on big save
        this.playFilteredNoise(this.crowdGain, this.pinkNoiseBuffer, 0.55, 1180, 0.9, 0.16 * intensity);
        break;
      }
      case 'tackle': {
        this.trackVoice(0.22);
        // Grass slide scrape + soft body impact thud
        this.playSweptNoise(this.sfxGain, this.whiteNoiseBuffer, 0.19, 1250, 480, 0.95, 0.17 * intensity);
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(110 * pitchJitter, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
        gain.gain.setValueAtTime(0.14 * intensity, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.11);
        break;
      }
      case 'miss':
      case 'crowd_ooh':
      case 'crowd_gasp': {
        this.playCrowdGroan(0.85 * intensity);
        break;
      }
      case 'crowd_applause': {
        this.playCrowdApplause(intensity);
        break;
      }
      case 'crowd_jeer':
      case 'crowd_whistle': {
        this.playCrowdJeerAndWhistles(intensity);
        break;
      }
      case 'penalty_tension': {
        this.tensionDuckEnergy = 0.85;
        this.anticipationEnergy = Math.max(this.anticipationEnergy, 0.65);
        break;
      }
      case 'late_drama': {
        this.anticipationEnergy = Math.min(1, Math.max(this.anticipationEnergy, 0.88));
        this.playStadiumChant(this.pickNextChant(false), 0.92 * intensity);
        break;
      }
      case 'fulltime_ovation': {
        this.goalRoarIsHome = ev.isHomeTeam !== false;
        this.goalRoarEnergy = Math.max(this.goalRoarEnergy, 0.78);
        this.playCrowdApplause(1.15 * intensity);
        break;
      }
      case 'goal': {
        const isHome = ev.isHomeTeam !== false;
        const isLateDrama = Boolean(ev.isLateDrama || ev.isEqualiser || ev.isLateWinner);
        this.goalRoarIsHome = isHome;
        this.goalRoarEnergy = Math.min(
          1.5,
          (isHome ? 1.12 : 0.68) * (ev.isLateWinner ? 1.32 : isLateDrama ? 1.24 : 1)
        );
        this.playGoalStadiumReaction(isHome, isLateDrama, Boolean(ev.isLateWinner));
        break;
      }
      case 'chant': {
        this.playStadiumChant(this.pickNextChant(ev.isHomeTeam === false), intensity);
        break;
      }
      case 'crowd_swell': {
        this.anticipationEnergy = Math.min(1, Math.max(this.anticipationEnergy, 0.74 * intensity));
        break;
      }
      case 'shout': {
        // Subtle distant pitch communication burst
        this.trackVoice(0.16);
        this.playSweptNoise(this.sfxGain, this.pinkNoiseBuffer, 0.14, 980 * pitchJitter, 640 * pitchJitter, 3.2, 0.055 * intensity);
        break;
      }
      case 'commentary': {
        if (!this.mix.commentaryEnabled) return;
        this.playBroadcastCue(ev.subKind ?? 'goal');
        break;
      }
    }
  }

  private playRefereeWhistleBlast(startTime: number, duration: number, freq: number, vol: number): void {
    if (!this.ctx || !this.sfxGain) return;
    this.trackVoice(duration + 0.05);
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    osc.frequency.linearRampToValueAtTime(freq - 85, startTime + duration);
    lfo.frequency.setValueAtTime(34, startTime);
    lfoGain.gain.setValueAtTime(72, startTime);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.02);
    gain.gain.setValueAtTime(vol, startTime + Math.max(0.04, duration - 0.06));
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(startTime);
    lfo.start(startTime);
    osc.stop(startTime + duration + 0.02);
    lfo.stop(startTime + duration + 0.02);
  }

  private playGoalStadiumReaction(isHome: boolean, isLateDrama: boolean, isLateWinner = false): void {
    if (!this.ctx || !this.crowdGain) return;
    const dramaBoost = isLateWinner ? 1.32 : isLateDrama ? 1.22 : 1.0;

    if (isHome) {
      // Massive multi-band home stadium eruption + rising cheer formant + supporter drum/applause
      this.trackVoice(3.0);
      this.playSweptNoise(this.crowdGain, this.pinkNoiseBuffer, 2.5, 650, 1520, 0.7, 0.36 * dramaBoost);
      this.playSweptNoise(this.crowdGain, this.brownNoiseBuffer, 2.7, 175, 305, 0.62, 0.3 * dramaBoost);
      this.playFilteredNoise(this.crowdGain, this.pinkNoiseBuffer, 2.1, 1120, 1.3, 0.24 * dramaBoost);
      if (isLateDrama) {
        // Secondary wave of stadium jubilation for late equalisers / winners
        setTimeout(() => {
          if (this.ambienceTargetActive) {
            this.playCrowdApplause(1.1);
          }
        }, 550);
      }
      setTimeout(() => {
        if (this.ambienceTargetActive) {
          this.playStadiumChant(this.pickNextChant(false), 0.96);
        }
      }, 1050);
    } else {
      // Away goal: compact high away-end celebration + disappointed home bowl sigh
      this.trackVoice(2.0);
      this.playSweptNoise(this.crowdGain, this.pinkNoiseBuffer, 1.5, 1360, 1020, 1.25, 0.23 * dramaBoost);
      this.playCrowdGroan(0.86);
    }
  }

  private playCrowdGroan(strength: number): void {
    if (!this.ctx || !this.crowdGain) return;
    this.trackVoice(0.9);
    // Rising "OOOOH!" gasp followed by falling sigh
    this.playSweptNoise(
      this.crowdGain,
      this.pinkNoiseBuffer,
      0.85,
      620,
      245,
      1.55,
      Math.min(0.28, 0.21 * strength)
    );
  }

  private playCrowdApplause(strength: number): void {
    if (!this.ctx || !this.crowdGain || !this.whiteNoiseBuffer) return;
    const now = this.ctx.currentTime;
    this.trackVoice(1.8);
    // Layered organic clapping wave + warm mid cheer
    this.playSweptNoise(this.crowdGain, this.whiteNoiseBuffer, 1.45, 2200, 1550, 0.85, Math.min(0.2, 0.14 * strength));
    this.playFilteredNoise(this.crowdGain, this.pinkNoiseBuffer, 1.35, 980, 1.1, Math.min(0.22, 0.15 * strength));
    // Crisp individual front-row clap texture pulses
    for (let i = 0; i < 6; i++) {
      const start = now + i * 0.14 + Math.random() * 0.04;
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteNoiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(1650 + (i % 3) * 280, start);
      filt.Q.setValueAtTime(1.5, start);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.055 * strength, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
      src.connect(filt);
      filt.connect(gain);
      gain.connect(this.crowdGain);
      src.start(start, (i * 0.19) % 0.8);
      src.stop(start + 0.14);
    }
  }

  private playCrowdJeerAndWhistles(strength: number): void {
    if (!this.ctx || !this.crowdGain) return;
    const now = this.ctx.currentTime;
    this.trackVoice(1.3);
    // Low collective boo/jeer murmur
    this.playSweptNoise(this.crowdGain, this.pinkNoiseBuffer, 1.1, 440, 340, 2.2, Math.min(0.22, 0.16 * strength));
    // 2 distant crowd whistles (authentic European stadium dissent, never piercing)
    for (let w = 0; w < 2; w++) {
      const start = now + w * 0.24;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2150 + w * 260, start);
      osc.frequency.linearRampToValueAtTime(1920 + w * 210, start + 0.32);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.022 * strength, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
      osc.connect(gain);
      gain.connect(this.crowdGain);
      osc.start(start);
      osc.stop(start + 0.36);
    }
  }

  private playStadiumDrumHit(startTime: number, vol: number): void {
    if (!this.ctx || !this.crowdGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(102, startTime);
    osc.frequency.exponentialRampToValueAtTime(46, startTime + 0.18);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.22);
    osc.connect(gain);
    gain.connect(this.crowdGain);
    osc.start(startTime);
    osc.stop(startTime + 0.24);
  }

  private playChoralCrowdSyllable(
    startTime: number,
    duration: number,
    formantFreq: number,
    q: number,
    vol: number
  ): void {
    if (!this.ctx || !this.crowdGain || !this.pinkNoiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(formantFreq, startTime);
    filter.Q.setValueAtTime(q, startTime);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + Math.min(0.06, duration * 0.24));
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.crowdGain);
    src.start(startTime, Math.random() * 2.4);
    src.stop(startTime + duration + 0.02);
  }

  /**
   * Plays one of 5 original procedural football terrace chants (authentic choral formants,
   * rhythmic stadium clapping & ultras bass drum — never sounds like background music).
   */
  private playStadiumChant(chantId: StadiumChantId, strength: number): void {
    if (!this.ctx || !this.crowdGain || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    const s = Math.max(0.25, Math.min(1.15, strength));
    this.trackVoice(2.6);

    switch (chantId) {
      case 'terrace_clap_roar': {
        // Classic clap-clap-CHAAAANT!
        const hits = [0, 0.34, 0.68];
        for (let i = 0; i < hits.length; i++) {
          const start = now + hits[i];
          if (i < 2) {
            this.playStadiumDrumHit(start, 0.11 * s);
            this.playChoralCrowdSyllable(start, 0.2, 1280, 1.35, 0.095 * s);
          } else {
            this.playStadiumDrumHit(start, 0.14 * s);
            this.playChoralCrowdSyllable(start, 0.72, 660, 2.2, 0.145 * s);
            this.playChoralCrowdSyllable(start + 0.04, 0.68, 1080, 2.0, 0.08 * s);
          }
        }
        break;
      }
      case 'ultras_drum_cadence': {
        // BOOM-BOOM, clap-clap-clap, OH!
        this.playStadiumDrumHit(now, 0.15 * s);
        this.playStadiumDrumHit(now + 0.32, 0.14 * s);
        this.playChoralCrowdSyllable(now + 0.62, 0.16, 1420, 1.25, 0.085 * s);
        this.playChoralCrowdSyllable(now + 0.82, 0.16, 1420, 1.25, 0.09 * s);
        this.playChoralCrowdSyllable(now + 1.02, 0.18, 1420, 1.25, 0.095 * s);
        this.playChoralCrowdSyllable(now + 1.28, 0.75, 580, 2.4, 0.135 * s);
        break;
      }
      case 'stadium_anthem_wave': {
        // Two-phrase rolling stadium terrace chorus swell ("OOOH - AHHH - OOOH!")
        this.playChoralCrowdSyllable(now, 0.68, 520, 2.3, 0.125 * s);
        this.playChoralCrowdSyllable(now + 0.62, 0.65, 760, 2.1, 0.135 * s);
        this.playChoralCrowdSyllable(now + 1.25, 0.85, 620, 2.0, 0.145 * s);
        this.playStadiumDrumHit(now + 1.25, 0.11 * s);
        break;
      }
      case 'rising_clap_surge': {
        // Accelerating supporter clap surge pushing the home side forward
        const clapTimes = [0, 0.34, 0.64, 0.90, 1.12, 1.32];
        for (let i = 0; i < clapTimes.length; i++) {
          const t = now + clapTimes[i];
          const ramp = 0.65 + (i / clapTimes.length) * 0.55;
          this.playChoralCrowdSyllable(t, 0.16, 1320 + i * 45, 1.3, 0.08 * s * ramp);
          if (i % 2 === 0) this.playStadiumDrumHit(t, 0.09 * s * ramp);
        }
        this.playChoralCrowdSyllable(now + 1.52, 0.7, 740, 1.9, 0.13 * s);
        break;
      }
      case 'away_end_chorus': {
        // Compact higher-resonance away-end travelling supporter chant
        this.playChoralCrowdSyllable(now, 0.42, 860, 2.6, 0.09 * s);
        this.playChoralCrowdSyllable(now + 0.48, 0.42, 980, 2.6, 0.095 * s);
        this.playChoralCrowdSyllable(now + 0.96, 0.62, 820, 2.3, 0.105 * s);
        break;
      }
    }
  }

  private playBroadcastCue(subKind: string): void {
    if (!this.ctx || !this.commentaryGain) return;
    const now = this.ctx.currentTime;
    this.trackVoice(0.45);
    // Crisp, subtle TV broadcast presentation chime (replay swoosh / goal graphic cue)
    const freqs = subKind === 'replay' ? [440, 587.33] : [523.25, 659.25];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.commentaryGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.06);
      gain.gain.setValueAtTime(0.001, now + idx * 0.06);
      gain.gain.linearRampToValueAtTime(0.055, now + idx * 0.06 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.28);
      osc.connect(gain);
      gain.connect(this.commentaryGain);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.3);
    });
  }

  public playCeremonyCue(
    kind:
      | 'flash'
      | 'envelope'
      | 'fanfare'
      | 'drumroll'
      | 'confetti_pop'
      | 'firework'
      | 'applause'
      | 'spotlight'
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    if (this.muted || this.mix.sfxVolume <= 0 || this.mix.masterVolume <= 0) return;
    const now = this.ctx.currentTime;
    const dest = this.sfxGain;

    if (kind === 'flash') {
      // Realistic DSLR mechanical shutter double-click + faint flash capacitor pop
      this.trackVoice(0.24);
      this.playFilteredNoise(dest, this.whiteNoiseBuffer, 0.018, 4200, 2.2, 0.09);
      if (this.whiteNoiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.whiteNoiseBuffer;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(2900, now + 0.032);
        filt.Q.setValueAtTime(2.6, now + 0.032);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now + 0.032);
        g.gain.linearRampToValueAtTime(0.075, now + 0.038);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
        src.connect(filt);
        filt.connect(g);
        g.connect(dest);
        src.start(now + 0.032);
        src.stop(now + 0.075);
      }
      // Subtle high-pitch camera flash capacitor chirp
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(4200, now + 0.01);
      osc.frequency.exponentialRampToValueAtTime(5900, now + 0.14);
      g.gain.setValueAtTime(0.0001, now + 0.01);
      g.gain.linearRampToValueAtTime(0.012, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(g);
      g.connect(dest);
      osc.start(now + 0.01);
      osc.stop(now + 0.18);
      return;
    }

    if (kind === 'drumroll') {
      // Tense gala snare drumroll building smoothly over ~1.3s
      this.trackVoice(1.45);
      if (!this.whiteNoiseBuffer) return;
      const hits = 22;
      for (let i = 0; i < hits; i++) {
        const p = i / hits;
        const t = now + p * 1.25;
        const vol = 0.022 + p * p * 0.085;
        const src = this.ctx.createBufferSource();
        src.buffer = this.whiteNoiseBuffer;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(1450 + p * 380, t);
        filt.Q.setValueAtTime(1.4, t);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
        src.connect(filt);
        filt.connect(g);
        g.connect(dest);
        src.start(t, (i * 0.07) % 0.6);
        src.stop(t + 0.062);
      }
      return;
    }

    if (kind === 'envelope') {
      // Tactile wax seal snap + heavy cardstock slide + delicate glass glint
      this.trackVoice(0.85);
      this.playFilteredNoise(dest, this.whiteNoiseBuffer, 0.045, 2100, 1.8, 0.11);
      if (this.whiteNoiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.whiteNoiseBuffer;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(1250, now + 0.06);
        filt.frequency.exponentialRampToValueAtTime(2400, now + 0.34);
        filt.Q.setValueAtTime(1.1, now + 0.06);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now + 0.06);
        g.gain.linearRampToValueAtTime(0.085, now + 0.14);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
        src.connect(filt);
        filt.connect(g);
        g.connect(dest);
        src.start(now + 0.06);
        src.stop(now + 0.45);
      }
      // Subtle crystalline shimmer (no cheesy melody loop)
      const shimmer = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(1568, now + 0.18);
      sg.gain.setValueAtTime(0.0001, now + 0.18);
      sg.gain.linearRampToValueAtTime(0.032, now + 0.22);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
      shimmer.connect(sg);
      sg.connect(dest);
      shimmer.start(now + 0.18);
      shimmer.stop(now + 0.68);
      return;
    }

    if (kind === 'spotlight') {
      // Deep cinema sub-bass impact as hero beam slams center stage
      this.trackVoice(0.8);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(118, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.45);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);
      osc.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + 0.72);
      this.playFilteredNoise(dest, this.brownNoiseBuffer, 0.35, 320, 1.0, 0.09);
      return;
    }

    if (kind === 'confetti_pop') {
      // Compressed-air pyrotechnic confetti cannon punch + fluttering paper burst
      this.trackVoice(0.75);
      const thump = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      thump.type = 'triangle';
      thump.frequency.setValueAtTime(155, now);
      thump.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      tg.gain.setValueAtTime(0.0001, now);
      tg.gain.linearRampToValueAtTime(0.24, now + 0.008);
      tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      thump.connect(tg);
      tg.connect(dest);
      thump.start(now);
      thump.stop(now + 0.24);
      this.playSweptNoise(dest, this.whiteNoiseBuffer, 0.48, 2800, 900, 0.9, 0.12);
      return;
    }

    if (kind === 'firework') {
      // Distant booming firework burst + sparkling crackle scatter
      this.trackVoice(1.1);
      const boom = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(92, now);
      boom.frequency.exponentialRampToValueAtTime(30, now + 0.32);
      bg.gain.setValueAtTime(0.0001, now);
      bg.gain.linearRampToValueAtTime(0.14, now + 0.015);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
      boom.connect(bg);
      bg.connect(dest);
      boom.start(now);
      boom.stop(now + 0.5);
      for (let i = 0; i < 6; i++) {
        const t = now + 0.12 + i * 0.075 + Math.random() * 0.04;
        this.playFilteredNoise(dest, this.whiteNoiseBuffer, 0.055, 3400 + i * 320, 2.2, 0.04);
      }
      return;
    }

    if (kind === 'applause') {
      // Rich multi-layered theater ovation applause
      this.playCrowdApplause(1.05);
      return;
    }

    // 'fanfare' — zero cheesy music loop!
    // Realistic gala winner climax: cannon pop + roaring standing ovation + bright glass chimes
    this.trackVoice(2.1);
    this.playCeremonyCue('spotlight');
    this.playCeremonyCue('confetti_pop');
    this.playCrowdApplause(1.35);
    const sparkleFreqs = [1046.5, 1318.5, 1567.98];
    sparkleFreqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + 0.08 + idx * 0.09;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.042, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 1.0);
    });
  }

  private playFilteredNoise(
    dest: AudioNode,
    buffer: AudioBuffer | null,
    duration: number,
    filterFreq: number,
    q: number,
    volume: number
  ): void {
    if (!this.ctx || !buffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.02, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(now, Math.random() * Math.max(0.1, buffer.duration - 0.1));
    src.stop(now + duration + 0.02);
  }

  private playSweptNoise(
    dest: AudioNode,
    buffer: AudioBuffer | null,
    duration: number,
    startFreq: number,
    endFreq: number,
    q: number,
    volume: number
  ): void {
    if (!this.ctx || !buffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, endFreq), now + duration);
    filter.Q.setValueAtTime(q, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.08, duration * 0.22));
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(now, Math.random() * Math.max(0.1, buffer.duration - 0.1));
    src.stop(now + duration + 0.02);
  }
}

export const soundEngine = new FootballAudioEngine();

export function useStadiumAudioMix(): StadiumAudioMixSettings {
  return useSyncExternalStore(
    (cb) => soundEngine.subscribe(cb),
    () => soundEngine.getMixSettings(),
    () => DEFAULT_STADIUM_AUDIO_MIX
  );
}
