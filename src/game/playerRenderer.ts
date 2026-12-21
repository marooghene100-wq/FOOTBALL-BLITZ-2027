import { TEAM_META } from './constants';
import {
  evaluateScorerCelebrationPose,
  type EvaluatedCelebrationPose,
} from './celebrations';
import type { GraphicsSettings } from './graphicsSettings';
import {
  getPlayerAppearanceProfile,
  resolveTeamKitDesign,
  type PlayerAppearanceProfile,
  type ResolvedKitDesign,
} from './playerAppearance';
import { worldToScreen, type ViewportSize } from './projection';
import type { StadiumVisualProfile } from './stadiumThemes';
import type { CameraState, MatchState, Player, Referee } from './types';

function drawTaperedLimbSegment(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  r1: number,
  r2: number,
  fill: string,
  outline?: string,
  outlineW = 1
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.05) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x1, y1, Math.max(r1, r2), 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const nx = -dy / len;
  const ny = dx / len;
  const ang = Math.atan2(dy, dx);

  ctx.beginPath();
  ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
  ctx.lineTo(x2 + nx * r2, y2 + ny * r2);
  ctx.arc(x2, y2, r2, ang + Math.PI * 0.5, ang - Math.PI * 0.5, true);
  ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
  ctx.arc(x1, y1, r1, ang - Math.PI * 0.5, ang + Math.PI * 0.5, true);
  ctx.closePath();

  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = outlineW;
    ctx.stroke();
  }
}

function drawDetailedBoot(
  ctx: CanvasRenderingContext2D,
  footX: number,
  footY: number,
  bootDir: number,
  s: number,
  app: PlayerAppearanceProfile,
  highDetail: boolean
): void {
  const dir = bootDir >= 0 ? 1 : -1;
  ctx.save();
  ctx.translate(footX, footY);
  ctx.scale(dir, 1);

  // Soleplate & subtle cleats/studs
  ctx.fillStyle = app.bootSole;
  ctx.beginPath();
  ctx.roundRect(-2.4 * s, 0.2 * s, 8.2 * s, 1.55 * s, 0.7 * s);
  ctx.fill();

  if (highDetail) {
    ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
    ctx.fillRect(-1.8 * s, 1.45 * s, 0.9 * s, 0.55 * s);
    ctx.fillRect(0.6 * s, 1.45 * s, 0.9 * s, 0.55 * s);
    ctx.fillRect(3.4 * s, 1.45 * s, 0.95 * s, 0.55 * s);
  }

  // Sculpted football boot upper (heel counter -> instep -> tapered toe box)
  ctx.fillStyle = app.bootPrimary;
  ctx.strokeStyle = 'rgba(10, 16, 18, 0.56)';
  ctx.lineWidth = Math.max(0.75, 0.88 * s);
  ctx.beginPath();
  ctx.moveTo(-2.3 * s, 0.5 * s);
  ctx.quadraticCurveTo(-2.7 * s, -2.0 * s, -1.0 * s, -2.5 * s);
  ctx.lineTo(1.2 * s, -2.1 * s);
  ctx.quadraticCurveTo(4.4 * s, -1.5 * s, 5.8 * s, -0.1 * s);
  ctx.quadraticCurveTo(5.9 * s, 0.8 * s, 4.6 * s, 0.85 * s);
  ctx.lineTo(-2.1 * s, 0.85 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Dynamic contrast side stripe & lace highlight
  ctx.fillStyle = app.bootAccent;
  ctx.beginPath();
  ctx.moveTo(-0.3 * s, -0.3 * s);
  ctx.lineTo(3.2 * s, -0.95 * s);
  ctx.lineTo(3.8 * s, -0.35 * s);
  ctx.lineTo(0.2 * s, 0.35 * s);
  ctx.closePath();
  ctx.fill();

  if (highDetail) {
    // Heel counter subtle highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.beginPath();
    ctx.ellipse(2.3 * s, -1.15 * s, 1.7 * s, 0.42 * s, 0.18, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawAnatomicalLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  kneeX: number,
  kneeY: number,
  footX: number,
  footY: number,
  bootDir: number,
  s: number,
  app: PlayerAppearanceProfile,
  kit: ResolvedKitDesign,
  isBackLeg: boolean,
  highDetail: boolean
): void {
  const bulk = app.legBulkScale;
  const outline = 'rgba(10, 18, 16, 0.44)';
  const outlineW = Math.max(0.7, 0.86 * s);

  const thighTopR = 3.25 * bulk * s;
  const kneeR = 2.35 * bulk * s;
  const calfR = 2.55 * bulk * s;
  const ankleR = 1.65 * bulk * s;

  // 1. Muscular contoured thigh (skin)
  const thighColor = isBackLeg ? app.skinShadow : app.skinBase;
  drawTaperedLimbSegment(
    ctx,
    hipX,
    hipY,
    kneeX,
    kneeY,
    thighTopR,
    kneeR,
    thighColor,
    outline,
    outlineW
  );

  // Subtle sunlit quad highlight on front leg
  if (!isBackLeg && highDetail) {
    drawTaperedLimbSegment(
      ctx,
      hipX + 0.55 * s,
      hipY + 0.6 * s,
      kneeX + 0.35 * s,
      kneeY - 0.5 * s,
      thighTopR * 0.42,
      kneeR * 0.35,
      app.skinLight
    );
  }

  // 2. Modeled football sock (just below knee -> ankle with calf/shin-guard contour)
  const sockStartX = kneeX + (footX - kneeX) * 0.11;
  const sockStartY = kneeY + (footY - kneeY) * 0.11;
  const calfMidX = kneeX + (footX - kneeX) * 0.46;
  const calfMidY = kneeY + (footY - kneeY) * 0.46;
  const ankleX = footX;
  const ankleY = footY - 1.2 * s;

  // Exposed knee joint cap
  ctx.fillStyle = isBackLeg ? app.skinShadow : app.skinLight;
  ctx.beginPath();
  ctx.arc(kneeX, kneeY, kneeR * 0.88, 0, Math.PI * 2);
  ctx.fill();

  const sockColor = isBackLeg ? kit.socksShade : kit.socksBase;
  // Upper calf portion of sock
  drawTaperedLimbSegment(
    ctx,
    sockStartX,
    sockStartY,
    calfMidX,
    calfMidY,
    kneeR * 1.02,
    calfR,
    sockColor,
    outline,
    outlineW
  );
  // Tapered lower shin & ankle portion of sock
  drawTaperedLimbSegment(
    ctx,
    calfMidX,
    calfMidY,
    ankleX,
    ankleY,
    calfR * 0.96,
    ankleR,
    sockColor,
    outline,
    outlineW
  );

  // Sock top turnover band / double stripe / hoops detail
  if (highDetail && app.sockPattern !== 'solid') {
    const dx = ankleX - sockStartX;
    const dy = ankleY - sockStartY;
    const len = Math.max(0.01, Math.hypot(dx, dy));
    const nx = (-dy / len) * (kneeR * 0.94);
    const ny = (dx / len) * (kneeR * 0.94);

    ctx.strokeStyle = kit.socksBand;
    ctx.lineCap = 'butt';
    if (app.sockPattern === 'turnover') {
      ctx.lineWidth = Math.max(1.2, 2.0 * s);
      ctx.beginPath();
      ctx.moveTo(sockStartX - nx, sockStartY - ny);
      ctx.lineTo(sockStartX + nx, sockStartY + ny);
      ctx.stroke();
    } else if (app.sockPattern === 'double_band') {
      ctx.lineWidth = Math.max(0.95, 1.25 * s);
      for (const f of [0.14, 0.34]) {
        const bx = sockStartX + dx * f;
        const by = sockStartY + dy * f;
        ctx.beginPath();
        ctx.moveTo(bx - nx * 0.92, by - ny * 0.92);
        ctx.lineTo(bx + nx * 0.92, by + ny * 0.92);
        ctx.stroke();
      }
    } else {
      ctx.lineWidth = Math.max(0.95, 1.3 * s);
      for (const f of [0.16, 0.44, 0.72]) {
        const bx = sockStartX + dx * f;
        const by = sockStartY + dy * f;
        ctx.beginPath();
        ctx.moveTo(bx - nx * (1 - f * 0.22), by - ny * (1 - f * 0.22));
        ctx.lineTo(bx + nx * (1 - f * 0.22), by + ny * (1 - f * 0.22));
        ctx.stroke();
      }
    }
  }

  // 3. Detailed football boot
  drawDetailedBoot(ctx, footX, footY, bootDir, s, app, highDetail);
}

function drawAnatomicalArm(
  ctx: CanvasRenderingContext2D,
  shX: number,
  shY: number,
  elX: number,
  elY: number,
  handX: number,
  handY: number,
  s: number,
  app: PlayerAppearanceProfile,
  kit: ResolvedKitDesign,
  isGk: boolean,
  isBackArm: boolean,
  highDetail: boolean
): void {
  const bulk = app.shoulderScale;
  const outline = 'rgba(10, 18, 16, 0.44)';
  const outlineW = Math.max(0.7, 0.86 * s);

  const upperR1 = 2.65 * bulk * s;
  const elbowR = 2.05 * bulk * s;
  const wristR = 1.48 * bulk * s;

  const isLongSleeve = isGk || app.sleeveLength === 'long';
  const sleeveColor =
    kit.pattern === 'raglan'
      ? kit.patternColor
      : isBackArm
        ? kit.jerseyShade
        : kit.jerseyBase;

  // Forearm (skin or long sleeve)
  const forearmFill = isLongSleeve
    ? isBackArm
      ? kit.jerseyShade
      : sleeveColor
    : isBackArm
      ? app.skinShadow
      : app.skinBase;

  drawTaperedLimbSegment(
    ctx,
    elX,
    elY,
    handX,
    handY,
    elbowR * 0.96,
    wristR,
    forearmFill,
    outline,
    outlineW
  );

  // Optional athletic wrist tape
  if (!isGk && app.hasWristTape && highDetail) {
    const tx = elX + (handX - elX) * 0.84;
    const ty = elY + (handY - elY) * 0.84;
    ctx.strokeStyle = app.wristTapeColor;
    ctx.lineWidth = Math.max(1.1, 1.8 * s);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(handX - (handX - elX) * 0.04, handY - (handY - elY) * 0.04);
    ctx.stroke();
  }

  // Upper arm: sleeve down ~68% of upper arm for short-sleeve jerseys, then skin to elbow
  if (isLongSleeve) {
    drawTaperedLimbSegment(
      ctx,
      shX,
      shY,
      elX,
      elY,
      upperR1,
      elbowR * 1.06,
      sleeveColor,
      outline,
      outlineW
    );
    // Subtle padded GK elbow guard & wrist cuff trim
    if (isGk) {
      ctx.fillStyle = kit.jerseyShade;
      ctx.beginPath();
      ctx.ellipse(elX, elY, elbowR * 1.12, elbowR * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      if (highDetail) {
        const cuffX = elX + (handX - elX) * 0.86;
        const cuffY = elY + (handY - elY) * 0.86;
        const dx = handX - elX;
        const dy = handY - elY;
        const len = Math.max(0.01, Math.hypot(dx, dy));
        const nx = (-dy / len) * (wristR * 1.15);
        const ny = (dx / len) * (wristR * 1.15);
        ctx.strokeStyle = kit.trimColor;
        ctx.lineWidth = Math.max(0.95, 1.2 * s);
        ctx.beginPath();
        ctx.moveTo(cuffX - nx, cuffY - ny);
        ctx.lineTo(cuffX + nx, cuffY + ny);
        ctx.stroke();
      }
    }
  } else {
    const cuffX = shX + (elX - shX) * 0.72;
    const cuffY = shY + (elY - shY) * 0.72;
    // Exposed lower bicep -> elbow
    drawTaperedLimbSegment(
      ctx,
      cuffX,
      cuffY,
      elX,
      elY,
      elbowR * 1.04,
      elbowR * 0.94,
      isBackArm ? app.skinShadow : app.skinBase,
      outline,
      outlineW
    );
    // Jersey sleeve with subtle cuff trim
    drawTaperedLimbSegment(
      ctx,
      shX,
      shY,
      cuffX,
      cuffY,
      upperR1,
      elbowR * 1.12,
      sleeveColor,
      outline,
      outlineW
    );
    if (highDetail) {
      const dx = cuffX - shX;
      const dy = cuffY - shY;
      const len = Math.max(0.01, Math.hypot(dx, dy));
      const nx = (-dy / len) * (elbowR * 1.05);
      const ny = (dx / len) * (elbowR * 1.05);
      ctx.strokeStyle = kit.trimColor;
      ctx.lineWidth = Math.max(0.95, 1.25 * s);
      ctx.beginPath();
      ctx.moveTo(cuffX - nx, cuffY - ny);
      ctx.lineTo(cuffX + nx, cuffY + ny);
      ctx.stroke();
    }
  }

  // Hand or Sculpted Pro Goalkeeper Glove (wrist strap, anatomical thumb, contoured latex palm)
  if (isGk) {
    ctx.save();
    ctx.translate(handX, handY);
    const armAng = Math.atan2(handY - elY, handX - elX);
    ctx.rotate(armAng);
    // Elasticated wrist bandage + velcro strap
    ctx.fillStyle = kit.gloveStrap;
    ctx.strokeStyle = outline;
    ctx.lineWidth = Math.max(0.7, 0.85 * s);
    ctx.beginPath();
    ctx.roundRect(-2.0 * s, -2.0 * s, 1.9 * s, 4.0 * s, 0.6 * s);
    ctx.fill();
    ctx.stroke();
    // Contoured pro goalkeeper mitt + thumb silhouette
    ctx.fillStyle = kit.glovePrimary;
    ctx.strokeStyle = outline;
    ctx.lineWidth = Math.max(0.85, 1.05 * s);
    ctx.beginPath();
    ctx.ellipse(1.35 * s, 0, 2.95 * s, 2.25 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Distinct thumb wrap for readable goalkeeper silhouette
    ctx.beginPath();
    ctx.ellipse(0.95 * s, -2.15 * s, 1.35 * s, 0.85 * s, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // High-grip contrast latex palm face
    ctx.fillStyle = kit.glovePalm;
    ctx.beginPath();
    ctx.ellipse(1.75 * s, 0.32 * s, 1.9 * s, 1.38 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Subtle finger grip seam lines on high detail
    if (highDetail) {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.lineWidth = Math.max(0.55, 0.7 * s);
      ctx.beginPath();
      ctx.moveTo(2.45 * s, -0.75 * s);
      ctx.lineTo(3.65 * s, -0.75 * s);
      ctx.moveTo(2.65 * s, 0.1 * s);
      ctx.lineTo(3.85 * s, 0.1 * s);
      ctx.moveTo(2.45 * s, 0.9 * s);
      ctx.lineTo(3.55 * s, 0.9 * s);
      ctx.stroke();
    }
    ctx.restore();
  } else {
    ctx.fillStyle = isBackArm ? app.skinShadow : app.skinBase;
    ctx.strokeStyle = outline;
    ctx.lineWidth = Math.max(0.75, 0.9 * s);
    ctx.beginPath();
    ctx.ellipse(handX, handY, 1.75 * s, 1.45 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawTorsoAndKit(
  ctx: CanvasRenderingContext2D,
  s: number,
  dirSign: number,
  app: PlayerAppearanceProfile,
  kit: ResolvedKitDesign,
  number: number,
  mirrorNumber: boolean,
  breathOffset: number,
  twistOffset: number,
  highDetail: boolean,
  isGk = false,
  ultraDetail = false
): void {
  const shW = (isGk ? 9.45 : 9.0) * app.shoulderScale * s;
  const waistW = 7.4 * app.shoulderScale * app.waistScale * s;
  const topY = (-36.8 + breathOffset) * s;
  const botY = -20.2 * s;
  const midY = (topY + botY) * 0.52;

  const outline = 'rgba(10, 18, 16, 0.50)';
  const lw = Math.max(0.75, 0.96 * s);

  const traceTorsoPath = () => {
    ctx.beginPath();
    // Rounded anatomical athletic V-taper silhouette
    ctx.moveTo(-shW * 0.52, topY - 0.5 * s);
    ctx.quadraticCurveTo(0, topY - 1.4 * s, shW * 0.52, topY - 0.5 * s);
    ctx.quadraticCurveTo(shW * 1.02, topY + 0.8 * s, shW * 0.98, topY + 4.4 * s);
    ctx.quadraticCurveTo(shW * 0.88, midY, waistW, botY - 1.2 * s);
    ctx.quadraticCurveTo(waistW * 0.88, botY + 0.5 * s, 0, botY + 0.8 * s);
    ctx.quadraticCurveTo(-waistW * 0.88, botY + 0.5 * s, -waistW, botY - 1.2 * s);
    ctx.quadraticCurveTo(-shW * 0.88, midY, -shW * 0.98, topY + 4.4 * s);
    ctx.quadraticCurveTo(-shW * 1.02, topY + 0.8 * s, -shW * 0.52, topY - 0.5 * s);
    ctx.closePath();
  };

  ctx.save();
  traceTorsoPath();

  // Base vertical + directional cloth lighting gradient
  const bodyGrad = ctx.createLinearGradient(-shW, topY, shW, botY);
  bodyGrad.addColorStop(0, dirSign > 0 ? kit.jerseyShade : kit.jerseyLight);
  bodyGrad.addColorStop(0.45, kit.jerseyBase);
  bodyGrad.addColorStop(1, dirSign > 0 ? kit.jerseyLight : kit.jerseyShade);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Clip authentic kit patterns & fabric shading cleanly inside torso
  ctx.save();
  ctx.clip();

  if (kit.pattern === 'vertical_stripes') {
    ctx.fillStyle = kit.patternColor;
    const stripeW = 3.1 * s;
    for (let x = -shW - stripeW; x <= shW + stripeW; x += stripeW * 2) {
      ctx.fillRect(x + twistOffset * 0.4, topY - 2 * s, stripeW, botY - topY + 4 * s);
    }
  } else if (kit.pattern === 'hoops') {
    ctx.fillStyle = kit.patternColor;
    const hoopH = 3.2 * s;
    for (let y = topY + 2.2 * s; y < botY; y += hoopH * 2) {
      ctx.fillRect(-shW * 1.2, y, shW * 2.4, hoopH);
    }
  } else if (kit.pattern === 'sash') {
    ctx.fillStyle = kit.patternColor;
    ctx.beginPath();
    ctx.moveTo(-shW * 0.95, topY - 1 * s);
    ctx.lineTo(-shW * 0.35, topY - 1 * s);
    ctx.lineTo(waistW * 1.15, botY + 1 * s);
    ctx.lineTo(waistW * 0.45, botY + 1 * s);
    ctx.closePath();
    ctx.fill();
  } else if (kit.pattern === 'halves') {
    ctx.fillStyle = kit.patternColor;
    ctx.fillRect(twistOffset * 0.3, topY - 2 * s, shW * 1.3, botY - topY + 4 * s);
  } else if (kit.pattern === 'chest_band') {
    ctx.fillStyle = kit.patternColor;
    ctx.fillRect(-shW * 1.2, topY + 4.4 * s, shW * 2.4, 4.1 * s);
    ctx.fillStyle = kit.trimColor;
    ctx.fillRect(-shW * 1.2, topY + 4.1 * s, shW * 2.4, 0.65 * s);
    ctx.fillRect(-shW * 1.2, topY + 8.3 * s, shW * 2.4, 0.65 * s);
  } else if (kit.pattern === 'chevron') {
    ctx.fillStyle = kit.patternColor;
    ctx.beginPath();
    ctx.moveTo(-shW * 1.1, topY + 2.5 * s);
    ctx.lineTo(0, topY + 8.2 * s);
    ctx.lineTo(shW * 1.1, topY + 2.5 * s);
    ctx.lineTo(shW * 1.1, topY + 6.4 * s);
    ctx.lineTo(0, topY + 11.8 * s);
    ctx.lineTo(-shW * 1.1, topY + 6.4 * s);
    ctx.closePath();
    ctx.fill();
  } else if (kit.pattern === 'raglan') {
    ctx.fillStyle = kit.patternColor;
    ctx.beginPath();
    ctx.moveTo(-shW * 1.1, topY - 1 * s);
    ctx.lineTo(-shW * 0.38, topY - 1 * s);
    ctx.lineTo(-shW * 0.82, topY + 6.5 * s);
    ctx.lineTo(-shW * 1.1, topY + 6.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(shW * 1.1, topY - 1 * s);
    ctx.lineTo(shW * 0.38, topY - 1 * s);
    ctx.lineTo(shW * 0.82, topY + 6.5 * s);
    ctx.lineTo(shW * 1.1, topY + 6.5 * s);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle anatomical chest/rib fabric shading & hem crease (gives authentic 3D cloth volume)
  const shadeSide = dirSign > 0 ? -1 : 1;
  const sideGrad = ctx.createLinearGradient(
    shadeSide * shW,
    topY,
    -shadeSide * shW * 0.2,
    topY
  );
  sideGrad.addColorStop(0, 'rgba(6, 12, 24, 0.32)');
  sideGrad.addColorStop(0.55, 'rgba(6, 12, 24, 0.08)');
  sideGrad.addColorStop(1, 'rgba(255, 255, 255, 0.09)');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(-shW * 1.2, topY - 2 * s, shW * 2.4, botY - topY + 4 * s);

  if (highDetail) {
    // Subtle shoulder specular & lower waist jersey fold crease
    ctx.fillStyle = ultraDetail ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.ellipse(dirSign * 2.4 * s, topY + 2.8 * s, 4.6 * s, 1.7 * s, dirSign * 0.15, 0, Math.PI * 2);
    ctx.fill();

    if (ultraDetail) {
      // Crisp directional sunlit rim-light highlight along jersey edge
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.lineWidth = Math.max(0.85, 1.15 * s);
      ctx.beginPath();
      ctx.moveTo(dirSign * shW * 0.56, topY + 0.6 * s);
      ctx.quadraticCurveTo(dirSign * shW * 0.94, topY + 3.2 * s, dirSign * waistW * 0.92, botY - 2.4 * s);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(8, 14, 26, 0.20)';
    ctx.lineWidth = Math.max(0.8, 1.0 * s);
    ctx.beginPath();
    ctx.moveTo(-waistW * 0.72, botY - 2.6 * s);
    ctx.quadraticCurveTo(0, botY - 1.6 * s, waistW * 0.72, botY - 2.7 * s);
    ctx.stroke();

    // Subtle padded GK shoulder & rib panels for authentic pro goalkeeper silhouette
    if (isGk) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.15)';
      ctx.beginPath();
      ctx.roundRect(-shW * 0.94, topY + 1.1 * s, shW * 0.42, 4.6 * s, 1.4 * s);
      ctx.roundRect(shW * 0.52, topY + 1.1 * s, shW * 0.42, 4.6 * s, 1.4 * s);
      ctx.fill();
      ctx.strokeStyle = kit.trimColor;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = Math.max(0.75, 0.95 * s);
      ctx.beginPath();
      ctx.moveTo(-shW * 0.88, topY + 5.8 * s);
      ctx.lineTo(-waistW * 0.84, botY - 2.2 * s);
      ctx.moveTo(shW * 0.88, topY + 5.8 * s);
      ctx.lineTo(waistW * 0.84, botY - 2.2 * s);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // Tailored Jersey Collar
  if (kit.collarStyle === 'v_neck' || kit.collarStyle === 'split_v') {
    ctx.fillStyle = kit.trimColor;
    ctx.beginPath();
    ctx.moveTo(-4.1 * s, topY - 0.6 * s);
    ctx.lineTo(0, topY + 3.4 * s);
    ctx.lineTo(4.1 * s, topY - 0.6 * s);
    ctx.lineTo(2.7 * s, topY - 0.8 * s);
    ctx.lineTo(0, topY + 1.8 * s);
    ctx.lineTo(-2.7 * s, topY - 0.8 * s);
    ctx.closePath();
    ctx.fill();
  } else if (kit.collarStyle === 'polo') {
    ctx.fillStyle = kit.trimColor;
    ctx.beginPath();
    ctx.moveTo(-4.4 * s, topY - 0.4 * s);
    ctx.lineTo(-1.3 * s, topY + 2.7 * s);
    ctx.lineTo(0, topY + 1.1 * s);
    ctx.lineTo(1.3 * s, topY + 2.7 * s);
    ctx.lineTo(4.4 * s, topY - 0.4 * s);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = kit.trimColor;
    ctx.lineWidth = Math.max(1.3, 1.85 * s);
    ctx.beginPath();
    ctx.arc(0, topY - 0.9 * s, 3.6 * s, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  // Crisp miniature club crest on upper chest
  if (highDetail) {
    const crestX = dirSign * 4.0 * s + twistOffset * 0.25;
    const crestY = topY + 4.3 * s;
    ctx.fillStyle = kit.crestPrimary;
    ctx.strokeStyle = kit.crestAccent;
    ctx.lineWidth = Math.max(0.65, 0.8 * s);
    ctx.beginPath();
    ctx.moveTo(crestX, crestY - 1.55 * s);
    ctx.lineTo(crestX + 1.35 * s, crestY - 0.9 * s);
    ctx.lineTo(crestX + 1.05 * s, crestY + 0.95 * s);
    ctx.lineTo(crestX, crestY + 1.7 * s);
    ctx.lineTo(crestX - 1.05 * s, crestY + 0.95 * s);
    ctx.lineTo(crestX - 1.35 * s, crestY - 0.9 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore(); // release torso clip

  // Crisp silhouette border
  traceTorsoPath();
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.stroke();

  // Squad number (legible with subtle contrast backing so it pops on stripes & light kits)
  const numSize = Math.max(7, 8.6 * s);
  ctx.font = `800 ${numSize}px "Barlow Condensed", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const numX = twistOffset * 0.35 + (mirrorNumber ? -0.4 * s : 0.4 * s);
  const numY = -27.6 * s + breathOffset * 0.5 * s;

  ctx.save();
  if (mirrorNumber) {
    ctx.scale(-1, 1);
  }
  ctx.lineWidth = Math.max(1.4, 2.0 * s);
  ctx.strokeStyle = kit.numberOutline;
  ctx.strokeText(String(number), mirrorNumber ? -numX : numX, numY);
  ctx.fillStyle = kit.numberColor;
  ctx.fillText(String(number), mirrorNumber ? -numX : numX, numY);
  ctx.restore();

  ctx.restore();
}

function drawHeadAndFace(
  ctx: CanvasRenderingContext2D,
  headX: number,
  headY: number,
  dirSign: number,
  s: number,
  app: PlayerAppearanceProfile,
  isCelebrating: boolean,
  highDetail: boolean
): void {
  const outline = 'rgba(10, 18, 16, 0.48)';
  const lw = Math.max(0.75, 0.92 * s);

  // 1. Anatomical Neck & Collarbone Shadow
  const neckW = 2.65 * s;
  ctx.fillStyle = app.skinShadow;
  ctx.strokeStyle = outline;
  ctx.lineWidth = Math.max(0.8, 0.95 * s);
  ctx.beginPath();
  ctx.roundRect(headX - neckW * 0.5 - dirSign * 0.35 * s, headY + 3.4 * s, neckW, 4.4 * s, 1.0 * s);
  ctx.fill();
  ctx.stroke();

  // 2. Shaped Head Proportions per faceShape (natural athletic head, not oversized cartoon balloon)
  let rx = 5.45 * s;
  let ry = 6.15 * s;
  let jawTaper = 0.84;
  if (app.faceShape === 'square') {
    rx = 5.65 * s;
    ry = 5.95 * s;
    jawTaper = 0.95;
  } else if (app.faceShape === 'angular') {
    rx = 5.3 * s;
    ry = 6.35 * s;
    jawTaper = 0.78;
  } else if (app.faceShape === 'round') {
    rx = 5.7 * s;
    ry = 5.85 * s;
    jawTaper = 0.92;
  } else if (app.faceShape === 'long') {
    rx = 5.15 * s;
    ry = 6.5 * s;
    jawTaper = 0.82;
  }

  ctx.save();
  ctx.translate(headX, headY);

  // Trailing ear
  ctx.fillStyle = app.skinShadow;
  ctx.strokeStyle = outline;
  ctx.lineWidth = Math.max(0.75, 0.9 * s);
  ctx.beginPath();
  ctx.ellipse(-dirSign * (rx * 0.9), 0.35 * s, 1.25 * s, 1.75 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Modeled head & jawline silhouette
  const traceHead = () => {
    ctx.beginPath();
    ctx.moveTo(0, -ry);
    ctx.bezierCurveTo(rx * 1.05, -ry * 0.95, rx * 1.06, ry * 0.15, rx * jawTaper, ry * 0.65);
    ctx.quadraticCurveTo(dirSign * 0.5 * s, ry * 1.04, -rx * jawTaper, ry * 0.65);
    ctx.bezierCurveTo(-rx * 1.06, ry * 0.15, -rx * 1.05, -ry * 0.95, 0, -ry);
    ctx.closePath();
  };

  // Natural 3-tone skin lighting gradient (lit cheekbone/forehead -> warm midtone -> soft jaw shade)
  const skinGrad = ctx.createRadialGradient(
    dirSign * rx * 0.28,
    -ry * 0.28,
    rx * 0.12,
    0,
    0,
    ry * 1.22
  );
  skinGrad.addColorStop(0, app.skinLight);
  skinGrad.addColorStop(0.58, app.skinBase);
  skinGrad.addColorStop(1, app.skinShadow);

  traceHead();
  ctx.fillStyle = skinGrad;
  ctx.fill();

  // Clip facial features & facial hair inside head silhouette
  ctx.save();
  ctx.clip();

  // Facial hair (rendered softly over lower jaw & chin)
  if (app.facialHair !== 'none') {
    if (app.facialHair === 'stubble') {
      ctx.fillStyle = 'rgba(20, 18, 18, 0.22)';
      ctx.beginPath();
      ctx.ellipse(dirSign * 0.8 * s, ry * 0.56, rx * 0.85, ry * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (app.facialHair === 'short_beard') {
      ctx.fillStyle = app.hairShadow;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.65, ry * 0.18);
      ctx.quadraticCurveTo(dirSign * 0.6 * s, ry * 0.36, rx * 0.88, ry * 0.2);
      ctx.lineTo(rx * 0.95, ry * 1.08);
      ctx.lineTo(-rx * 0.95, ry * 1.08);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (app.facialHair === 'full_beard') {
      ctx.fillStyle = app.hairBase;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.82, ry * 0.08);
      ctx.quadraticCurveTo(dirSign * 0.8 * s, ry * 0.32, rx * 0.96, ry * 0.1);
      ctx.lineTo(rx * 1.0, ry * 1.15);
      ctx.lineTo(-rx * 1.0, ry * 1.15);
      ctx.closePath();
      ctx.fill();
    } else if (app.facialHair === 'goatee') {
      ctx.fillStyle = app.hairShadow;
      ctx.globalAlpha = 0.82;
      ctx.beginPath();
      ctx.ellipse(dirSign * 1.55 * s, ry * 0.68, 1.9 * s, 1.85 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // Distinct facial features (eyes, eyebrows, nose shadow, mouth expression)
  if (highDetail || s >= 0.72) {
    const faceOffset = dirSign * 1.55 * s;
    const eyeY = -0.35 * s;
    const nearEyeX = faceOffset + dirSign * 1.55 * s;
    const farEyeX = faceOffset - dirSign * 1.55 * s;

    // Eyebrows
    ctx.strokeStyle = app.hairShadow;
    ctx.lineWidth = Math.max(0.75, 0.95 * app.browThickness * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(farEyeX - 0.9 * s, eyeY - 1.35 * s);
    ctx.lineTo(farEyeX + 0.9 * s, eyeY - 1.45 * s);
    ctx.moveTo(nearEyeX - 0.85 * s, eyeY - 1.45 * s);
    ctx.lineTo(nearEyeX + 0.95 * s, eyeY - 1.25 * s);
    ctx.stroke();

    // Eyes (subtle sclera + dark iris when close/high detail)
    if (highDetail) {
      ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
      ctx.beginPath();
      ctx.ellipse(farEyeX, eyeY, 0.95 * s, 0.65 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(nearEyeX, eyeY, 0.95 * s, 0.65 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = app.eyeColor;
    ctx.beginPath();
    ctx.arc(farEyeX + dirSign * 0.2 * s, eyeY, 0.56 * s, 0, Math.PI * 2);
    ctx.arc(nearEyeX + dirSign * 0.2 * s, eyeY, 0.56 * s, 0, Math.PI * 2);
    ctx.fill();

    // Subtle nose bridge shadow
    ctx.strokeStyle = app.skinShadow;
    ctx.lineWidth = Math.max(0.65, 0.8 * s);
    ctx.beginPath();
    ctx.moveTo(faceOffset + dirSign * 0.25 * s, eyeY + 0.35 * s);
    ctx.lineTo(faceOffset + dirSign * 0.65 * s, eyeY + 1.75 * s);
    ctx.stroke();

    // Natural mouth (composed determination in play, joyful cheer on goal celebration!)
    const mouthY = 2.65 * s;
    if (isCelebrating) {
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.ellipse(faceOffset + dirSign * 0.2 * s, mouthY, 1.35 * s, 0.9 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(faceOffset - 0.7 * s + dirSign * 0.2 * s, mouthY - 0.65 * s, 1.4 * s, 0.45 * s);
    } else {
      ctx.strokeStyle = 'rgba(65, 32, 24, 0.56)';
      ctx.lineWidth = Math.max(0.7, 0.85 * s);
      ctx.beginPath();
      ctx.moveTo(faceOffset - 0.95 * s, mouthY);
      ctx.quadraticCurveTo(faceOffset + dirSign * 0.2 * s, mouthY + 0.3 * s, faceOffset + 1.1 * s, mouthY);
      ctx.stroke();
    }
  }

  ctx.restore(); // release head clip

  // Subtle overhead stadium rim highlight along crown/cheek for natural broadcast separation
  if (highDetail) {
    ctx.strokeStyle = 'rgba(255, 252, 240, 0.22)';
    ctx.lineWidth = Math.max(0.7, 0.95 * s);
    ctx.beginPath();
    ctx.arc(0, -0.3 * s, rx * 0.92, Math.PI * 1.15, Math.PI * 1.82);
    ctx.stroke();
  }

  // Crisp subtle head outline
  traceHead();
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.stroke();

  // 3. Layered Volumetric Hairstyles (10 distinct authentic footballer haircuts)
  drawPlayerHairstyle(ctx, rx, ry, dirSign, s, app, highDetail);

  ctx.restore();
}

function drawPlayerHairstyle(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  dirSign: number,
  s: number,
  app: PlayerAppearanceProfile,
  highDetail: boolean
): void {
  const hairGrad = ctx.createLinearGradient(-rx, -ry * 1.25, rx, 0);
  hairGrad.addColorStop(0, app.hairShadow);
  hairGrad.addColorStop(0.55, app.hairBase);
  hairGrad.addColorStop(1, app.hairHighlight);

  ctx.fillStyle = hairGrad;
  ctx.strokeStyle = 'rgba(10, 14, 24, 0.72)';
  ctx.lineWidth = Math.max(0.7, 0.9 * s);

  switch (app.hairstyle) {
    case 'buzz': {
      ctx.globalAlpha = 0.82;
      ctx.beginPath();
      ctx.arc(-dirSign * 0.25 * s, -ry * 0.22, rx * 0.97, Math.PI * 0.98, Math.PI * 2.02);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }
    case 'afro': {
      ctx.beginPath();
      ctx.arc(-dirSign * 0.3 * s, -ry * 0.48, rx * 1.24, Math.PI * 0.84, Math.PI * 2.16);
      ctx.quadraticCurveTo(rx * 0.9, -ry * 0.35, -rx * 0.9, -ry * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (highDetail) {
        ctx.fillStyle = app.hairHighlight;
        ctx.globalAlpha = 0.32;
        ctx.beginPath();
        ctx.arc(dirSign * 1.2 * s, -ry * 0.85, rx * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      break;
    }
    case 'curly_top': {
      // Tapered sides + volumetric curls on top
      ctx.beginPath();
      ctx.arc(-dirSign * 0.35 * s, -ry * 0.25, rx * 0.98, Math.PI * 0.95, Math.PI * 2.04);
      ctx.closePath();
      ctx.fill();
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.arc(i * 1.85 * s, -ry * 0.82 - (i % 2 === 0 ? 0.55 : 0.1) * s, 2.05 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'braids': {
      // Top cap + trailing braids/locs behind head
      ctx.beginPath();
      ctx.arc(-dirSign * 0.35 * s, -ry * 0.32, rx * 1.02, Math.PI * 0.9, Math.PI * 2.08);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = app.hairShadow;
      ctx.lineWidth = Math.max(1.3, 1.7 * s);
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const bx = -dirSign * (rx * 0.62 + i * 0.95 * s);
        const by = -ry * 0.15 + i * 1.15 * s;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx - dirSign * 1.6 * s, by + 3.4 * s, bx - dirSign * 0.9 * s, by + 5.8 * s);
        ctx.stroke();
      }
      break;
    }
    case 'headband_long': {
      // Flowing athletic hair + sports headband
      ctx.beginPath();
      ctx.moveTo(-dirSign * rx * 1.05, -ry * 0.1);
      ctx.quadraticCurveTo(-dirSign * rx * 1.32, ry * 0.45, -dirSign * rx * 0.85, ry * 0.72);
      ctx.lineTo(-dirSign * rx * 0.55, ry * 0.15);
      ctx.arc(0, -ry * 0.3, rx * 1.04, Math.PI * 0.94, Math.PI * 2.06);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Headband ribbon across forehead
      ctx.strokeStyle = app.headbandColor;
      ctx.lineWidth = Math.max(1.2, 1.55 * s);
      ctx.beginPath();
      ctx.moveTo(-rx * 0.92, -ry * 0.38);
      ctx.quadraticCurveTo(0, -ry * 0.56, rx * 0.92, -ry * 0.38);
      ctx.stroke();
      break;
    }
    case 'slick_back': {
      ctx.beginPath();
      ctx.moveTo(-rx * 0.98, -ry * 0.18);
      ctx.quadraticCurveTo(-dirSign * rx * 1.12, -ry * 1.18, dirSign * rx * 0.55, -ry * 1.06);
      ctx.quadraticCurveTo(rx * 1.02, -ry * 0.78, rx * 0.94, -ry * 0.22);
      ctx.quadraticCurveTo(0, -ry * 0.52, -rx * 0.98, -ry * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'side_part': {
      ctx.beginPath();
      ctx.arc(-dirSign * 0.25 * s, -ry * 0.36, rx * 1.03, Math.PI * 0.9, Math.PI * 2.08);
      ctx.quadraticCurveTo(dirSign * rx * 0.45, -ry * 0.26, -rx * 0.95, -ry * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (highDetail) {
        ctx.strokeStyle = app.skinBase;
        ctx.lineWidth = Math.max(0.65, 0.75 * s);
        ctx.beginPath();
        ctx.moveTo(-dirSign * 1.9 * s, -ry * 0.85);
        ctx.lineTo(-dirSign * 1.2 * s, -ry * 0.46);
        ctx.stroke();
      }
      break;
    }
    case 'textured_crop': {
      ctx.beginPath();
      ctx.arc(-dirSign * 0.2 * s, -ry * 0.38, rx * 1.04, Math.PI * 0.94, Math.PI * 2.06);
      ctx.lineTo(dirSign * rx * 0.92, -ry * 0.26);
      ctx.lineTo(dirSign * rx * 0.35, -ry * 0.42);
      ctx.lineTo(-dirSign * rx * 0.25, -ry * 0.26);
      ctx.lineTo(-dirSign * rx * 0.94, -ry * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'mature_trim': {
      ctx.beginPath();
      ctx.arc(-dirSign * 0.45 * s, -ry * 0.34, rx * 0.94, Math.PI * 0.94, Math.PI * 1.98);
      ctx.quadraticCurveTo(0, -ry * 0.62, -rx * 0.92, -ry * 0.22);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'short_fade':
    default: {
      // Clean modern fade: faded temples + crisp fuller crown
      ctx.beginPath();
      ctx.arc(-dirSign * 0.25 * s, -ry * 0.42, rx * 1.02, Math.PI * 0.92, Math.PI * 2.08);
      ctx.quadraticCurveTo(0, -ry * 0.45, -rx * 0.96, -ry * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
  }

  // Subtle top specular hair sheen
  if (highDetail && app.hairstyle !== 'buzz' && app.hairstyle !== 'afro') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = Math.max(0.8, 1.05 * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -ry * 0.42, rx * 0.72, Math.PI * 1.22, Math.PI * 1.72);
    ctx.stroke();
  }
}

export function drawIllustratedPlayer(
  ctx: CanvasRenderingContext2D,
  p: Player,
  state: MatchState,
  vp: ViewportSize,
  graphics: GraphicsSettings,
  stadium: StadiumVisualProfile
): void {
  if (p.sentOff) return;
  const cam = state.camera;
  const pt = worldToScreen(p.x, p.y, 0, cam, vp);

  // Frustum cull well-outside-viewport players for Android GPU/CPU efficiency
  if (pt.x < -90 || pt.x > vp.width + 90 || pt.y < -80 || pt.y > vp.height + 120) {
    return;
  }

  const app = getPlayerAppearanceProfile(p);
  const s = pt.scale * 1.12 * app.heightScale;
  const ultraDetail = graphics.textureQuality === 'ultra';
  const highDetail = graphics.textureQuality === 'high' || ultraDetail;
  const medDetail = graphics.textureQuality !== 'low';

  const speed = Math.hypot(p.vx, p.vy);
  const animTier = Math.max(0, Math.min(1, p.animSpeed));
  const strideAmp = 0.22 + animTier * 0.78;
  const stride = speed > 10 ? Math.sin(p.runCycle) * strideAmp : 0;
  const strideCos = speed > 10 ? Math.cos(p.runCycle) * strideAmp : 0;
  const faceRight = Math.cos(p.facing) >= 0;
  const dirSign = faceRight ? 1 : -1;

  const isGk = p.role === 'GK';
  const rawKit = state.teams?.[p.team] ?? TEAM_META[p.team];
  const oppKit = state.teams?.[p.team === 'blue' ? 'red' : 'blue'];
  const kit = resolveTeamKitDesign(rawKit, p.team, isGk, oppKit);

  ctx.save();
  ctx.translate(pt.x, pt.y);

  const celPose =
    state.phase === 'GOAL_CELEBRATION' || state.phase === 'GOAL_REPLAY' ? p.celebrationPose : null;
  const isScorerCel = celPose === 'scorer' && Boolean(state.activeCelebration);
  const scorerPose: EvaluatedCelebrationPose | null =
    isScorerCel && state.activeCelebration
      ? evaluateScorerCelebrationPose({
          celebrationId: state.activeCelebration.celebrationId,
          elapsed: state.activeCelebration.elapsed,
          duration: state.activeCelebration.duration,
          dirSign: dirSign >= 0 ? 1 : -1,
          time: state.time,
          playerNumber: p.number,
        })
      : null;

  const isHuddleCelebrate = celPose === 'huddle_celebrate';
  const isGkCelebrate = celPose === 'gk_celebrate';
  const isGkSlump = celPose === 'gk_slump';
  const isSlumped = celPose === 'slump' || isGkSlump;
  const huddleBounce = isHuddleCelebrate
    ? Math.abs(Math.sin(state.time * 9.5 + p.number * 1.3)) * 5.2
    : 0;
  const gkBounce = isGkCelebrate
    ? Math.abs(Math.sin(state.time * 8.2 + p.number)) * 3.8
    : 0;
  const isAnyCelebrating = Boolean(scorerPose || isHuddleCelebrate || isGkCelebrate || celPose === 'arms_up');

  // 1. Cohesive Directional Cast Shadow + Ambient Occlusion Ground Contact Shadow
  if (graphics.shadowQuality !== 'off') {
    const baseShadowW = p.isSlideTackling || p.diveTimer > 0 ? 22 * s : 13.8 * s;
    const shadowScaleX = scorerPose
      ? scorerPose.shadowScaleX
      : isHuddleCelebrate
        ? Math.max(0.75, 1 - huddleBounce * 0.03)
        : isGkSlump
          ? 1.16
          : 1;
    const shadowMul = scorerPose
      ? scorerPose.shadowOpacityMul
      : isHuddleCelebrate
        ? 1 - huddleBounce * 0.035
        : 1;

    // Directional elongated cast shadow aligned with stadium sun / floodlight vector
    if (
      graphics.shadowQuality === 'medium' ||
      graphics.shadowQuality === 'high' ||
      graphics.shadowQuality === 'ultra'
    ) {
      const castLen = 19 * s * stadium.shadowLengthScale * shadowMul;
      const castDx = stadium.shadowDirX * castLen;
      const castDy = stadium.shadowDirY * castLen;
      const castAngle = Math.atan2(castDy, castDx);
      const castAlpha = Math.max(0.08, Math.min(0.32, stadium.shadowOpacityBase * 0.62 * shadowMul));
      if (graphics.shadowQuality === 'ultra') {
        ctx.fillStyle = `rgba(4, 12, 6, ${(castAlpha * 0.34).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(
          castDx * 0.56,
          1.9 * s + castDy * 0.56,
          Math.max(baseShadowW * 1.12, Math.hypot(castDx, castDy) * 0.86),
          7.1 * s * shadowScaleX,
          castAngle,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      ctx.fillStyle = `rgba(6, 16, 8, ${castAlpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(
        castDx * 0.52,
        1.8 * s + castDy * 0.52,
        Math.max(baseShadowW * 0.9, Math.hypot(castDx, castDy) * 0.72),
        5.8 * s * shadowScaleX,
        castAngle,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // Soft dark ground-contact ambient occlusion directly beneath feet
    const aoAlpha = Math.max(0.16, Math.min(0.58, stadium.shadowOpacityBase * (graphics.shadowQuality === 'ultra' ? 1.16 : 1.08) * shadowMul));
    ctx.fillStyle = `rgba(5, 15, 6, ${aoAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, 1.5 * s, baseShadowW * shadowScaleX, 5.4 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ultra-only dynamic sprint turf wisp behind trailing cleat
  if (
    graphics.visualEffects === 'ultra' &&
    speed > 215 &&
    !p.isSlideTackling &&
    p.diveTimer <= 0 &&
    !scorerPose
  ) {
    const wispAlpha = Math.min(0.28, (speed - 215) / 280);
    ctx.fillStyle = `rgba(226, 238, 218, ${wispAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(-dirSign * 9 * s, 0.5 * s, 5.2 * s, 2.1 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp grounded impact ring right on turf when landing from SUIII leap
  if (scorerPose && scorerPose.specialVisual === 'suiii_impact' && scorerPose.specialVisualStrength > 0.05) {
    const k = scorerPose.specialVisualStrength;
    const ringR = (13 + (1 - k) * 18) * s;
    ctx.strokeStyle = `rgba(241, 245, 249, ${(k * 0.65).toFixed(3)})`;
    ctx.lineWidth = Math.max(1.2, 2.2 * s * k);
    ctx.beginPath();
    ctx.ellipse(0, 1.5 * s, ringR, ringR * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const skillProgress =
    p.skillTimer > 0 && p.skillDuration > 0 ? 1 - p.skillTimer / p.skillDuration : 0;

  // Ground-projected glowing skill motion swirl/arc right on the turf for instant readability
  if (p.skillTimer > 0 && p.skillType) {
    const fade = Math.sin(Math.min(1, skillProgress) * Math.PI);
    const skillColor =
      p.skillType === 'flip'
        ? '#38bdf8'
        : p.skillType === 'lift'
          ? '#4ade80'
          : p.skillType === 'stepover'
            ? '#facc15'
            : p.skillType === 'elastico'
              ? '#f472b6'
              : p.skillType === 'roulette'
                ? '#fb923c'
                : p.skillType === 'la_croqueta'
                  ? '#22d3ee'
                  : p.skillType === 'heel_flick'
                    ? '#a78bfa'
                    : '#f87171';
    ctx.save();
    ctx.globalAlpha = Math.max(0.15, fade * 0.85);
    ctx.strokeStyle = skillColor;
    ctx.lineWidth = Math.max(1.8, 3.0 * s);
    ctx.lineCap = 'round';

    if (p.skillType === 'roulette') {
      // Sweeping 360° spin halo around the feet
      const startA = skillProgress * Math.PI * 2 * p.skillSide;
      ctx.beginPath();
      ctx.ellipse(0, 1.5 * s, 21 * s, 9.2 * s, 0, startA, startA + Math.PI * 1.45);
      ctx.stroke();
      ctx.globalAlpha *= 0.45;
      ctx.beginPath();
      ctx.ellipse(0, 1.5 * s, 15 * s, 6.4 * s, 0, startA + Math.PI, startA + Math.PI * 2.2);
      ctx.stroke();
    } else if (p.skillType === 'la_croqueta') {
      // Crisp lateral glide chevron streaks
      const shift = (p.skillSide || 1) * (skillProgress - 0.35) * 18 * s;
      ctx.beginPath();
      ctx.moveTo(shift - 14 * s, 3 * s);
      ctx.lineTo(shift + 12 * s, 3 * s);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(shift - 9 * s, -2 * s);
      ctx.lineTo(shift + 9 * s, -2 * s);
      ctx.stroke();
    } else if (p.skillType === 'stepover') {
      // Double figure-eight scissor flash beneath the ball
      const wave = Math.sin(skillProgress * Math.PI * 4) * 12 * s;
      ctx.beginPath();
      ctx.ellipse(wave * 0.45, 2 * s, 18 * s, 6.8 * s, 0, 0, Math.PI * 1.25);
      ctx.stroke();
    } else {
      // Directional burst arc under player
      const arcR = (14 + skillProgress * 12) * s;
      ctx.beginPath();
      ctx.ellipse(0, 1.5 * s, arcR, arcR * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  let skillJump = 0;
  let skillLegExtra = 0;
  let skillBackLegExtra = 0;
  const sp = state.setPiece;
  const isSetPieceTaker = Boolean(sp && sp.takerId === p.id);
  const isThrowInOverheadHold = Boolean(
    sp &&
      sp.type === 'THROW_IN' &&
      sp.takerId === p.id &&
      (sp.stage === 'aiming' || sp.stage === 'executing')
  );
  const isThrowInWindup = Boolean(sp && sp.type === 'THROW_IN' && sp.takerId === p.id && sp.stage === 'executing');
  const isThrowingIn = (p.kickStyle === 'throw_in' && p.kickAnim > 0) || isThrowInOverheadHold;
  const isPickingUpOrPlacing = p.pickupAnim > 0;
  const pickupFrac = isPickingUpOrPlacing ? Math.sin(Math.min(1, p.pickupAnim / 0.42) * Math.PI) : 0;
  const isPoisedSetPiece = Boolean(
    isSetPieceTaker && sp && sp.type !== 'THROW_IN' && sp.stage === 'aiming' && speed < 22
  );
  const isWallDefender = Boolean(
    sp &&
      sp.type === 'FREE_KICK' &&
      p.team !== sp.team &&
      p.role !== 'GK' &&
      Math.hypot(p.x - p.targetX, p.y - p.targetY) < 22 &&
      Math.hypot(p.x - sp.spotX, p.y - sp.spotY) < 310 &&
      speed < 25
  );
  const isGkThrow = p.kickStyle === 'throw' && p.kickAnim > 0;

  const isStandingTackle = (p.standingTackleAnim ?? 0) > 0;
  const standingTackleFrac = isStandingTackle
    ? Math.sin(Math.min(1, (p.standingTackleAnim ?? 0) / 0.28) * Math.PI)
    : 0;
  const standingTackleSign =
    isStandingTackle && Math.abs(p.standingTackleDirX ?? 0) > 0.15
      ? Math.sign(p.standingTackleDirX ?? dirSign)
      : dirSign;
  const isDribbleTouch = (p.dribbleTouchTimer ?? 0) > 0 && state.ball.ownerId === p.id;
  const dribbleTouchFrac = isDribbleTouch
    ? Math.sin(Math.min(1, (p.dribbleTouchTimer ?? 0) / 0.16) * Math.PI)
    : 0;
  const bumpFrac =
    (p.bumpTimer ?? 0) > 0 ? Math.sin(Math.min(1, (p.bumpTimer ?? 0) / 0.24) * Math.PI) : 0;
  const bumpRecoilSign = p.bumpDirX ? Math.sign(p.bumpDirX) : -dirSign;
  const gkSaveStyle = isGk ? (p.gkSaveStyle ?? 'none') : 'none';
  const gkDiveHeight = isGk ? Math.max(0, Math.min(1, p.gkDiveHeight ?? 0.5)) : 0.5;
  const isGkHighDive = isGk && p.diveTimer > 0 && (gkSaveStyle === 'high_dive' || gkDiveHeight >= 0.45);
  const isGkLowDive = isGk && p.diveTimer > 0 && !isGkHighDive;
  const isGkPunch = isGk && (p.gkPunchAnim ?? 0) > 0;
  const gkPunchFrac = isGkPunch ? Math.sin(Math.min(1, (p.gkPunchAnim ?? 0) / 0.36) * Math.PI) : 0;
  const gkGetUpTimer = isGk ? Math.max(p.gkGetUpTimer ?? 0, p.diveRecoveryTimer) : p.diveRecoveryTimer;
  const isGkOneOnOne =
    isGk &&
    !scorerPose &&
    p.diveTimer <= 0 &&
    gkGetUpTimer <= 0 &&
    gkSaveStyle === 'one_on_one' &&
    state.ball.ownerId !== p.id;
  const isGkReadyStance =
    isGk &&
    !scorerPose &&
    p.diveTimer <= 0 &&
    gkGetUpTimer <= 0 &&
    !isGkPunch &&
    p.kickAnim <= 0 &&
    state.ball.ownerId !== p.id &&
    speed < 145;
  const gkShuffleWave = isGkReadyStance ? Math.sin((p.gkLateralStep ?? 0) * 2.4) : 0;
  const isGkDistributing = isGk && ((p.gkDistributionAnim ?? 0) > 0 || isGkThrow);

  // Normalized 0 -> 1 kick phase (0..0.28 windup backswing, 0.28..0.52 explosive strike, 0.52..1.0 follow-through)
  const kickDur = Math.max(0.22, p.kickDuration ?? (p.kickStyle === 'shoot' || p.kickStyle === 'clear' ? 0.36 : 0.28));
  const kickProgress = p.kickAnim > 0 ? Math.max(0, Math.min(1, 1 - p.kickAnim / kickDur)) : 0;
  let kickSwingSigned = 0;
  let kickTorsoLean = 0;
  let kickArmCounter = 0;
  if (p.kickAnim > 0 && p.kickStyle !== 'throw' && p.kickStyle !== 'throw_in') {
    const style = p.kickStyle ?? 'pass';
    if (style === 'shoot' || style === 'clear') {
      // Full athletic backswing -> explosive whip -> high follow-through
      if (kickProgress < 0.28) {
        const w = kickProgress / 0.28;
        kickSwingSigned = -Math.sin(w * Math.PI * 0.5) * 0.62;
        kickTorsoLean = 0.08 * w;
      } else if (kickProgress < 0.54) {
        const sProg = (kickProgress - 0.28) / 0.26;
        kickSwingSigned = -0.62 + sProg * 1.72;
        kickTorsoLean = 0.08 - sProg * 0.26;
      } else {
        const fProg = (kickProgress - 0.54) / 0.46;
        kickSwingSigned = 1.1 * Math.cos(fProg * Math.PI * 0.5);
        kickTorsoLean = -0.18 * (1 - fProg);
      }
      kickArmCounter = kickSwingSigned * 1.1;
    } else if (style === 'cross' || style === 'lob') {
      // Angled lofted swing with leaning plant hip & crisp whip follow-through
      if (kickProgress < 0.26) {
        const w = kickProgress / 0.26;
        kickSwingSigned = -w * 0.48;
        kickTorsoLean = -0.06 * w;
      } else {
        const f = (kickProgress - 0.26) / 0.74;
        kickSwingSigned = Math.sin(f * Math.PI) * 1.05 - (1 - f) * 0.25;
        kickTorsoLean = -0.16 * Math.sin(f * Math.PI);
      }
      kickArmCounter = kickSwingSigned * 0.85;
    } else {
      // Side-foot crisp pass: compact controlled backswing & accurate push-through
      const pWave = Math.sin(kickProgress * Math.PI);
      kickSwingSigned = kickProgress < 0.22 ? -0.26 * (kickProgress / 0.22) : pWave * 0.78;
      kickTorsoLean = 0.05 * pWave;
      kickArmCounter = kickSwingSigned * 0.48;
    }
  }

  if (scorerPose) {
    ctx.translate(0, (-scorerPose.jumpLift + scorerPose.bodyDropY) * s);
    if (scorerPose.bodyScaleX !== 1) {
      ctx.scale(scorerPose.bodyScaleX, 1);
    }
    ctx.rotate(scorerPose.bodyRotate);
  } else if (isHuddleCelebrate) {
    ctx.translate(0, -huddleBounce * s);
    ctx.rotate(-dirSign * 0.04);
  } else if (isGkCelebrate) {
    ctx.translate(0, -gkBounce * s);
  } else if (isGkSlump) {
    ctx.translate(0, 6.2 * s);
    ctx.rotate(dirSign * 0.14);
  } else if (celPose === 'slump') {
    ctx.translate(0, 1.4 * s);
    ctx.rotate(dirSign * 0.11);
  } else if (p.diveTimer > 0) {
    const diveProg = p.diveDuration > 0 ? 1 - p.diveTimer / p.diveDuration : 0.5;
    const diveSign = p.diveDirY !== 0 ? Math.sign(p.diveDirY) : 1;
    if (isGkLowDive) {
      // Low turf-skimming stretch dive along the grass
      const lowArc = Math.sin(diveProg * Math.PI) * 7.2 * s;
      ctx.translate(diveSign * 2.4 * s, -4.4 * s - lowArc);
      ctx.rotate(diveSign * (1.16 + Math.sin(diveProg * Math.PI) * 0.26));
    } else {
      // High acrobatic fingertip dive arching toward upper corner
      const highArc = Math.sin(diveProg * Math.PI) * (17.5 + gkDiveHeight * 6.5) * s;
      const jumpBoost = p.headerAnim > 0 ? Math.sin(Math.min(1, p.headerAnim / 0.38) * Math.PI) * 8 * s : 0;
      ctx.translate(0, -11.5 * s - highArc - jumpBoost);
      ctx.rotate(diveSign * (0.86 + Math.sin(diveProg * Math.PI) * 0.32));
    }
  } else if (gkGetUpTimer > 0) {
    // Realistic roll & knee-push get-up recovery (no instant snap upright)
    const recFrac = Math.min(1, gkGetUpTimer / 0.42);
    const diveSign = p.diveDirY !== 0 ? Math.sign(p.diveDirY) : dirSign;
    ctx.translate(0, (2.8 - 5.2 * recFrac) * s * recFrac);
    ctx.rotate(diveSign * (0.58 * recFrac * recFrac + 0.16 * recFrac));
  } else if (isGkPunch) {
    // Explosive vertical leap to punch aerial cross/corner clear
    ctx.translate(0, -gkPunchFrac * 18.5 * s);
    ctx.rotate(-dirSign * 0.14 * gkPunchFrac);
  } else if (p.tackleTimer > 0 && p.isSlideTackling) {
    const dirX = p.tackleDirX;
    const dirY = p.tackleDirY;
    const slideSign = Math.abs(dirX) >= 0.18 ? (dirX >= 0 ? 1 : -1) : dirSign;
    const horizFactor = Math.max(0.45, Math.abs(dirX));
    const slideProg = Math.max(0, Math.min(1, 1 - p.tackleTimer / 0.36));
    const slideEase = Math.sin(Math.min(1, slideProg * 1.35) * Math.PI * 0.5);
    ctx.translate(dirX * 9.0 * s * slideEase, (2.2 + dirY * 4.5) * s * slideEase);
    ctx.rotate((-slideSign * (0.76 + horizFactor * 0.34) + dirY * 0.22) * slideEase);
    skillLegExtra = slideSign * (10.5 + horizFactor * 3.2) * s * slideEase;
    skillBackLegExtra = -slideSign * 5.8 * s * slideEase;
  } else if (p.tackleRecoveryTimer > 0) {
    const recFrac = Math.min(1, p.tackleRecoveryTimer / 0.48);
    ctx.translate(0, 2.2 * s * recFrac);
    ctx.rotate(dirSign * 0.22 * recFrac);
  } else if (p.headerAnim > 0) {
    // Athletic jumping header: spring rise -> arch back -> snap head & chest forward on contact
    const hProg = Math.max(0, Math.min(1, 1 - p.headerAnim / 0.38));
    const headerLift = Math.sin(hProg * Math.PI) * 20 * s;
    const headSnap = hProg < 0.38 ? -0.18 * (hProg / 0.38) : -0.18 + 0.46 * ((hProg - 0.38) / 0.62);
    ctx.translate(0, -headerLift);
    ctx.rotate(dirSign * headSnap);
  } else if (isPickingUpOrPlacing) {
    ctx.translate(dirSign * 2.5 * s * pickupFrac, 4.2 * s * pickupFrac);
    ctx.rotate(dirSign * 0.44 * pickupFrac);
  } else if (isThrowInWindup && sp) {
    const windProg = Math.min(1, sp.stageTimer / 0.28);
    const arch = windProg < 0.5 ? -0.22 * (windProg / 0.5) : -0.22 + 0.48 * ((windProg - 0.5) / 0.5);
    ctx.rotate(dirSign * arch);
  } else if (p.skillTimer > 0 && p.skillType) {
    if (p.skillType === 'flip') {
      // Acrobatic Rainbow Flick: explosive tuck-hop + dramatic heel snap arc
      const arc = Math.sin(skillProgress * Math.PI);
      skillJump = arc * 17.5 * s;
      ctx.translate(dirSign * arc * 2.5 * s, -skillJump);
      ctx.rotate(dirSign * (skillProgress < 0.55 ? -0.22 * (skillProgress / 0.55) : -0.22 + 0.62 * ((skillProgress - 0.55) / 0.45)));
      skillBackLegExtra = -arc * 15 * s * dirSign;
      skillLegExtra = arc * 12 * s * dirSign;
    } else if (p.skillType === 'lift') {
      // Sombrero Chip: smooth knee-scoop lift + poised upright follow-through
      const arc = Math.sin(skillProgress * Math.PI);
      skillJump = arc * 10.5 * s;
      ctx.translate(0, -skillJump);
      ctx.rotate(-dirSign * arc * 0.2);
      skillLegExtra = arc * 16.5 * s * dirSign;
      skillBackLegExtra = -arc * 6.5 * s * dirSign;
    } else if (p.skillType === 'stepover') {
      // Double Stepover: sweeping alternating scissor fakes then sharp outside drop
      const feintWave = Math.sin(skillProgress * Math.PI * 4);
      const dropTilt = skillProgress < 0.52 ? feintWave * 0.26 : p.skillSide * 0.34;
      ctx.translate(feintWave * 3.8 * s, -Math.abs(feintWave) * 3.2 * s);
      ctx.rotate(dropTilt);
      skillLegExtra = feintWave * 14 * s;
      skillBackLegExtra = -feintWave * 12.5 * s;
    } else if (p.skillType === 'elastico') {
      // Elastico Whip: dramatic outer sell followed by electric snap-back cut
      const sway =
        skillProgress < 0.42
          ? p.skillSide * Math.sin((skillProgress / 0.42) * Math.PI * 0.5)
          : p.skillSide * (1 - 2.25 * ((skillProgress - 0.42) / 0.58));
      ctx.translate(sway * 5.8 * s, -Math.sin(skillProgress * Math.PI) * 5.2 * s);
      ctx.rotate(sway * 0.36);
      skillLegExtra = sway * 15 * s;
      skillBackLegExtra = -sway * 7 * s;
    } else if (p.skillType === 'roulette') {
      // Marseille Roulette: full 360-degree body spin (scaleX illusion + lean + trailing drag foot)
      const spinAngle = skillProgress * Math.PI * 2 * p.skillSide;
      const cosSpin = Math.cos(spinAngle);
      const safeScaleX = Math.max(0.28, Math.abs(cosSpin)) * (cosSpin < 0 ? -1 : 1);
      const hop = Math.sin(skillProgress * Math.PI) * 7.5 * s;
      ctx.translate(Math.sin(spinAngle) * 3.8 * s, -hop);
      ctx.scale(safeScaleX, 1);
      ctx.rotate(Math.sin(spinAngle) * 0.22);
      skillLegExtra = Math.sin(spinAngle) * 12 * s;
      skillBackLegExtra = -Math.sin(spinAngle) * 11 * s;
    } else if (p.skillType === 'la_croqueta') {
      // La Croqueta: low-center lateral double-touch glide with rapid alternating ankles
      const glide = Math.sin(skillProgress * Math.PI);
      const tap = Math.sin(skillProgress * Math.PI * 3);
      ctx.translate(p.skillSide * glide * 6.5 * s, 2.2 * s - glide * 5.0 * s);
      ctx.rotate(p.skillSide * glide * 0.28);
      skillLegExtra = tap * 12.5 * s;
      skillBackLegExtra = -tap * 11 * s;
    } else if (p.skillType === 'heel_flick') {
      // Backheel Flick: crisp forward lean + high reverse backheel snap
      const snap = Math.sin(skillProgress * Math.PI);
      skillJump = snap * 12 * s;
      ctx.translate(dirSign * snap * 3 * s, -skillJump);
      ctx.rotate(dirSign * snap * 0.36);
      skillBackLegExtra = -snap * 16.5 * s * dirSign;
      skillLegExtra = snap * 7.5 * s * dirSign;
    } else {
      // Rabona Feint: dramatic crossed-leg wrap + hip whip cut
      const wrap =
        skillProgress < 0.48
          ? Math.sin((skillProgress / 0.48) * Math.PI * 0.5)
          : Math.cos(((skillProgress - 0.48) / 0.52) * Math.PI * 0.5);
      const snapScaleX = 1 - wrap * 0.34;
      skillJump = Math.sin(skillProgress * Math.PI) * 8.5 * s;
      ctx.translate(-p.skillSide * wrap * 4.5 * s, -skillJump);
      ctx.scale(snapScaleX, 1);
      ctx.rotate(-p.skillSide * wrap * 0.42 + (skillProgress >= 0.48 ? p.skillSide * 0.28 : 0));
      skillLegExtra = -p.skillSide * wrap * 16 * s;
      skillBackLegExtra = p.skillSide * wrap * 13 * s;
    }
  } else if (isPoisedSetPiece) {
    ctx.translate(0, 1.4 * s);
    ctx.rotate(dirSign * 0.08);
    skillLegExtra = dirSign * 2.2 * s;
    skillBackLegExtra = -dirSign * 2.2 * s;
  } else {
    // Athletic forward lean + acceleration/braking pitch + turning bank + first-touch cushion + physical collision recoil
    const accelPitch = (p.accelLean ?? 0) * 0.095 * dirSign;
    const forwardLean = animTier * 0.15 * dirSign + accelPitch;
    const bankLean = p.turnLean * 0.14;
    const kickTorsoTilt = dirSign * kickTorsoLean;
    const standingLungeLean = standingTackleFrac * 0.28 * standingTackleSign;
    const bumpLean = bumpFrac * 0.2 * bumpRecoilSign;
    const recvCrouch = p.receiveAnim > 0 ? Math.sin(Math.min(1, p.receiveAnim / 0.28) * Math.PI) * 2.8 * s : 0;
    const gkReadyCrouch = isGkOneOnOne ? 4.4 * s : isGkReadyStance ? 2.6 * s : 0;
    const gkReadyTilt = isGkOneOnOne ? dirSign * 0.15 : isGkReadyStance ? dirSign * 0.08 : 0;
    const lungeDrop = standingTackleFrac * 3.1 * s;
    ctx.translate(
      bumpFrac * 2.2 * s * bumpRecoilSign + standingTackleFrac * 2.2 * s * standingTackleSign,
      recvCrouch + gkReadyCrouch + lungeDrop
    );
    ctx.rotate(forwardLean + bankLean + kickTorsoTilt + standingLungeLean + bumpLean + gkReadyTilt);
  }

  const suppressBob =
    Boolean(scorerPose?.suppressRunBob) ||
    isHuddleCelebrate ||
    isGkCelebrate ||
    isSlumped ||
    p.headerAnim > 0 ||
    isStandingTackle;
  const bob =
    speed > 14 && !p.isSlideTackling && !isPickingUpOrPlacing && !suppressBob
      ? Math.abs(Math.sin(p.runCycle)) * (1.0 + animTier * 1.85) * s
      : 0;
  ctx.translate(0, -bob);

  // Subtle natural breathing motion when idling + athletic torso counter-twist during sprint
  const breathOffset = speed < 15 && !scorerPose ? Math.sin(state.time * 2.6 + p.number) * 0.32 : 0;
  const twistOffset = !scorerPose && speed > 18 ? -stride * 1.45 * s : 0;

  const outline = 'rgba(10, 18, 16, 0.50)';
  const lw = Math.max(1.0, 1.3 * s);

  const legSwing = p.headerAnim > 0 ? 0 : stride * 8.6 * s;
  const kickScale =
    p.kickStyle === 'shoot' || p.kickStyle === 'clear'
      ? 12.8
      : p.kickStyle === 'cross' || p.kickStyle === 'lob'
        ? 11.2
        : p.kickStyle === 'throw_in' || p.kickStyle === 'throw'
          ? 2.0
          : 9.2;
  const kickBoost = kickSwingSigned * kickScale * s * dirSign;
  const dribbleBoost = dribbleTouchFrac * 4.2 * s * dirSign;
  const standingTackleReach = standingTackleFrac * 11.4 * s * standingTackleSign;
  // Plant-foot anchor pull during strong kick/lunge keeps supporting boot grounded (zero foot sliding)
  const plantAnchor =
    (Math.abs(kickSwingSigned) * -2.6 * dirSign + standingTackleFrac * -4.1 * standingTackleSign) * s;

  const drawDynamicRunLeg = (offsetX: number, swing: number, isFront: boolean) => {
    const hipX = offsetX;
    const hipY = -16.2 * s;
    const liftPhase = isFront ? Math.max(0, strideCos) : Math.max(0, -strideCos);
    const kneeDrive = (speed > 20 ? 1.9 : 0.4) * dirSign * s;
    const kneeX = hipX + swing * 0.62 + kneeDrive;
    const kneeY = -9.0 * s - liftPhase * 1.65 * s - Math.max(0, swing * dirSign * 0.14);
    const footX = hipX + swing;
    const footLift = liftPhase * (speed > 18 ? 2.4 : 0) * s + Math.max(0, (isFront ? swing : -swing) * dirSign * 0.22);
    const footY = -1.0 * s - Math.min(5.2 * s, footLift);
    drawAnatomicalLeg(
      ctx,
      hipX,
      hipY,
      kneeX,
      kneeY,
      footX,
      footY,
      dirSign,
      s,
      app,
      kit,
      !isFront,
      highDetail
    );
  };

  // 2. Articulated Legs (back leg -> front leg)
  if (scorerPose && scorerPose.legMode === 'knees_slide') {
    const k = scorerPose.kneelAmount;
    const drawSlideLeg = (offsetX: number, stagger: number, isBack: boolean) => {
      const hipX = offsetX;
      const hipY = -16.2 * s;
      const kneeX = hipX + dirSign * (3.6 + stagger) * s * k;
      const kneeY = (-9 - 2.6 * k) * s;
      const footX = kneeX - dirSign * (8.4 * k) * s;
      const footY = kneeY - 0.8 * s * k;
      drawAnatomicalLeg(ctx, hipX, hipY, kneeX, kneeY, footX, footY, -dirSign, s, app, kit, isBack, highDetail);
    };
    drawSlideLeg(-3.0 * s, -0.6, true);
    drawSlideLeg(3.0 * s, 0.8, false);
  } else if (scorerPose && scorerPose.legMode === 'jump_tuck') {
    drawAnatomicalLeg(ctx, -3.2 * s, -16.2 * s, -0.5 * s * dirSign, -9.8 * s, -5.8 * s * dirSign, -4.8 * s, dirSign, s, app, kit, true, highDetail);
    drawAnatomicalLeg(ctx, 3.2 * s, -16.2 * s, 6.2 * s * dirSign, -10.2 * s, 1.2 * s * dirSign, -5.2 * s, dirSign, s, app, kit, false, highDetail);
  } else if (scorerPose && (scorerPose.legMode === 'wide_stance' || scorerPose.legMode === 'planted')) {
    const spread = scorerPose.legMode === 'wide_stance' ? 1 + scorerPose.stanceSpread * 1.45 : 1 + scorerPose.stanceSpread * 0.55;
    drawAnatomicalLeg(ctx, -3.4 * s, -16.2 * s, -4.4 * spread * s, -8.8 * s, -5.2 * spread * s, -1 * s, -1, s, app, kit, true, highDetail);
    drawAnatomicalLeg(ctx, 3.4 * s, -16.2 * s, 4.4 * spread * s, -8.8 * s, 5.2 * spread * s, -1 * s, 1, s, app, kit, false, highDetail);
  } else if (isGkSlump) {
    drawAnatomicalLeg(ctx, -3.2 * s, -16.2 * s, -1.5 * s * dirSign, -7.2 * s, -8.2 * s * dirSign, -7.4 * s, -dirSign, s, app, kit, true, highDetail);
    drawAnatomicalLeg(ctx, 3.2 * s, -16.2 * s, 6.8 * s * dirSign, -11.2 * s, 6.5 * s * dirSign, -6.5 * s, dirSign, s, app, kit, false, highDetail);
  } else if (p.headerAnim > 0 && p.diveTimer <= 0) {
    // Athletic mid-air tucked jump legs during header (zero awkward kicking motion)
    drawAnatomicalLeg(ctx, -3.1 * s, -16.2 * s, -1.6 * s * dirSign, -9.8 * s, -5.8 * s * dirSign, -4.4 * s, dirSign, s, app, kit, true, highDetail);
    drawAnatomicalLeg(ctx, 3.1 * s, -16.2 * s, 5.2 * s * dirSign, -10.2 * s, 1.4 * s * dirSign, -4.6 * s, dirSign, s, app, kit, false, highDetail);
  } else if (isGkOneOnOne) {
    // Low smothering 1v1 goalkeeper spread (wide base + dropped knee to shut down near-post/nutmeg space)
    drawAnatomicalLeg(ctx, -3.6 * s, -16.2 * s, -8.2 * s, -8.4 * s, -9.8 * s, -0.8 * s, -1, s, app, kit, true, highDetail);
    drawAnatomicalLeg(ctx, 3.6 * s, -16.2 * s, 8.2 * s, -8.4 * s, 9.8 * s, -0.8 * s, 1, s, app, kit, false, highDetail);
  } else if (isGkPunch) {
    // Mid-air keeper knee drive while leaping to punch cross
    drawAnatomicalLeg(ctx, -3.0 * s, -16.2 * s, -1.8 * s * dirSign, -9.8 * s, -3.4 * s * dirSign, -3.2 * s, dirSign, s, app, kit, true, highDetail);
    drawAnatomicalLeg(ctx, 3.0 * s, -16.2 * s, 6.2 * s * dirSign, -11.4 * s, 2.2 * s * dirSign, -5.8 * s, dirSign, s, app, kit, false, highDetail);
  } else if (isGk && gkGetUpTimer > 0) {
    // Braced rising knee push after diving save
    const recFrac = Math.min(1, gkGetUpTimer / 0.42);
    drawAnatomicalLeg(ctx, -3.2 * s, -16.2 * s, -5.2 * s * dirSign, -8.6 * s, -6.4 * s * dirSign, -1.6 * s, -dirSign, s, app, kit, true, highDetail);
    drawAnatomicalLeg(ctx, 3.2 * s, -16.2 * s, (4.8 + recFrac * 2.2) * s * dirSign, (-10.2 + recFrac * 2.0) * s, 4.2 * s * dirSign, -1.4 * s, dirSign, s, app, kit, false, highDetail);
  } else if (isGkReadyStance) {
    // Athletic poised goalkeeper ready crouch with live lateral footwork shuffle
    const sh = gkShuffleWave * 2.3 * s;
    const liftL = Math.max(0, gkShuffleWave) * 1.4 * s;
    const liftR = Math.max(0, -gkShuffleWave) * 1.4 * s;
    drawAnatomicalLeg(ctx, -3.4 * s, -16.2 * s, -5.8 * s + sh * 0.5, -8.8 * s - liftL * 0.4, -6.3 * s + sh, -1.0 * s - liftL, -1, s, app, kit, true, highDetail);
    drawAnatomicalLeg(ctx, 3.4 * s, -16.2 * s, 5.8 * s - sh * 0.5, -8.8 * s - liftR * 0.4, 6.3 * s - sh, -1.0 * s - liftR, 1, s, app, kit, false, highDetail);
  } else {
    drawDynamicRunLeg(-3.2 * s, -legSwing + plantAnchor + skillBackLegExtra, false);
    drawDynamicRunLeg(3.2 * s, legSwing + kickBoost + dribbleBoost + standingTackleReach + skillLegExtra, true);
  }

  // 3. Contoured Football Shorts (subtle leg split + athletic side trim)
  const shortsHalfW = 7.4 * app.shoulderScale * app.waistScale * s;
  const shortsTopY = -22.2 * s;
  const shortsBotY = -12.6 * s;
  const shortsHemShift = stride * 0.9 * s;
  ctx.fillStyle = kit.shortsBase;
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(-shortsHalfW, shortsTopY);
  ctx.lineTo(shortsHalfW, shortsTopY);
  ctx.lineTo(shortsHalfW * 1.12 + shortsHemShift * 0.35, shortsBotY);
  ctx.lineTo(1.2 * s, shortsBotY + 0.35 * s);
  ctx.lineTo(0, shortsBotY - 1.55 * s);
  ctx.lineTo(-1.2 * s, shortsBotY + 0.35 * s);
  ctx.lineTo(-shortsHalfW * 1.12 - shortsHemShift * 0.35, shortsBotY);
  ctx.closePath();
  ctx.fill();

  if (medDetail) {
    // Shorts shadow fold + subtle side trim stripe
    ctx.fillStyle = kit.shortsShade;
    ctx.beginPath();
    ctx.moveTo(dirSign > 0 ? -shortsHalfW : shortsHalfW * 0.2, shortsTopY);
    ctx.lineTo(dirSign > 0 ? -shortsHalfW * 0.2 : shortsHalfW, shortsTopY);
    ctx.lineTo(dirSign > 0 ? -shortsHalfW * 0.15 : shortsHalfW * 1.08, shortsBotY);
    ctx.lineTo(dirSign > 0 ? -shortsHalfW * 1.08 : shortsHalfW * 0.15, shortsBotY);
    ctx.closePath();
    ctx.fill();

    if (highDetail) {
      ctx.strokeStyle = kit.shortsTrim;
      ctx.lineWidth = Math.max(0.95, 1.25 * s);
      ctx.beginPath();
      ctx.moveTo(dirSign * shortsHalfW * 0.96, shortsTopY + 1.0 * s);
      ctx.lineTo(dirSign * shortsHalfW * 1.06, shortsBotY - 0.8 * s);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.stroke();

  // 4. Back Arm
  const celWave = Math.sin(state.time * 11 + p.number) * 2.4 * s;
  const clapPhase = Math.abs(Math.sin(state.time * 13 + p.number));
  const isArmsUp = celPose === 'arms_up' || isHuddleCelebrate || isGkCelebrate;
  const isClapping = celPose === 'clap';
  const isRunToScorer = celPose === 'run_to_scorer';

  const isGkCatchHold = isGk && (p.catchAnim > 0 || (state.ball.ownerId === p.id && !isGkDistributing && speed < 90));
  const armSwing = -stride * 6.5 * s;
  const backShX = -6.4 * app.shoulderScale * s * dirSign;
  const backShY = (isSlumped ? -32.2 : -33.6 + breathOffset) * s;
  const backElX = scorerPose
    ? scorerPose.backArm.elX * s
    : isGkHighDive
      ? -3.4 * s * dirSign
      : isGkLowDive
        ? -2.0 * s * dirSign
        : isGkPunch
          ? -5.6 * s * dirSign
          : isGkCatchHold
            ? -2.8 * s * dirSign
            : isGkOneOnOne
              ? -11.4 * s * dirSign
              : isGkReadyStance
                ? (-7.2 + gkShuffleWave * 0.9) * s * dirSign
                : isThrowingIn
                  ? -3 * s * dirSign
                  : isArmsUp
                    ? -10.2 * s * dirSign
                    : isClapping
                      ? -2.8 * s * dirSign
                      : isSlumped
                        ? -8.4 * s * dirSign
                        : isPickingUpOrPlacing
                          ? 2 * s * dirSign
                          : isWallDefender
                            ? -2.5 * s * dirSign
                            : -8.5 * s * dirSign + armSwing * 0.55 - kickArmCounter * 4.2 * s * dirSign;
  const backElY = scorerPose
    ? scorerPose.backArm.elY * s
    : isGkHighDive
      ? -45.5 * s
      : isGkLowDive
        ? -42.5 * s
        : isGkPunch
          ? -43.5 * s
          : isGkCatchHold
            ? -27.2 * s
            : isGkOneOnOne
              ? -25.4 * s
              : isGkReadyStance
                ? -26.4 * s
                : isThrowingIn
                  ? -44 * s
                  : isArmsUp
                    ? -42.5 * s + celWave * 0.4
                    : isClapping
                      ? -29.5 * s
                      : isSlumped
                        ? -26.5 * s
                        : isPickingUpOrPlacing
                          ? (-24 + 8 * pickupFrac) * s
                          : isWallDefender
                            ? -25 * s
                            : -28 * s - Math.abs(kickArmCounter) * 4.5 * s;
  const backHandX = scorerPose
    ? scorerPose.backArm.handX * s
    : isGkHighDive
      ? -1.8 * s * dirSign
      : isGkLowDive
        ? -0.4 * s * dirSign
        : isGkPunch
          ? -3.2 * s * dirSign
          : isGkCatchHold
            ? 2.8 * s * dirSign
            : isGkOneOnOne
              ? -14.8 * s * dirSign
              : isGkReadyStance
                ? (-3.6 + gkShuffleWave * 1.4) * s * dirSign
                : isThrowingIn
                  ? 3 * s * dirSign
                  : isArmsUp
                    ? -12.5 * s * dirSign + celWave * 0.35
                    : isClapping
                      ? (2.2 - clapPhase * 2.1) * s * dirSign
                      : isSlumped
                        ? -5.8 * s * dirSign
                        : isPickingUpOrPlacing
                          ? 6 * s * dirSign
                          : isWallDefender
                            ? 1 * s * dirSign
                            : p.catchAnim > 0
                              ? 6 * s * dirSign
                              : -9.5 * s * dirSign + armSwing - kickArmCounter * 7.2 * s * dirSign;
  const backHandY = scorerPose
    ? scorerPose.backArm.handY * s
    : isGkHighDive
      ? -57.5 * s
      : isGkLowDive
        ? -53.8 * s
        : isGkPunch
          ? -53.2 * s
          : isGkCatchHold
            ? -28.6 * s
            : isGkOneOnOne
              ? -19.2 * s
              : isGkReadyStance
                ? -24.2 * s
                : isThrowingIn
                  ? -51 * s
                  : isArmsUp
                    ? -52 * s + celWave
                    : isClapping
                      ? -29 * s
                      : isSlumped
                        ? -21.2 * s
                        : isPickingUpOrPlacing
                          ? (-22 + 12 * pickupFrac) * s
                          : isWallDefender
                            ? -21 * s
                            : p.catchAnim > 0
                              ? -30 * s
                              : -22.5 * s - Math.abs(kickArmCounter) * 7.5 * s;

  drawAnatomicalArm(
    ctx,
    backShX,
    backShY,
    backElX,
    backElY,
    backHandX,
    backHandY,
    s,
    app,
    kit,
    isGk,
    true,
    highDetail
  );

  // 5. Anatomical Torso & Detailed Football Kit
  drawTorsoAndKit(
    ctx,
    s,
    dirSign,
    app,
    kit,
    p.number,
    Boolean(scorerPose && scorerPose.bodyScaleX < 0),
    breathOffset,
    twistOffset,
    highDetail,
    isGk,
    ultraDetail
  );

  // 6. Front Arm
  const frontShX = 6.5 * app.shoulderScale * s * dirSign;
  const frontShY = (isSlumped ? -32.2 : -33.6 + breathOffset) * s;
  const frontElX = scorerPose
    ? scorerPose.frontArm.elX * s
    : isGkHighDive
      ? 3.8 * s * dirSign
      : isGkLowDive
        ? 4.6 * s * dirSign
        : isGkPunch
          ? 7.2 * s * dirSign
          : isGkCatchHold
            ? 7.4 * s * dirSign
            : isGkOneOnOne
              ? 11.4 * s * dirSign
              : isGkReadyStance
                ? (8.4 + gkShuffleWave * 0.9) * s * dirSign
                : isThrowingIn
                  ? 3 * s * dirSign
                  : isArmsUp || isRunToScorer
                    ? 10.4 * s * dirSign
                    : isClapping
                      ? 6.4 * s * dirSign
                      : isSlumped
                        ? 8.2 * s * dirSign
                        : isPickingUpOrPlacing
                          ? 8 * s * dirSign
                          : isWallDefender
                            ? 3 * s * dirSign
                            : isGkDistributing
                              ? 11.2 * s * dirSign
                              : 8.6 * s * dirSign - armSwing * 0.55 + kickArmCounter * 3.8 * s * dirSign;
  const frontElY = scorerPose
    ? scorerPose.frontArm.elY * s
    : isGkHighDive
      ? -46.2 * s
      : isGkLowDive
        ? -43.5 * s
        : isGkPunch
          ? -45.2 * s
          : isGkCatchHold
            ? -26.8 * s
            : isGkOneOnOne
              ? -25.4 * s
              : isGkReadyStance
                ? -26.4 * s
                : isThrowingIn
                  ? -44 * s
                  : isArmsUp || isRunToScorer
                    ? -42.5 * s - celWave * 0.35
                    : isClapping
                      ? -29.5 * s
                      : isSlumped
                        ? -26.5 * s
                        : isPickingUpOrPlacing
                          ? (-24 + 8 * pickupFrac) * s
                          : isWallDefender
                            ? -25 * s
                            : isGkDistributing
                              ? -35.5 * s
                              : -28 * s - Math.abs(kickArmCounter) * 3.2 * s;
  const frontHandX = scorerPose
    ? scorerPose.frontArm.handX * s
    : isGkHighDive
      ? 2.2 * s * dirSign
      : isGkLowDive
        ? 3.8 * s * dirSign
        : isGkPunch
          ? 8.8 * s * dirSign
          : isGkCatchHold
            ? 5.8 * s * dirSign
            : isGkOneOnOne
              ? 14.8 * s * dirSign
              : isGkReadyStance
                ? (6.4 + gkShuffleWave * 1.4) * s * dirSign
                : isThrowingIn
                  ? 5 * s * dirSign
                  : isArmsUp || isRunToScorer
                    ? 12.6 * s * dirSign - celWave * 0.35
                    : isClapping
                      ? (2.6 + clapPhase * 2.6) * s * dirSign
                      : isSlumped
                        ? 5.8 * s * dirSign
                        : isPickingUpOrPlacing
                          ? 9 * s * dirSign
                          : isWallDefender
                            ? -1 * s * dirSign
                            : isGkDistributing
                              ? 15.6 * s * dirSign
                              : p.catchAnim > 0
                                ? 11 * s * dirSign
                                : 9.8 * s * dirSign - armSwing + kickArmCounter * 6.4 * s * dirSign;
  const frontHandY = scorerPose
    ? scorerPose.frontArm.handY * s
    : isGkHighDive
      ? -58.4 * s
      : isGkLowDive
        ? -54.8 * s
        : isGkPunch
          ? -57.0 * s
          : isGkCatchHold
            ? -28.0 * s
            : isGkOneOnOne
              ? -19.2 * s
              : isGkReadyStance
                ? -24.2 * s
                : isThrowingIn
                  ? -51 * s
                  : isArmsUp || isRunToScorer
                    ? -52 * s - celWave
                    : isClapping
                      ? -29 * s
                      : isSlumped
                        ? -21.2 * s
                        : isPickingUpOrPlacing
                          ? (-22 + 12 * pickupFrac) * s
                          : isWallDefender
                            ? -21 * s
                            : isGkDistributing
                              ? -41.5 * s
                              : p.catchAnim > 0
                                ? -29 * s
                                : -22.2 * s - Math.abs(kickArmCounter) * 5.2 * s;

  drawAnatomicalArm(
    ctx,
    frontShX,
    frontShY,
    frontElX,
    frontElY,
    frontHandX,
    frontHandY,
    s,
    app,
    kit,
    isGk,
    false,
    highDetail
  );

  // 7. Modeled Neck, Head, Face, Facial Hair & Hairstyle
  const headDropY = scorerPose
    ? scorerPose.headDropY * s
    : isSlumped
      ? 2.2 * s
      : breathOffset * 0.6 * s;
  const headForwardX = scorerPose
    ? scorerPose.headShiftX * s
    : isSlumped
      ? dirSign * 1.6 * s
      : 0;

  drawHeadAndFace(
    ctx,
    dirSign * 0.75 * s + headForwardX,
    -43.2 * s + headDropY,
    dirSign,
    s,
    app,
    isAnyCelebrating,
    highDetail
  );

  // 8. Crisp Celebration Hand-Gesture Details (Heart, Shush, Index Sky, Fist Pump)
  if (scorerPose && scorerPose.specialVisualStrength > 0.12) {
    const sv = scorerPose.specialVisual;
    const strength = scorerPose.specialVisualStrength;
    if (sv === 'heart_hands') {
      const hx = (backHandX + frontHandX) * 0.5;
      const hy = (backHandY + frontHandY) * 0.5 - 1.2 * s;
      const hs = (4.2 + strength * 1.4) * s;
      ctx.save();
      ctx.globalAlpha = Math.min(1, strength * 1.15);
      ctx.fillStyle = '#fb7185';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, 1.3 * s);
      ctx.beginPath();
      ctx.moveTo(hx, hy + hs * 0.65);
      ctx.bezierCurveTo(hx - hs * 1.15, hy - hs * 0.05, hx - hs * 0.72, hy - hs * 0.98, hx, hy - hs * 0.32);
      ctx.bezierCurveTo(hx + hs * 0.72, hy - hs * 0.98, hx + hs * 1.15, hy - hs * 0.05, hx, hy + hs * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (sv === 'shush_finger') {
      ctx.save();
      ctx.globalAlpha = Math.min(1, strength * 1.15);
      const fx = frontHandX;
      const fy = frontHandY;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3.0 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fx, fy + 0.8 * s);
      ctx.lineTo(fx, fy - 4.4 * s);
      ctx.stroke();
      ctx.strokeStyle = app.skinBase;
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.moveTo(fx, fy + 0.6 * s);
      ctx.lineTo(fx, fy - 4.2 * s);
      ctx.stroke();
      ctx.restore();
    } else if (sv === 'index_sky') {
      ctx.save();
      ctx.globalAlpha = Math.min(1, strength * 1.15);
      ctx.lineCap = 'round';
      const drawIndex = (hx: number, hy: number) => {
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.9 * s;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx, hy - 4.8 * s);
        ctx.stroke();
        ctx.strokeStyle = app.skinBase;
        ctx.lineWidth = 1.75 * s;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx, hy - 4.6 * s);
        ctx.stroke();
      };
      drawIndex(backHandX, backHandY);
      drawIndex(frontHandX, frontHandY);
      ctx.restore();
    } else if (sv === 'fist_pump_accent') {
      ctx.save();
      ctx.globalAlpha = Math.min(1, strength);
      ctx.fillStyle = app.skinBase;
      ctx.strokeStyle = outline;
      ctx.lineWidth = Math.max(1, 1.25 * s);
      ctx.beginPath();
      ctx.arc(frontHandX, frontHandY, 2.6 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.88)';
      ctx.lineWidth = Math.max(1.1, 1.6 * s);
      ctx.beginPath();
      ctx.arc(frontHandX, frontHandY - 2.2 * s, 5.2 * s, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Brief impact flash if stunned from tackle
  if (p.stunTimer > 0.25) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.beginPath();
    ctx.arc(0, -28 * s, 13 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

const REF_PROFILE: PlayerAppearanceProfile = {
  seed: 90127,
  faceShape: 'square',
  hairstyle: 'mature_trim',
  facialHair: 'stubble',
  bodyBuild: 'athletic',
  heightScale: 1.0,
  shoulderScale: 0.98,
  waistScale: 0.87,
  legBulkScale: 0.96,
  sleeveLength: 'short',
  hasWristTape: false,
  wristTapeColor: '#111827',
  sockPattern: 'double_band',
  bootPrimary: '#111827',
  bootAccent: '#e2e8f0',
  bootSole: '#09090b',
  skinBase: '#e2b58e',
  skinLight: '#f1caa7',
  skinShadow: '#b8865f',
  hairBase: '#27272a',
  hairHighlight: '#52525b',
  hairShadow: '#18181b',
  browThickness: 1.05,
  eyeColor: '#231811',
  headbandColor: '#111827',
  ageTier: 'veteran',
};

const REF_KIT: ResolvedKitDesign = {
  pattern: 'solid',
  collarStyle: 'polo',
  jerseyBase: '#facc15',
  jerseyLight: '#fde047',
  jerseyShade: '#ca8a04',
  patternColor: '#18181b',
  trimColor: '#18181b',
  shortsBase: '#18181b',
  shortsShade: '#09090b',
  shortsTrim: '#52525b',
  socksBase: '#18181b',
  socksShade: '#09090b',
  socksBand: '#facc15',
  numberColor: '#18181b',
  numberOutline: 'rgba(255,255,255,0.4)',
  crestPrimary: '#18181b',
  crestSecondary: '#facc15',
  crestAccent: '#ffffff',
  glovePrimary: '#18181b',
  glovePalm: '#18181b',
  gloveStrap: '#18181b',
};

export function drawReferee(
  ctx: CanvasRenderingContext2D,
  ref: Referee,
  cam: CameraState,
  vp: ViewportSize,
  graphics: GraphicsSettings,
  stadium: StadiumVisualProfile
): void {
  const pt = worldToScreen(ref.x, ref.y, 0, cam, vp);
  if (pt.x < -70 || pt.x > vp.width + 70 || pt.y < -70 || pt.y > vp.height + 90) return;

  const s = pt.scale * 1.04;
  const highDetail = graphics.textureQuality === 'high' || graphics.textureQuality === 'ultra';
  const speed = Math.hypot(ref.vx, ref.vy);
  const stride = speed > 10 ? Math.sin(ref.runCycle) : 0;
  const dirSign = Math.cos(ref.facing) >= 0 ? 1 : -1;

  ctx.save();
  ctx.translate(pt.x, pt.y);

  // Cohesive ground shadow
  if (graphics.shadowQuality !== 'off') {
    if (
      graphics.shadowQuality === 'medium' ||
      graphics.shadowQuality === 'high' ||
      graphics.shadowQuality === 'ultra'
    ) {
      const castLen = 17 * s * stadium.shadowLengthScale;
      const castDx = stadium.shadowDirX * castLen;
      const castDy = stadium.shadowDirY * castLen;
      if (graphics.shadowQuality === 'ultra') {
        ctx.fillStyle = `rgba(4, 12, 6, ${(stadium.shadowOpacityBase * 0.24).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(castDx * 0.54, 1.7 * s + castDy * 0.54, Math.max(13 * s, Math.hypot(castDx, castDy) * 0.8), 5.8 * s, Math.atan2(castDy, castDx), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = `rgba(6, 16, 8, ${(stadium.shadowOpacityBase * 0.55).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(castDx * 0.5, 1.6 * s + castDy * 0.5, Math.max(11 * s, Math.hypot(castDx, castDy) * 0.68), 4.8 * s, Math.atan2(castDy, castDx), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = `rgba(5, 15, 6, ${(stadium.shadowOpacityBase * 0.96).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, 1.5 * s, 12 * s, 4.8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const legSwing = stride * 5.8 * s;
  const bob = speed > 14 ? Math.abs(Math.sin(ref.runCycle)) * 1.4 * s : 0;
  ctx.translate(0, -bob);

  // Anatomical Referee Legs
  drawAnatomicalLeg(ctx, -2.8 * s, -15.5 * s, -2.8 * s - legSwing * 0.55, -8.5 * s, -2.8 * s - legSwing, -1 * s, dirSign, s, REF_PROFILE, REF_KIT, true, highDetail);
  drawAnatomicalLeg(ctx, 2.8 * s, -15.5 * s, 2.8 * s + legSwing * 0.55, -8.5 * s, 2.8 * s + legSwing, -1 * s, dirSign, s, REF_PROFILE, REF_KIT, false, highDetail);

  // Tailored black referee shorts
  const outline = 'rgba(10, 18, 16, 0.50)';
  const lw = Math.max(0.95, 1.2 * s);
  ctx.fillStyle = '#18181b';
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.roundRect(-6.4 * s, -21.2 * s, 12.8 * s, 8.4 * s, 2.4 * s);
  ctx.fill();
  ctx.stroke();

  // Back arm
  drawAnatomicalArm(
    ctx,
    -5.8 * s * dirSign,
    -32.2 * s,
    -7.4 * s * dirSign - stride * 2.5 * s,
    -26.6 * s,
    -8.2 * s * dirSign - stride * 4.5 * s,
    -21.5 * s,
    s,
    REF_PROFILE,
    REF_KIT,
    false,
    true,
    highDetail
  );

  // Official Referee Jersey (with black chest pockets & polo collar)
  const shW = 8.0 * s;
  const waistW = 6.5 * s;
  const topY = -35.4 * s;
  const botY = -19.8 * s;
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(-shW * 0.55, topY);
  ctx.quadraticCurveTo(0, topY - 1.2 * s, shW * 0.55, topY);
  ctx.lineTo(shW, topY + 3.6 * s);
  ctx.lineTo(waistW, botY);
  ctx.lineTo(-waistW, botY);
  ctx.lineTo(-shW, topY + 3.6 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Collar + chest pockets
  ctx.fillStyle = '#18181b';
  ctx.fillRect(-3.1 * s, topY, 6.2 * s, 2.2 * s);
  if (highDetail) {
    ctx.fillStyle = 'rgba(24, 24, 27, 0.78)';
    ctx.fillRect(-4.6 * s, topY + 4.4 * s, 2.8 * s, 3.0 * s);
    ctx.fillRect(1.8 * s, topY + 4.4 * s, 2.8 * s, 3.0 * s);
  }

  // Signaling / Card-raising front arm
  const showingCard = ref.cardTimer > 0 && ref.cardShown !== null;
  const pointing = !showingCard && ref.signalTimer > 0;
  const armSign = pointing ? ref.signalDir : dirSign;

  const elX = showingCard
    ? 8.5 * s * dirSign
    : pointing
      ? 12 * s * armSign
      : 7.4 * s * dirSign + stride * 2.5 * s;
  const elY = showingCard ? -40.5 * s : pointing ? -32.2 * s : -26.5 * s;
  const handX = showingCard
    ? 10.2 * s * dirSign
    : pointing
      ? 19.5 * s * armSign
      : 8.5 * s * dirSign - stride * 4.5 * s;
  const handY = showingCard ? -50.5 * s : pointing ? -33.5 * s : -21.2 * s;

  drawAnatomicalArm(
    ctx,
    5.8 * s * armSign,
    -32.2 * s,
    elX,
    elY,
    handX,
    handY,
    s,
    REF_PROFILE,
    REF_KIT,
    false,
    false,
    highDetail
  );

  // Visible Yellow or Red Card held aloft
  if (showingCard && ref.cardShown) {
    const cx = handX;
    const cy = handY - 5.2 * s;
    ctx.fillStyle = ref.cardShown === 'red' ? '#ef4444' : '#facc15';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = Math.max(1.2, 1.5 * s);
    ctx.beginPath();
    ctx.roundRect(cx - 4.4 * s, cy - 6.2 * s, 8.8 * s, 12.4 * s, 1.4 * s);
    ctx.fill();
    ctx.stroke();
  }

  // Modeled referee head & hair
  drawHeadAndFace(ctx, dirSign * 0.5 * s, -41.2 * s, dirSign, s, REF_PROFILE, false, highDetail);

  // Whistle sound-wave halo when blowing whistle
  if (ref.whistleTimer > 0.2) {
    const pulse = (1 - ref.whistleTimer / 1.05) * 14 * s;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(dirSign * 3 * s, -40 * s, 6 * s + pulse, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

export type JuggleMovePose = 'left' | 'right' | 'flick';

export interface JugglingPlayerPoseParams {
  x: number;
  y: number;
  scale: number;
  number: number;
  app: PlayerAppearanceProfile;
  kit: ResolvedKitDesign;
  /** Currently executing juggle kick move, or null if poised/idle */
  activeMove: JuggleMovePose | null;
  /** 0..1 animation progress through the active juggle kick (peaks ~0.18 at ball contact) */
  kickProgress: number;
  /** Upcoming prompted move used for subtle weight-shift anticipation */
  readyCue: JuggleMovePose;
  /** 0..1 approach progress toward the upcoming strike window (drives anticipation) */
  readyProgress?: number;
  /** 0..1 drop/miss slump feedback */
  missAmount: number;
  /** 0..1 celebration bounce intensity (e.g. high combo) */
  comboHype: number;
  /** Normalized horizontal look direction (-1 left .. +1 right) toward the ball */
  ballLookX: number;
  /** Normalized vertical gaze lift (0 low .. 1 high arc) toward the ball */
  ballLookY?: number;
  /** Trick flick variation: 0 = Rainbow/Heel Pop, 1 = Around-the-World, 2 = Whip Flick */
  flickVariant?: 0 | 1 | 2;
  /** 0..1 springy knee-bend crouch right after landing from a flick */
  landingSquash?: number;
  timeSec: number;
  highDetail: boolean;
  medDetail: boolean;
  stadium: StadiumVisualProfile;
  shadowQuality: GraphicsSettings['shadowQuality'];
}

export interface JuggleContactOffsets {
  leftFootX: number;
  leftFootY: number;
  rightFootX: number;
  rightFootY: number;
  flickFootX: number;
  flickFootY: number;
}

/**
 * Returns local-offset contact coordinates (in screen pixels from player ground anchor x,y)
 * for each juggling move so the match ball lines up flush with the player's boots.
 */
export function computeJuggleContactOffsets(scale: number): JuggleContactOffsets {
  return {
    leftFootX: -18 * scale,
    leftFootY: -24 * scale,
    rightFootX: 18 * scale,
    rightFootY: -24 * scale,
    flickFootX: 0,
    flickFootY: -28 * scale,
  };
}

function drawBootSwooshArc(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  radiusX: number,
  radiusY: number,
  startAng: number,
  endAng: number,
  color: string,
  alpha: number,
  lineWidth: number
): void {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, startAng, endAng);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws Football Blitz's exact anatomical player model in a front-facing freestyle
 * juggling stance with articulated alternating left/right foot volleys, live
 * anticipation, boot swoosh arcs, landing squash, and 3 rotating trick flicks.
 */
export function drawJugglingBlitzPlayer(
  ctx: CanvasRenderingContext2D,
  params: JugglingPlayerPoseParams
): void {
  const {
    x,
    y,
    scale,
    number,
    app,
    kit,
    activeMove,
    kickProgress,
    readyCue,
    readyProgress = 0,
    missAmount,
    comboHype,
    ballLookX,
    ballLookY = 0.25,
    flickVariant = 0,
    landingSquash = 0,
    timeSec,
    highDetail,
    medDetail,
    stadium,
    shadowQuality,
  } = params;

  const s = scale * app.heightScale;
  const clampedKick = activeMove ? Math.max(0, Math.min(1, kickProgress)) : 0;
  const clampedReady = Math.max(0, Math.min(1, readyProgress));
  const missWave = Math.max(0, Math.min(1, missAmount));
  const squashWave = Math.max(0, Math.min(1, landingSquash));
  const lookUp = Math.max(0, Math.min(1, ballLookY));

  // Snappy athletic strike curve: explosive rise to peak (~0.18), brief contact hold (~0.18..0.28),
  // then elastic settle with a tiny follow-through dip near the end.
  let strikeWave = 0;
  let followDip = 0;
  if (activeMove) {
    if (clampedKick < 0.18) {
      const t = clampedKick / 0.18;
      strikeWave = 1 - Math.pow(1 - t, 2.2);
    } else if (clampedKick < 0.28) {
      strikeWave = 1;
    } else {
      const t = (clampedKick - 0.28) / 0.72;
      strikeWave = Math.cos(t * Math.PI * 0.5) * (1 - 0.18 * t);
      followDip = Math.sin(t * Math.PI) * (1 - t) * 0.22;
    }
  }
  const safeWave = Math.max(0, strikeWave);
  const swooshStrength = activeMove
    ? clampedKick < 0.36
      ? Math.sin((clampedKick / 0.36) * Math.PI)
      : 0
    : 0;

  const isLeftKick = activeMove === 'left';
  const isRightKick = activeMove === 'right';
  const isFlickKick = activeMove === 'flick';

  // Live freestyle anticipation as the ball descends toward the golden strike window
  const antEase =
    !activeMove && missWave <= 0.05
      ? Math.max(0, Math.min(1, (clampedReady - 0.35) / 0.5))
      : 0;
  const antSmooth = antEase * antEase * (3 - 2 * antEase);

  const cueBias = readyCue === 'left' ? -1 : readyCue === 'right' ? 1 : 0;
  const breathOffset = Math.sin(timeSec * 3.2) * 0.42;

  // Energetic footwork bounce even between touches (scales with combo hype)
  const rhythmRate = 5.4 + comboHype * 2.2;
  const idleSway = activeMove ? 0 : Math.sin(timeSec * (rhythmRate * 0.5)) * (1.2 + comboHype * 1.1) * s;
  const idleBounce = activeMove ? 0 : Math.abs(Math.sin(timeSec * rhythmRate)) * (1.1 + comboHype * 1.15) * s;

  // Brief desperate lunge at start of miss (missWave > 0.55), then deflated slump
  const lungeAmt = missWave > 0.52 ? Math.sin(((missWave - 0.52) / 0.48) * Math.PI) : 0;
  const slumpAmt = missWave > 0 ? Math.min(1, missWave * 1.2) * (1 - lungeAmt * 0.55) : 0;

  const flickJumpPeak = flickVariant === 0 ? 13.5 : flickVariant === 1 ? 10.5 : 12.0;
  const airLiftY =
    isFlickKick
      ? -Math.sin(Math.min(1, clampedKick * 1.08) * Math.PI) * flickJumpPeak * s
      : activeMove
        ? (-safeWave * 2.8 + followDip * 3.2) * s
        : (antSmooth * (readyCue === 'flick' ? 3.8 : 1.7) + squashWave * 4.4 + slumpAmt * 3.1) * s;

  const bodyDropTotal = airLiftY - idleBounce;

  const torsoShiftX =
    isLeftKick
      ? (3.2 * safeWave - followDip * 1.5) * s
      : isRightKick
        ? (-3.2 * safeWave + followDip * 1.5) * s
        : isFlickKick
          ? Math.sin(clampedKick * Math.PI) * (flickVariant === 2 ? -3.2 : flickVariant === 1 ? 2.4 : -1.8) * s
          : lungeAmt > 0
            ? (ballLookX >= 0 ? 1 : -1) * lungeAmt * 4.8 * s
            : (cueBias * -(1.2 + antSmooth * 1.8) * s) + idleSway * 0.55;

  const torsoTilt =
    missWave > 0
      ? (ballLookX >= 0 ? 1 : -1) * (0.2 * lungeAmt) + 0.06 * slumpAmt
      : isLeftKick
        ? (0.15 * safeWave - followDip * 0.08)
        : isRightKick
          ? (-0.15 * safeWave + followDip * 0.08)
          : isFlickKick
            ? Math.sin(clampedKick * Math.PI) * (flickVariant === 2 ? 0.24 : flickVariant === 1 ? -0.18 : -0.22)
            : cueBias * (0.03 + antSmooth * 0.055) + Math.sin(timeSec * (rhythmRate * 0.5)) * 0.025;

  // Subtle athletic squash-and-stretch on flick launch & landing
  const bodyScaleY =
    isFlickKick
      ? 1 + Math.sin(clampedKick * Math.PI) * 0.055
      : squashWave > 0
        ? 1 - squashWave * 0.075
        : 1 - antSmooth * 0.02;
  const bodyScaleX = 1 / Math.sqrt(Math.max(0.88, bodyScaleY));

  const lookSign: 1 | -1 = ballLookX >= 0 ? 1 : -1;
  const isCelebrating = comboHype > 0.55 && missWave <= 0.05;

  ctx.save();
  ctx.translate(x, y);

  // 1. Directional cast shadow + grounded contact AO directly on the plaza turf
  if (shadowQuality !== 'off') {
    const airLiftRatio = Math.max(0, -bodyDropTotal / (14 * s));
    const shadowScale = (1 - airLiftRatio * 0.34) * (1 + squashWave * 0.14);
    const shadowAlphaMul = 1 - airLiftRatio * 0.38;

    if (shadowQuality === 'medium' || shadowQuality === 'high' || shadowQuality === 'ultra') {
      const castLen = 19 * s * stadium.shadowLengthScale * shadowAlphaMul;
      const castDx = stadium.shadowDirX * castLen;
      const castDy = stadium.shadowDirY * castLen;
      const castAlpha = Math.max(0.08, Math.min(0.32, stadium.shadowOpacityBase * 0.62 * shadowAlphaMul));
      if (shadowQuality === 'ultra') {
        ctx.fillStyle = `rgba(4, 12, 6, ${(castAlpha * 0.34).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(
          castDx * 0.48 + torsoShiftX * 0.35,
          2.3 * s + castDy * 0.48,
          Math.max(17 * s, Math.hypot(castDx, castDy) * 0.85) * shadowScale,
          7.2 * s * shadowScale,
          Math.atan2(castDy, castDx),
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      ctx.fillStyle = `rgba(6, 16, 8, ${castAlpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(
        castDx * 0.45 + torsoShiftX * 0.35,
        2.2 * s + castDy * 0.45,
        Math.max(15 * s, Math.hypot(castDx, castDy) * 0.72) * shadowScale,
        6.0 * s * shadowScale,
        Math.atan2(castDy, castDx),
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    const aoAlpha = Math.max(0.16, Math.min(0.56, stadium.shadowOpacityBase * 1.15 * shadowAlphaMul));
    ctx.fillStyle = `rgba(4, 10, 14, ${aoAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(
      torsoShiftX * 0.35,
      2.0 * s,
      16.8 * s * shadowScale,
      5.8 * s * shadowScale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // Apply body lift, lateral counterbalance, squash-stretch & tilt
  ctx.translate(torsoShiftX, bodyDropTotal);
  ctx.rotate(torsoTilt);
  ctx.scale(bodyScaleX, bodyScaleY);

  const outline = 'rgba(10, 18, 16, 0.50)';
  const lw = Math.max(1.0, 1.3 * s);

  // 2. Articulated Freestyle Legs (planted leg + snappy juggling leg)
  const leftHipX = -4.2 * s;
  const leftHipY = -16.2 * s;
  const rightHipX = 4.2 * s;
  const rightHipY = -16.2 * s;

  let lKneeX = -7.8 * s;
  let lKneeY = -8.6 * s;
  let lFootX = -9.6 * s;
  let lFootY = -1.0 * s;

  let rKneeX = 7.8 * s;
  let rKneeY = -8.6 * s;
  let rFootX = 9.6 * s;
  let rFootY = -1.0 * s;

  const swooshColor = isFlickKick ? '#c084fc' : isLeftKick ? '#38bdf8' : '#34d399';

  if (isLeftKick) {
    // Explosive snap upward & outward on left boot with athletic knee pop
    lKneeX = (-14.2 - 3.6 * safeWave) * s;
    lKneeY = (-9.0 - 12.8 * safeWave) * s;
    lFootX = (-9.6 - 14.2 * safeWave) * s;
    lFootY = (-1.0 - 18.4 * safeWave) * s;
    // Plant foot stays anchored firmly on the turf
    rKneeX = (6.8 + 1.8 * safeWave) * s;
    rKneeY = (-8.2 + 0.8 * safeWave) * s;
    rFootX = (8.8 - torsoShiftX / s) * s;
    rFootY = (-1.0 - bodyDropTotal / s) * s;

    drawBootSwooshArc(ctx, -18 * s, -12 * s, 12 * s, 11 * s, Math.PI * 0.55, Math.PI * 1.15, swooshColor, swooshStrength * 0.55, 3.6 * s);
  } else if (isRightKick) {
    // Explosive snap upward & outward on right boot
    rKneeX = (14.2 + 3.6 * safeWave) * s;
    rKneeY = (-9.0 - 12.8 * safeWave) * s;
    rFootX = (9.6 + 14.2 * safeWave) * s;
    rFootY = (-1.0 - 18.4 * safeWave) * s;
    // Plant foot stays anchored
    lKneeX = (-6.8 - 1.8 * safeWave) * s;
    lKneeY = (-8.2 + 0.8 * safeWave) * s;
    lFootX = (-8.8 - torsoShiftX / s) * s;
    lFootY = (-1.0 - bodyDropTotal / s) * s;

    drawBootSwooshArc(ctx, 18 * s, -12 * s, 12 * s, 11 * s, -Math.PI * 0.15, Math.PI * 0.45, swooshColor, swooshStrength * 0.55, 3.6 * s);
  } else if (isFlickKick) {
    const flickArc = Math.sin(clampedKick * Math.PI);
    if (flickVariant === 1) {
      // Around-the-World: striking foot orbits smoothly around the ball!
      const orbitAng = clampedKick * Math.PI * 2;
      const ox = Math.cos(orbitAng) * 9.5 * s;
      const oy = Math.sin(orbitAng) * 5.8 * s;
      rKneeX = (10.5 * s) + ox * 0.45;
      rKneeY = (-19.2 * s) + oy * 0.35;
      rFootX = (3.5 * s) + ox;
      rFootY = (-18.2 * s) + oy;
      lKneeX = -8.6 * s;
      lKneeY = (-9.4 - 4.4 * flickArc) * s;
      lFootX = -11.4 * s;
      lFootY = (-2.2 - 5.2 * flickArc) * s;
      drawBootSwooshArc(ctx, 2.5 * s, -18 * s, 13 * s, 8.5 * s, orbitAng - 1.5, orbitAng, '#e879f9', 0.72 * flickArc, 4.2 * s);
    } else if (flickVariant === 2) {
      // Acrobatic Whip Flick: sweeping diagonal knee drive & flared trail leg
      rKneeX = (11.2 - 9.2 * safeWave) * s;
      rKneeY = (-10.6 - 12.2 * safeWave) * s;
      rFootX = (12.8 - 14.0 * safeWave) * s;
      rFootY = (-1.6 - 17.8 * safeWave) * s;
      lKneeX = (-11.0 - 2.6 * flickArc) * s;
      lKneeY = (-8.8 - 4.5 * flickArc) * s;
      lFootX = (-14.8 - 2.8 * flickArc) * s;
      lFootY = (-2.0 - 5.8 * flickArc) * s;
      drawBootSwooshArc(ctx, 0, -14 * s, 16 * s, 12 * s, Math.PI * 0.15, Math.PI * 0.85, '#facc15', swooshStrength * 0.65, 3.8 * s);
    } else {
      // Rainbow / Heel Pop: explosive tucked leap & high center volley flick
      rKneeX = (8.8 - 5.8 * safeWave) * s;
      rKneeY = (-10.2 - 12.4 * safeWave) * s;
      rFootX = (9.6 - 8.6 * safeWave) * s;
      rFootY = (-1.0 - 17.6 * safeWave) * s;
      lKneeX = (-8.8 - 2.2 * flickArc) * s;
      lKneeY = (-9.4 - 4.4 * flickArc) * s;
      lFootX = (-11.6 - 1.8 * flickArc) * s;
      lFootY = (-2.0 - 5.4 * flickArc) * s;
      drawBootSwooshArc(ctx, 0, -15 * s, 14 * s, 13 * s, Math.PI * 1.15, Math.PI * 1.85, '#a855f7', swooshStrength * 0.68, 4.0 * s);
    }
  } else if (missWave > 0) {
    // Dynamic stumble lunge fading into wide disappointed stance
    const reachDir = ballLookX >= 0 ? 1 : -1;
    lKneeX = (-8.8 + (reachDir < 0 ? -3.4 * lungeAmt : 0)) * s;
    lFootX = (-11.0 + (reachDir < 0 ? -5.8 * lungeAmt : 0)) * s;
    lFootY = (-1.0 - (reachDir < 0 ? 3.8 * lungeAmt : 0)) * s;
    rKneeX = (8.8 + (reachDir > 0 ? 3.4 * lungeAmt : 0)) * s;
    rFootX = (11.0 + (reachDir > 0 ? 5.8 * lungeAmt : 0)) * s;
    rFootY = (-1.0 - (reachDir > 0 ? 3.8 * lungeAmt : 0)) * s;
  } else {
    // Poised alternating footwork bounce + live anticipation lifting the prompted foot!
    const bounceWave = Math.sin(timeSec * rhythmRate * 0.5);
    const lIdleLift = Math.max(0, bounceWave) * (1.2 + comboHype * 1.1) * s;
    const rIdleLift = Math.max(0, -bounceWave) * (1.2 + comboHype * 1.1) * s;
    const cueLeftLift = readyCue === 'left' ? (1.8 + antSmooth * 4.8) * s : 0;
    const cueRightLift = readyCue === 'right' ? (1.8 + antSmooth * 4.8) * s : 0;
    const flickKneeBend = (readyCue === 'flick' ? antSmooth * 3.0 : 0) * s + squashWave * 2.8 * s;

    lKneeX = (-7.6 - (readyCue === 'left' ? 1.4 + antSmooth * 3.2 : 0)) * s;
    lKneeY = -8.6 * s - (lIdleLift + cueLeftLift) * 0.65 + flickKneeBend;
    lFootX = (-9.8 - (readyCue === 'left' ? 1.8 + antSmooth * 4.4 : 0)) * s;
    lFootY = -1.0 * s - Math.max(lIdleLift, cueLeftLift);

    rKneeX = (7.6 + (readyCue === 'right' ? 1.4 + antSmooth * 3.2 : 0)) * s;
    rKneeY = -8.6 * s - (rIdleLift + cueRightLift) * 0.65 + flickKneeBend;
    rFootX = (9.8 + (readyCue === 'right' ? 1.8 + antSmooth * 4.4 : 0)) * s;
    rFootY = -1.0 * s - Math.max(rIdleLift, cueRightLift);
  }

  // Draw back/plant leg first so striking juggling leg reads clearly in front
  if (isLeftKick) {
    drawAnatomicalLeg(ctx, rightHipX, rightHipY, rKneeX, rKneeY, rFootX, rFootY, 1, s, app, kit, true, highDetail);
    drawAnatomicalLeg(ctx, leftHipX, leftHipY, lKneeX, lKneeY, lFootX, lFootY, -1, s, app, kit, false, highDetail);
  } else if (isRightKick || isFlickKick) {
    drawAnatomicalLeg(ctx, leftHipX, leftHipY, lKneeX, lKneeY, lFootX, lFootY, -1, s, app, kit, true, highDetail);
    drawAnatomicalLeg(ctx, rightHipX, rightHipY, rKneeX, rKneeY, rFootX, rFootY, 1, s, app, kit, false, highDetail);
  } else {
    drawAnatomicalLeg(ctx, leftHipX, leftHipY, lKneeX, lKneeY, lFootX, lFootY, -1, s, app, kit, readyCue === 'right', highDetail);
    drawAnatomicalLeg(ctx, rightHipX, rightHipY, rKneeX, rKneeY, rFootX, rFootY, 1, s, app, kit, readyCue === 'left', highDetail);
  }

  // 3. Contoured Football Shorts (dynamic hem lift on striking thigh)
  const shortsHalfW = 7.4 * app.shoulderScale * app.waistScale * s;
  const shortsTopY = -22.2 * s;
  const shortsBotY = -12.6 * s;
  const hemLiftL = isLeftKick ? safeWave * 3.8 * s : readyCue === 'left' ? antSmooth * 1.4 * s : 0;
  const hemLiftR = isRightKick || isFlickKick ? safeWave * 3.8 * s : readyCue === 'right' ? antSmooth * 1.4 * s : 0;

  ctx.fillStyle = kit.shortsBase;
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(-shortsHalfW, shortsTopY);
  ctx.lineTo(shortsHalfW, shortsTopY);
  ctx.lineTo(shortsHalfW * 1.15 + hemLiftR * 0.45, shortsBotY - hemLiftR * 0.55);
  ctx.lineTo(1.2 * s, shortsBotY + 0.35 * s);
  ctx.lineTo(0, shortsBotY - 1.55 * s);
  ctx.lineTo(-1.2 * s, shortsBotY + 0.35 * s);
  ctx.lineTo(-shortsHalfW * 1.15 - hemLiftL * 0.45, shortsBotY - hemLiftL * 0.55);
  ctx.closePath();
  ctx.fill();

  if (medDetail) {
    ctx.fillStyle = kit.shortsShade;
    ctx.beginPath();
    ctx.moveTo(-shortsHalfW, shortsTopY);
    ctx.lineTo(-shortsHalfW * 0.15, shortsTopY);
    ctx.lineTo(-shortsHalfW * 0.12, shortsBotY);
    ctx.lineTo(-shortsHalfW * 1.12, shortsBotY - hemLiftL * 0.55);
    ctx.closePath();
    ctx.fill();
    if (highDetail) {
      ctx.strokeStyle = kit.shortsTrim;
      ctx.lineWidth = Math.max(0.95, 1.25 * s);
      ctx.beginPath();
      ctx.moveTo(-shortsHalfW * 0.96, shortsTopY + 1.0 * s);
      ctx.lineTo(-shortsHalfW * 1.06 - hemLiftL * 0.35, shortsBotY - hemLiftL * 0.55 - 0.8 * s);
      ctx.moveTo(shortsHalfW * 0.96, shortsTopY + 1.0 * s);
      ctx.lineTo(shortsHalfW * 1.06 + hemLiftR * 0.35, shortsBotY - hemLiftR * 0.55 - 0.8 * s);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.stroke();

  // 4. Expressive Balancing Arms (flow smoothly with rhythm, anticipate cue, flare on kicks/flicks)
  const armWave = Math.sin(timeSec * rhythmRate * 0.5) * (1.8 + comboHype * 1.3) * s;
  const armFlare =
    isFlickKick
      ? (14.8 + flickVariant * 1.4) * safeWave
      : isLeftKick || isRightKick
        ? 7.8 * safeWave
        : antSmooth * (readyCue === 'flick' ? 5.2 : 3.4) + comboHype * 2.8;
  const shY = (slumpAmt > 0 ? -32.0 : -33.6 + breathOffset + squashWave * 0.9) * s;

  const lShX = -6.8 * app.shoulderScale * s;
  const lElX = (-12.2 - (isLeftKick ? 3.1 : isRightKick ? 1.8 : antSmooth * 1.1) * (activeMove ? safeWave : 1) - (isFlickKick ? 3.2 * safeWave : 0)) * s;
  const lElY = (-29.4 - armFlare * 0.68 + slumpAmt * 4.4) * s - armWave * 0.4;
  const lHandX = (-16.8 - (isLeftKick ? 5.0 : isRightKick ? 2.8 : antSmooth * 1.8) * (activeMove ? safeWave : 1) - (isFlickKick ? 4.4 * safeWave : 0)) * s;
  const lHandY = (-25.2 - armFlare * 1.08 + slumpAmt * 6.8) * s - armWave * 0.72;

  const rShX = 6.8 * app.shoulderScale * s;
  const rElX = (12.2 + (isRightKick ? 3.1 : isLeftKick ? 1.8 : antSmooth * 1.1) * (activeMove ? safeWave : 1) + (isFlickKick ? 3.2 * safeWave : 0)) * s;
  const rElY = (-29.4 - armFlare * 0.68 + slumpAmt * 4.4) * s + armWave * 0.4;
  const rHandX = (16.8 + (isRightKick ? 5.0 : isLeftKick ? 2.8 : antSmooth * 1.8) * (activeMove ? safeWave : 1) + (isFlickKick ? 4.4 * safeWave : 0)) * s;
  const rHandY = (-25.2 - armFlare * 1.08 + slumpAmt * 6.8) * s + armWave * 0.72;

  drawAnatomicalArm(ctx, lShX, shY, lElX, lElY, lHandX, lHandY, s, app, kit, false, lookSign > 0, highDetail);

  // 5. Anatomical Torso & Club Kit with subtle counter-rotation twist
  const twistOffset = torsoShiftX * 0.32 + Math.sin(timeSec * rhythmRate * 0.5) * 0.5 * s;
  drawTorsoAndKit(
    ctx,
    s,
    lookSign,
    app,
    kit,
    number,
    false,
    breathOffset + squashWave * 0.7,
    twistOffset,
    highDetail,
    false
  );

  // Front arm
  drawAnatomicalArm(ctx, rShX, shY, rElX, rElY, rHandX, rHandY, s, app, kit, false, lookSign < 0, highDetail);

  // 6. Modeled Head, Face & Hair tracking the ball both horizontally AND vertically
  const headDropY =
    slumpAmt > 0
      ? 2.8 * slumpAmt * s
      : (-lookUp * 1.85 + squashWave * 0.8 + breathOffset * 0.55 - (isFlickKick ? 0.9 * safeWave : 0)) * s;
  drawHeadAndFace(
    ctx,
    lookSign * (0.65 + Math.abs(ballLookX) * 0.45) * s,
    -43.2 * s + headDropY,
    lookSign,
    s,
    app,
    isCelebrating,
    highDetail
  );

  ctx.restore();
}

