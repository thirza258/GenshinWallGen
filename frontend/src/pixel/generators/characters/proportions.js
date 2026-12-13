// Character anatomy. Every part is derived from one coherent layout so changing
// the head-to-body ratio, build or limb lengths reflows clothing, anchors and
// the animation rig together.
export const PROPORTION_PRESETS = {
  chibi: {
    label: "Chibi",
    headBodyRatio: 2.7,
    headWidth: 64,
    headHeight: 60,
    neckLength: 18,
    shoulderWidth: 46,
    chestWidth: 48,
    waistWidth: 44,
    hipWidth: 48,
    torsoLength: 44,
    armLength: 42,
    legLength: 38,
    handSize: 54,
    footSize: 54,
  },
  "super-deformed": {
    label: "Super-deformed",
    headBodyRatio: 3.5,
    headWidth: 60,
    headHeight: 57,
    neckLength: 26,
    shoulderWidth: 48,
    chestWidth: 50,
    waistWidth: 46,
    hipWidth: 50,
    torsoLength: 46,
    armLength: 44,
    legLength: 42,
    handSize: 50,
    footSize: 50,
  },
  "anime-rpg": {
    label: "Anime RPG",
    headBodyRatio: 5.7,
    headWidth: 55,
    headHeight: 52,
    neckLength: 36,
    shoulderWidth: 52,
    chestWidth: 52,
    waistWidth: 46,
    hipWidth: 52,
    torsoLength: 50,
    armLength: 52,
    legLength: 52,
    handSize: 45,
    footSize: 46,
  },
  "standard-anime": {
    label: "Standard anime",
    headBodyRatio: 6.7,
    headWidth: 51,
    headHeight: 49,
    neckLength: 42,
    shoulderWidth: 54,
    chestWidth: 53,
    waistWidth: 45,
    hipWidth: 52,
    torsoLength: 51,
    armLength: 55,
    legLength: 56,
    handSize: 44,
    footSize: 46,
  },
  "tall-anime": {
    label: "Tall anime",
    headBodyRatio: 7.6,
    headWidth: 48,
    headHeight: 47,
    neckLength: 48,
    shoulderWidth: 56,
    chestWidth: 54,
    waistWidth: 44,
    hipWidth: 51,
    torsoLength: 52,
    armLength: 58,
    legLength: 60,
    handSize: 42,
    footSize: 45,
  },
};

export const PROPORTION_SCHEMA = [
  { key: "proportionPreset", label: "Proportion preset", type: "select", options: ["custom", ...Object.keys(PROPORTION_PRESETS)], default: "anime-rpg", group: "Proportions", tier: "basic" },
  { key: "headBodyRatio", label: "Head-to-body ratio", type: "range", min: 2, max: 8, step: 0.1, default: 5.7, unit: " heads", group: "Proportions", tier: "basic" },
  { key: "headWidth", label: "Head width", type: "range", min: 0, max: 100, step: 1, default: 55, group: "Proportions", tier: "basic" },
  { key: "headHeight", label: "Head height", type: "range", min: 0, max: 100, step: 1, default: 52, group: "Proportions", tier: "advanced" },
  { key: "height", label: "Overall height", type: "range", min: 0, max: 100, step: 1, default: 58, group: "Proportions", tier: "basic" },
  { key: "neckLength", label: "Neck length", type: "range", min: 0, max: 100, step: 1, default: 36, group: "Proportions", tier: "advanced" },
  { key: "neckWidth", label: "Neck thickness", type: "range", min: 0, max: 100, step: 1, default: 44, group: "Proportions", tier: "advanced" },
  { key: "shoulderWidth", label: "Shoulder width", type: "range", min: 0, max: 100, step: 1, default: 52, group: "Proportions", tier: "basic" },
  { key: "shoulderSlope", label: "Shoulder slope", type: "range", min: 0, max: 100, step: 1, default: 48, group: "Proportions", tier: "expert" },
  { key: "chestWidth", label: "Chest proportions", type: "range", min: 0, max: 100, step: 1, default: 52, group: "Proportions", tier: "advanced" },
  { key: "waistWidth", label: "Waist proportions", type: "range", min: 0, max: 100, step: 1, default: 46, group: "Proportions", tier: "advanced" },
  { key: "hipWidth", label: "Hip width", type: "range", min: 0, max: 100, step: 1, default: 52, group: "Proportions", tier: "advanced" },
  { key: "torsoLength", label: "Torso length", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Proportions", tier: "advanced" },
  { key: "armLength", label: "Arm length", type: "range", min: 0, max: 100, step: 1, default: 52, group: "Proportions", tier: "basic" },
  { key: "armThickness", label: "Arm thickness", type: "range", min: 0, max: 100, step: 1, default: 44, group: "Proportions", tier: "advanced" },
  { key: "legLength", label: "Leg length", type: "range", min: 0, max: 100, step: 1, default: 52, group: "Proportions", tier: "basic" },
  { key: "legThickness", label: "Leg thickness", type: "range", min: 0, max: 100, step: 1, default: 48, group: "Proportions", tier: "advanced" },
  { key: "handSize", label: "Hand size", type: "range", min: 0, max: 100, step: 1, default: 45, group: "Proportions", tier: "advanced" },
  { key: "footSize", label: "Foot size", type: "range", min: 0, max: 100, step: 1, default: 46, group: "Proportions", tier: "advanced" },
  { key: "muscle", label: "Muscle definition", type: "range", min: 0, max: 100, step: 1, default: 35, group: "Proportions", tier: "advanced" },
  { key: "softness", label: "Body softness", type: "range", min: 0, max: 100, step: 1, default: 55, group: "Proportions", tier: "advanced" },
  { key: "headSize", label: "Head size (legacy)", type: "range", min: 0, max: 100, step: 1, default: 38, group: "Proportions", tier: "expert" },
  { key: "limbProportion", label: "Limb proportions", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Proportions", tier: "expert" },
  { key: "leftArmLength", label: "Left arm length", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Left / right", tier: "expert" },
  { key: "rightArmLength", label: "Right arm length", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Left / right", tier: "expert" },
  { key: "leftArmThickness", label: "Left arm thickness", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Left / right", tier: "expert" },
  { key: "rightArmThickness", label: "Right arm thickness", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Left / right", tier: "expert" },
  { key: "leftLegLength", label: "Left leg length", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Left / right", tier: "expert" },
  { key: "rightLegLength", label: "Right leg length", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Left / right", tier: "expert" },
  { key: "leftLegThickness", label: "Left leg thickness", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Left / right", tier: "expert" },
  { key: "rightLegThickness", label: "Right leg thickness", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Left / right", tier: "expert" },
];

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function proportionPresetValues(name) {
  return PROPORTION_PRESETS[name] ? { ...PROPORTION_PRESETS[name] } : null;
}

export function bodyLayout(values, width, height, options = {}) {
  const { age = "young-adult" } = options;
  const ageScale = {
    child: 0.66,
    teen: 0.86,
    "young-adult": 1,
    adult: 1,
    elder: 0.94,
  }[age] || 1;
  const available = Math.max(6, height - 4);
  const targetH = Math.max(
    5,
    Math.min(available, available * (0.84 + (values.height / 100) * 0.12) * ageScale),
  );
  // The legacy headSize slider nudges the ratio without overriding the explicit
  // head-to-body control. This keeps old presets visually familiar.
  const headSizeBias = ((Number(values.headSize ?? 38) - 38) / 100) * 0.9;
  const bodyHeads = clamp(
    Number(values.headBodyRatio ?? 5.7) - headSizeBias,
    2,
    8,
  );
  const headShape = 0.94 + (Number(values.headHeight ?? 52) / 100) * 0.12;
  const rawHeadH = (targetH / bodyHeads) * headShape;
  const headH = Math.max(2, Math.min(targetH * 0.64, rawHeadH));
  const neckH = Math.max(
    0,
    Math.min(targetH - headH - 3, targetH * (0.012 + (values.neckLength / 100) * 0.032)),
  );
  const remaining = Math.max(4, targetH - headH - neckH);
  const torsoShare = clamp(0.4 + (Number(values.torsoLength) / 100) * 0.16, 0.38, 0.58);
  const torsoH = Math.max(2, remaining * torsoShare);
  const legH = Math.max(2, remaining - torsoH);
  const headW = Math.max(
    2,
    Math.min(width * 0.76, headH * (0.78 + (Number(values.headWidth ?? 55) / 100) * 0.24)),
  );
  // Anime heroes read better with shoulders roughly 1.4–1.7 head widths wide.
  const shoulderBias = 0.16 + (Number(values.shoulderWidth) / 100) * 0.16;
  const shoulderW = Math.max(
    3,
    Math.min(width * 0.86, targetH * shoulderBias),
  );
  const chestW = Math.max(
    2,
    Math.min(shoulderW, targetH * (0.12 + (Number(values.chestWidth) / 100) * 0.12)),
  );
  const hipW = Math.max(
    2,
    Math.min(width * 0.78, targetH * (0.12 + (Number(values.hipWidth) / 100) * 0.11)),
  );
  const waistW = Math.max(
    2,
    Math.min(chestW, hipW, targetH * (0.102 + (Number(values.waistWidth) / 100) * 0.088)),
  );
  const neckW = Math.max(
    1,
    Math.min(shoulderW * 0.26, targetH * (0.018 + (Number(values.neckWidth) / 100) * 0.026)),
  );
  const armTotal = Math.max(
    3,
    targetH * (0.285 + (Number(values.armLength) / 100) * 0.145),
  );
  const armThickness = Math.max(
    1,
    Math.min(shoulderW * 0.3, targetH * (0.021 + (Number(values.armThickness) / 100) * 0.035)),
  );
  const handSize = Math.max(
    1,
    targetH * (0.016 + (Number(values.handSize) / 100) * 0.027),
  );
  const upperArmLen = Math.max(1, armTotal * 0.46);
  const forearmLen = Math.max(1, armTotal * 0.38);
  const legThickness = Math.max(
    1,
    Math.min(hipW * 0.35, targetH * (0.027 + (Number(values.legThickness) / 100) * 0.039)),
  );
  const footH = Math.max(
    1,
    legH * 0.072 + (Number(values.footSize) / 100) * targetH * 0.014,
  );
  const footLen = Math.max(2, targetH * (0.035 + (Number(values.footSize) / 100) * 0.038));
  const thighLen = Math.max(1, (legH - footH) * 0.52);
  const shinLen = Math.max(1, legH - footH - thighLen);
  // Leave a little breathing room beneath the soles instead of clipping them
// against the canvas edge.
  const groundY = Math.max(4, height - 3);
  const headTop = groundY - targetH;
  const torsoTop = headTop + headH + neckH;
  const torsoBottom = torsoTop + torsoH;
  const hipY = torsoBottom;
  const shoulderSlope = 0.08 + (Number(values.shoulderSlope ?? 48) / 100) * 0.09;
  const shoulderY = torsoTop + torsoH * shoulderSlope;
  const centerX = Math.round(width / 2);
  // Arms hang from the outer shoulder rim, not across the middle of the chest.
  // The slight overlap keeps the joint connected at every resolution.
  const shoulderOuter = Math.max(1, shoulderW * 0.5 + armThickness * 0.32);
  const sideFactor = (value) => 0.8 + (Number(value ?? 50) / 100) * 0.4;
  const leftUpper = upperArmLen * sideFactor(values.leftArmLength);
  const rightUpper = upperArmLen * sideFactor(values.rightArmLength);
  const leftFore = forearmLen * sideFactor(values.leftArmLength);
  const rightFore = forearmLen * sideFactor(values.rightArmLength);
  const leftArmThickness = armThickness * sideFactor(values.leftArmThickness);
  const rightArmThickness = armThickness * sideFactor(values.rightArmThickness);
  const leftLegThickness = legThickness * sideFactor(values.leftLegThickness);
  const rightLegThickness = legThickness * sideFactor(values.rightLegThickness);
  const ankleY = groundY - footH;
  const maxThigh = Math.max(1, ankleY - hipY - 1);
  const leftThigh = Math.min(maxThigh, thighLen * sideFactor(values.leftLegLength));
  const rightThigh = Math.min(maxThigh, thighLen * sideFactor(values.rightLegLength));
  const leftShin = Math.max(1, ankleY - (hipY + leftThigh));
  const rightShin = Math.max(1, ankleY - (hipY + rightThigh));
  const viewScale = values.view === "side" ? 0.86 : 1;
  return {
    width,
    height,
    canvasW: width,
    canvasH: height,
    groundY,
    targetH,
    bodyHeads,
    headRatioActual: headH / Math.max(1, targetH),
    headTop,
    headH,
    headW: headW * viewScale,
    neckH,
    neckW: Math.max(1, neckW * viewScale),
    torsoTop,
    torsoBottom,
    torsoH,
    shoulderW: shoulderW * viewScale,
    chestW: chestW * viewScale,
    waistW: waistW * viewScale,
    hipW: hipW * viewScale,
    hipY,
    shoulderY,
    centerX,
    arm: {
      thickness: armThickness,
      upperLen: upperArmLen,
      foreLen: forearmLen,
      handSize,
      length: armTotal,
      left: {
        x: Math.max(1, Math.round(centerX - shoulderOuter * viewScale)),
        shoulderY,
        thickness: leftArmThickness,
        upperLen: leftUpper,
        foreLen: leftFore,
        elbowY: shoulderY + leftUpper,
        wristY: shoulderY + leftUpper + leftFore,
      },
      right: {
        x: Math.min(width - 1, Math.round(centerX + shoulderOuter * viewScale)),
        shoulderY,
        thickness: rightArmThickness,
        upperLen: rightUpper,
        foreLen: rightFore,
        elbowY: shoulderY + rightUpper,
        wristY: shoulderY + rightUpper + rightFore,
      },
    },
    leg: {
      thickness: legThickness,
      thighLen,
      shinLen,
      footH,
      footLen,
      left: {
        x: Math.max(1, Math.round(centerX - hipW * 0.28 * viewScale)),
        hipY,
        thickness: leftLegThickness,
        thighLen: leftThigh,
        shinLen: leftShin,
        kneeY: hipY + leftThigh,
        ankleY,
      },
      right: {
        x: Math.min(width - 1, Math.round(centerX + hipW * 0.28 * viewScale)),
        hipY,
        thickness: rightLegThickness,
        thighLen: rightThigh,
        shinLen: rightShin,
        kneeY: hipY + rightThigh,
        ankleY,
      },
    },
    ageScale,
    shoulders: values.shoulderWidth / 100,
    hipBalance: values.hipWidth / 100,
    muscle: values.muscle / 100,
    softness: values.softness / 100,
    limbProportion: values.limbProportion / 100,
    faceWidth: clamp(0.8 + (values.chestWidth / 100) * 0.1, 0.75, 0.95),
  };
}

export function torsoProfile(layout, rows = null) {
  const count = Math.max(2, Math.round(rows ?? layout.torsoH));
  const profile = [];
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    let width;
    if (t < 0.16)
      width = layout.shoulderW + (layout.chestW - layout.shoulderW) * (t / 0.16);
    else if (t < 0.58) {
      const waistT = (t - 0.16) / 0.42;
      width = layout.chestW + (layout.waistW - layout.chestW) * Math.pow(waistT, 0.82);
    } else {
      const hipT = (t - 0.58) / 0.36;
      width = layout.waistW + (layout.hipW - layout.waistW) * (1 - Math.pow(1 - hipT, 1.45));
    }
    width *= 1 + (layout.muscle - 0.5) * (t < 0.25 ? 0.14 : -0.04);
    width *= 1 + (layout.softness - 0.5) * (t > 0.55 ? 0.1 : 0);
    // Slightly narrow the waist visual line and widen the shoulder cap.
    if (t < 0.08) width *= 1.03;
    profile.push(Math.max(2, width));
  }
  return profile;
}

export function limbProfile(length, thickness, { muscle = 0.4, top = 1, bottom = 0.72 } = {}) {
  const count = Math.max(1, Math.round(length));
  return Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const bulge = Math.sin(t * Math.PI) * muscle * 0.2;
    const taper = top + (bottom - top) * t;
    return Math.max(1, thickness * (taper + bulge));
  });
}

export function headProfile(layout, face = {}) {
  const { faceShape = "oval", jawWidth = 50, chinLength = 50, cheeks = 50 } = face;
  const count = Math.max(2, Math.round(layout.headH));
  const half = layout.headW / 2;
  return Array.from({ length: count }, (_, i) => {
    const t = i / Math.max(1, count - 1);
    let factor;
    if (faceShape === "round") factor = Math.pow(Math.sin(Math.PI * t), 0.5);
    else if (faceShape === "square")
      factor = Math.min(1, Math.sin(Math.PI * t) * 1.65 + 0.28);
    else if (faceShape === "heart")
      factor =
        Math.sin(Math.PI * Math.min(1, t * 1.5)) *
        (t > 0.6 ? 1 - (t - 0.6) * (0.6 + (60 - chinLength) / 150) : 1);
    else if (faceShape === "diamond")
      factor =
        Math.sin(Math.PI * t) * (0.66 + Math.abs(t - 0.5) * 0.5) *
        (t > 0.64 ? 1 - (t - 0.64) * 0.9 : 1);
    else if (faceShape === "soft")
      factor = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.02)), 0.6);
    else factor = Math.pow(Math.sin(Math.PI * t), 0.72);
    // Adult anime faces taper toward a small chin; jawWidth controls how much.
    if (t > 0.53) factor *= 0.74 + (jawWidth / 100) * 0.36;
    if (t > 0.6)
      factor *= 1 - ((t - 0.6) / 0.4) * (0.42 + (1 - chinLength / 100) * 0.22);
    if (t > 0.26 && t < 0.76) factor *= 1 + (cheeks / 100 - 0.5) * 0.14;
    // A narrow crown reads as a designed head rather than a circle.
    if (t < 0.2) factor *= 0.82 + t * 0.9;
    return Math.max(1, half * factor);
  });
}

export function anchorFor(layout, name) {
  switch (name) {
    case "head":
      return { x: layout.centerX, y: layout.torsoTop - layout.neckH };
    case "neck":
      return { x: layout.centerX, y: layout.torsoTop - layout.neckH };
    case "shoulder-left":
      return { x: layout.arm.left.x, y: layout.arm.left.shoulderY };
    case "shoulder-right":
      return { x: layout.arm.right.x, y: layout.arm.right.shoulderY };
    case "elbow-left":
      return { x: layout.arm.left.x, y: layout.arm.left.elbowY };
    case "elbow-right":
      return { x: layout.arm.right.x, y: layout.arm.right.elbowY };
    case "wrist-left":
      return { x: layout.arm.left.x, y: layout.arm.left.wristY };
    case "wrist-right":
      return { x: layout.arm.right.x, y: layout.arm.right.wristY };
    case "hip-left":
      return { x: layout.leg.left.x, y: layout.leg.left.hipY };
    case "hip-right":
      return { x: layout.leg.right.x, y: layout.leg.right.hipY };
    case "knee-left":
      return { x: layout.leg.left.x, y: layout.leg.left.kneeY };
    case "knee-right":
      return { x: layout.leg.right.x, y: layout.leg.right.kneeY };
    case "ankle-left":
      return { x: layout.leg.left.x, y: layout.leg.left.ankleY };
    case "ankle-right":
      return { x: layout.leg.right.x, y: layout.leg.right.ankleY };
    case "torso-top":
      return { x: layout.centerX, y: layout.torsoTop };
    case "torso-bottom":
      return { x: layout.centerX, y: layout.torsoBottom };
    default:
      return { x: layout.centerX, y: layout.torsoTop };
  }
}