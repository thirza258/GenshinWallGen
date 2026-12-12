// Parametric character proportions. Every body part is drawn from the same
// anchor layout, so changing a proportion reflows clothing and attached parts.
export const PROPORTION_SCHEMA = [
  { key: "height", label: "Height", type: "range", min: 0, max: 100, step: 1, default: 58, group: "Proportions", tier: "basic" },
  { key: "headSize", label: "Head size", type: "range", min: 0, max: 100, step: 1, default: 38, group: "Proportions", tier: "basic" },
  { key: "shoulderWidth", label: "Shoulder width", type: "range", min: 0, max: 100, step: 1, default: 52, group: "Proportions", tier: "basic" },
  { key: "chestWidth", label: "Chest proportions", type: "range", min: 0, max: 100, step: 1, default: 52, group: "Proportions", tier: "advanced" },
  { key: "waistWidth", label: "Waist width", type: "range", min: 0, max: 100, step: 1, default: 46, group: "Proportions", tier: "advanced" },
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
  { key: "neckLength", label: "Neck length", type: "range", min: 0, max: 100, step: 1, default: 36, group: "Proportions", tier: "advanced" },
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

export function bodyLayout(values, width, height, options = {}) {
  const { age = "young-adult" } = options;
  const ageScale = {
    child: 0.66,
    teen: 0.86,
    "young-adult": 1,
    adult: 1,
    elder: 0.94,
  }[age] || 1;
  const available = Math.max(6, height - 2);
  const targetH = Math.max(
    5,
    Math.min(available, available * (0.84 + (values.height / 100) * 0.12) * ageScale),
  );
  const headRatio = 0.17 + (values.headSize / 100) * 0.16;
  const neckRatio = 0.012 + (values.neckLength / 100) * 0.035;
  const torsoRatio = 0.25 + (values.torsoLength / 100) * 0.14;
  const legRatio = 0.32 + (values.legLength / 100) * 0.16;
  const total = headRatio + neckRatio + torsoRatio + legRatio;
  const scale = targetH / total;
  const headH = Math.max(2, headRatio * scale);
  const neckH = Math.max(0, neckRatio * scale);
  const torsoH = Math.max(2, torsoRatio * scale);
  const legH = Math.max(2, targetH - headH - neckH - torsoH);
  const headW = Math.max(2, Math.min(width * 0.72, headH * 0.86));
  const shoulderW = Math.max(
    3,
    Math.min(width * 0.82, targetH * (0.13 + (values.shoulderWidth / 100) * 0.14)),
  );
  const chestW = Math.max(
    2,
    Math.min(shoulderW, targetH * (0.11 + (values.chestWidth / 100) * 0.12)),
  );
  const hipW = Math.max(
    2,
    Math.min(width * 0.72, targetH * (0.1 + (values.hipWidth / 100) * 0.1)),
  );
  const waistW = Math.max(
    2,
    Math.min(chestW, hipW, targetH * (0.09 + (values.waistWidth / 100) * 0.075)),
  );
  const neckW = Math.max(1, shoulderW * 0.22);
  const armTotal = Math.max(3, targetH * (0.29 + (values.armLength / 100) * 0.14));
  const armThickness = Math.max(
    1,
    Math.min(shoulderW * 0.32, targetH * (0.022 + (values.armThickness / 100) * 0.037)),
  );
  const handSize = Math.max(1, targetH * (0.018 + (values.handSize / 100) * 0.03));
  const upperArmLen = Math.max(1, armTotal * 0.46);
  const forearmLen = Math.max(1, armTotal * 0.37);
  const legThickness = Math.max(
    1,
    Math.min(hipW * 0.36, targetH * (0.028 + (values.legThickness / 100) * 0.04)),
  );
  const footH = Math.max(1, legH * 0.075 + (values.footSize / 100) * targetH * 0.012);
  const footLen = Math.max(2, targetH * (0.035 + (values.footSize / 100) * 0.04));
  const thighLen = Math.max(1, (legH - footH) * 0.52);
  const shinLen = Math.max(1, legH - footH - thighLen);
  const groundY = height - 1;
  const headTop = groundY - targetH;
  const torsoTop = headTop + headH + neckH;
  const torsoBottom = torsoTop + torsoH;
  const hipY = torsoBottom;
  const shoulderY = torsoTop + torsoH * 0.13;
  const centerX = Math.round(width / 2);
  const armBaseX = Math.min(
    width - 1,
    Math.max(0, centerX + shoulderW * 0.42),
  );
  const leftHipX = Math.max(1, Math.round(centerX - hipW * 0.28));
  const rightHipX = Math.min(width - 1, Math.round(centerX + hipW * 0.28));
  const leftShoulderX = Math.max(1, Math.round(centerX - armBaseX + centerX));
  void leftShoulderX;
  const shoulderOuter = Math.max(1, shoulderW * 0.4);
  const leftArmX = Math.max(1, Math.round(centerX - shoulderOuter));
  const rightArmX = Math.min(width - 1, Math.round(centerX + shoulderOuter));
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
  return {
    width,
    height,
    canvasW: width,
    canvasH: height,
    groundY,
    targetH,
    headTop,
    headH,
    headW,
    neckH,
    neckW,
    torsoTop,
    torsoBottom,
    torsoH,
    shoulderW,
    chestW,
    waistW,
    hipW,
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
        x: leftArmX,
        shoulderY,
        thickness: leftArmThickness,
        upperLen: leftUpper,
        foreLen: leftFore,
        elbowY: shoulderY + leftUpper,
        wristY: shoulderY + leftUpper + leftFore,
      },
      right: {
        x: rightArmX,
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
        x: leftHipX,
        hipY,
        thickness: leftLegThickness,
        thighLen: leftThigh,
        shinLen: leftShin,
        kneeY: hipY + leftThigh,
        ankleY,
      },
      right: {
        x: rightHipX,
        hipY,
        thickness: rightLegThickness,
        thighLen: rightThigh,
        shinLen: rightShin,
        kneeY: hipY + rightThigh,
        ankleY,
      },
    },
    ageScale,
    // Signed distance helpers used by clothing.
    shoulderBalance: values.shoulderWidth / 100,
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
    if (t < 0.2)
      width = layout.shoulderW + (layout.chestW - layout.shoulderW) * (t / 0.2);
    else if (t < 0.62)
      width = layout.chestW + (layout.waistW - layout.chestW) * ((t - 0.2) / 0.42);
    else
      width = layout.waistW + (layout.hipW - layout.waistW) * ((t - 0.62) / 0.38);
    // Muscle adds a subtle shoulder taper; softness rounds the hips.
    width *= 1 + (layout.muscle - 0.5) * (t < 0.25 ? 0.12 : -0.04);
    width *= 1 + (layout.softness - 0.5) * (t > 0.6 ? 0.08 : 0);
    profile.push(Math.max(2, width));
  }
  return profile;
}

export function limbProfile(length, thickness, { muscle = 0.4, top = 1, bottom = 0.72 } = {}) {
  const count = Math.max(1, Math.round(length));
  return Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const bulge = Math.sin(t * Math.PI) * muscle * 0.18;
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
    else if (faceShape === "square") factor = Math.min(1, Math.sin(Math.PI * t) * 1.5 + 0.25);
    else if (faceShape === "heart")
      factor =
        Math.sin(Math.PI * Math.min(1, t * 1.5)) *
        (t > 0.62 ? 1 - (t - 0.62) * (0.6 + (60 - chinLength) / 150) : 1);
    else factor = Math.pow(Math.sin(Math.PI * t), 0.72);
    if (t > 0.55) factor *= 0.78 + (jawWidth / 100) * 0.34;
    if (t > 0.62) factor *= 1 - (t - 0.62) * (1 - chinLength / 100) * 0.55;
    if (t > 0.3 && t < 0.72) factor *= 1 + (cheeks / 100 - 0.5) * 0.12;
    return Math.max(1, half * factor);
  });
}

export function anchorFor(layout, name) {
  switch (name) {
    case "head":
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