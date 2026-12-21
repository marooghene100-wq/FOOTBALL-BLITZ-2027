import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCeremonyActorAppearance,
  computeCameraKeyframe,
  computePaparazziFlashes,
  computeRedCarpetActorState,
  computeRevealKinematics,
  getCeremonyThemePalette,
  seedAmbientDust,
  spawnConfettiBurst,
  spawnFireworkBurst,
  spawnSparkFountain,
  stepAutoPlayTimeline,
  updateCeremonyParticles,
} from './ceremonyStage';

describe('ceremonyStage pure animation engine', () => {
  it('assigns distinct trophy kinds and palettes to all 5 official ceremonies', () => {
    const ids = [
      'ballon_dor',
      'fifa_best',
      'uefa_awards',
      'domestic_league_awards',
      'blitz_annual_awards',
    ] as const;

    const trophyKinds = new Set<string>();
    const accents = new Set<string>();
    for (const id of ids) {
      const theme = getCeremonyThemePalette(id);
      trophyKinds.add(theme.trophyKind);
      accents.add(theme.accent);
      assert.ok(theme.confettiPalette.length >= 3);
    }
    assert.equal(trophyKinds.size, 5);
    assert.equal(accents.size, 5);
  });

  it('builds user appearance from custom skinTone, hairColor, heightCm and club color', () => {
    const userActor = buildCeremonyActorAppearance({
      seedId: 'user-1',
      isUser: true,
      skinTone: '#8d5524',
      hairColor: '#111111',
      heightCm: 194,
      accentColor: '#f59e0b',
      clubPrimaryColor: '#dc2626',
    });
    assert.equal(userActor.skinBase, '#8d5524');
    assert.equal(userActor.hairBase, '#111111');
    assert.equal(userActor.pocketSquareColor, '#dc2626');
    assert.equal(userActor.isUser, true);
    assert.ok(userActor.heightScale > 1.02);

    const rivalA = buildCeremonyActorAppearance({
      seedId: 'rival-alpha',
      isUser: false,
      accentColor: '#f59e0b',
    });
    const rivalB = buildCeremonyActorAppearance({
      seedId: 'rival-beta',
      isUser: false,
      accentColor: '#f59e0b',
    });
    assert.equal(rivalA.isUser, false);
    assert.equal(rivalB.isUser, false);
    assert.ok(rivalA.heightScale >= 0.93 && rivalA.heightScale <= 1.08);
  });

  it('progresses red carpet actor from walking down carpet to waving and interview poses', () => {
    const start = computeRedCarpetActorState(0);
    const mid = computeRedCarpetActorState(1.9);
    const wave = computeRedCarpetActorState(4.6);
    const confident = computeRedCarpetActorState(6.6);
    const interview = computeRedCarpetActorState(7.8);

    assert.equal(start.pose, 'walk');
    assert.equal(start.progress, 0);
    assert.ok(mid.progress > 0.3 && mid.progress < 0.7);
    assert.ok(mid.scale > start.scale);
    assert.equal(wave.pose, 'wave');
    assert.ok(wave.waveAmount > 0.5);
    assert.equal(confident.pose, 'confident');
    assert.equal(interview.pose, 'interview');
  });

  it('schedules finite paparazzi flashes during red carpet', () => {
    let sawFlash = false;
    for (let t = 0; t < 4; t += 0.05) {
      const flashes = computePaparazziFlashes(t);
      for (const f of flashes) {
        assert.ok(f.intensity >= 0 && f.intensity <= 1);
        assert.ok(f.xNorm > 0 && f.xNorm < 1);
        assert.ok(f.yNorm > 0 && f.yNorm < 1);
        sawFlash = true;
      }
    }
    assert.ok(sawFlash);
  });

  it('drives reveal kinematics from sealed -> opening -> presentation -> celebration trophy lift', () => {
    const sealed = computeRevealKinematics(false, 0, false);
    assert.equal(sealed.phase, 'sealed');
    assert.equal(sealed.envelopeOpen, 0);
    assert.equal(sealed.trophyLift, 0);

    const opening = computeRevealKinematics(true, 0.8, false);
    assert.equal(opening.phase, 'opening');
    assert.ok(opening.envelopeOpen > 0.9);
    assert.ok(opening.cardSlide > 0.4);

    const presentation = computeRevealKinematics(true, 2.8, false);
    assert.equal(presentation.phase, 'presentation');
    assert.ok(presentation.winnerApproach > 0.6);

    const celebration = computeRevealKinematics(true, 5.2, true);
    assert.equal(celebration.phase, 'celebration');
    assert.ok(celebration.trophyLift >= 0.95);
    assert.ok(celebration.audienceRise >= 0.95);
    assert.ok(celebration.podiumPresence > 0.7);
  });

  it('computes finite camera keyframes across all stages', () => {
    const stages = ['invitation', 'red_carpet', 'auditorium', 'nominees', 'reveal'] as const;
    const kin = computeRevealKinematics(true, 4.1, false);
    for (const s of stages) {
      const cam = computeCameraKeyframe(s, 2.5, kin);
      assert.ok(Number.isFinite(cam.zoom) && cam.zoom >= 1);
      assert.ok(Number.isFinite(cam.panX));
      assert.ok(Number.isFinite(cam.panY));
    }
  });

  it('spawns, updates, and expires confetti, spark, firework, and dust particles', () => {
    const palette = ['#fbbf24', '#ffffff'];
    let particles = [
      ...spawnConfettiBurst(960, 540, palette, 24, 'left'),
      ...spawnSparkFountain(480, 420, '#fde68a', 12, 1.5),
      ...spawnFireworkBurst(480, 140, palette, 16, 2.2),
      ...seedAmbientDust(960, 540, 10, '#fde68a'),
    ];
    assert.equal(particles.length, 62);

    for (let step = 0; step < 30; step++) {
      particles = updateCeremonyParticles(particles, 0.04, 960, 540);
    }
    assert.ok(particles.length >= 10 && particles.length < 62);
    for (const p of particles) {
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
      assert.ok(p.alpha >= 0 && p.alpha <= 1);
    }
  });

  it('advances auto-play timeline cleanly through all 5 stages and triggers reveal unseal', () => {
    const s1 = stepAutoPlayTimeline('invitation', 3.75, false, 0.2);
    assert.equal(s1.nextStage, 'red_carpet');

    const s2 = stepAutoPlayTimeline('nominees', 6.15, false, 0.2);
    assert.equal(s2.nextStage, 'reveal');

    const s3 = stepAutoPlayTimeline('reveal', 1.95, false, 0.15);
    assert.equal(s3.shouldUnsealEnvelope, true);
    assert.equal(s3.finished, false);

    const s4 = stepAutoPlayTimeline('reveal', 8.95, true, 0.2);
    assert.equal(s4.finished, true);
  });
});
