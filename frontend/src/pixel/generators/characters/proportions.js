// Character anatomy. Every part is derived from one coherent layout so changing
// the head-to-body ratio, build or limb lengths reflows clothing, anchors and
// the animation rig together.
export const PROPORTION_PRESETS = {
  chibi: {
    label: "Chibi",
    headBodyRatio: 2.4,
    headWidth: 66,
    headHeight: 54,
    neckLength: 10,
    shoulderWidth: 46,
    chestWidth: 48,
    waistWidth: 50,
    hipWidth: 52,
    torsoLength: 54,
    armLength: 42,
    legLength: 38,
    handSize: 58,
    footSize: 60,
  },
  "super-deformed": {
    label: "Super-deformed",
    headBodyRatio: 3.2,
    headWidth: 60,
    headHeight: 54,
    neckLength: 20,
    shoulderWidth: 48,
    chestWidth: 50,
    waistWidth: 48,
    hipWidth: 52,
    torsoLength: 52,
    armLength: 46,
    legLength: 44,
    handSize: 52,
    footSize: 54,
  },
  "anime-rpg": {
    label: "Anime RPG",
    headBodyRatio: 4.2,
    headWidth: 55,
    headHeight: 52,
    neckLength: 34,
    shoulderWidth: 52,
    chestWidth: 52,
    waistWidth: 46,
    hipWidth: 52,
    torsoLength: 50,
    armLength: 50,
    legLength: 52,
    handSize: 46,
    footSize: 48,
  },
  "standard-anime": {
    label: "Standard anime",
    headBodyRatio: 5.8,
    headWidth: 50,
    headHeight: 50,
    neckLength: 44,
    shoulderWidth: 55,
    chestWidth: 53,
    waistWidth: 43,
    hipWidth: 51,
    torsoLength: 46,
    armLength: 54,
    legLength: 62,
    handSize: 44,
    footSize: 45,
  },
  "tall-anime": {
    label: "Tall anime",
    headBodyRatio: 7.4,
    headWidth: 46,
    headHeight: 48,
    neckLength: 54,
    shoulderWidth: 58,
    chestWidth: 54,
    waistWidth: 40,
    hipWidth: 49,
    torsoLength: 42,
    armLength: 58,
    legLength: 72,
    handSize: 42,
    footSize: 44,
  },
};

export const PROPORTION_SCHEMA = [
  { key: "proportionPreset", label: "Proportion preset", type: "select", options: ["custom", ...Object.keys(PROPORTION_PRESETS)], default: "anime-rpg", group: "Proportions", tier: "basic" },
  { key: "headBodyRatio", label: "Head-to-body ratio", type: "range", min: 2, max: 8, step: 0.1, default: 4.2, unit: " heads", group: "Proportions", tier: "basic" },
  { key: "headWidth", label: "Head width", type: "range", min: 0, max: 100, step: 1, default: 55, group: "Proportions", tier: "basic" },
  { key: "headHeight", label: "Head height", type: "range", min: 0, max: 100, step: 1, default: 52, group: "Proportions", tier: "advanced" },
  { key: "height", label: "Overall height", type: "range", min: 0, max: 100, step: 1, default: 58, group: "Proportions", tier: "basic" },
  { key: "neckLength", label: "Neck length", type: "range", min: 0, max: 100, step: 1, default: 34, group: "Proportions", tier: "advanced" },
  { key: "neckWidth", label: "Neck thickness", type: "range", min: 0, max: 100, step: 1, default: 44, group: "Proportions", tier: "advanced" },
  { key: "shoulderWidth", label: "Shoulder width", type: "range", min: 0, max: 100, step: 1, default: 52, group: "Proportions", tier: "basic" },
  { key: "shoulderSlope", label: "Shoulder slope", type: "range", min: 0, max: 100, step: 1, default: 48, group: "Proportions", tier: "expert" },
  { key: "chestWidth", label: "Chest proportions", type: "range", min: 0, max: 100, step: 1, default: 52, group: "Proportions", tier: "advanced" },
  { key: "waistWidth", label: "Waist proportions", type: "range", min: 0, max: 100, step: 1, default: 46, group: "Proportions", tier: "advanced" },
  { key: "hipWidth", label: "Hip width", type: "range", min: 0, max: 100, step: 1, default: 52, group: "Proportions", tier: "advanced" },
  { key: "torsoLength", label: "Torso length", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Proportions", tier: "advanced" },
  { key: "armLength", label: "Arm length", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Proportions", tier: "basic" },
  { key: "armThickness", label: "Arm thickness", type: "range", min: 0, max: 100, step: 1, default: 44, group: "Proportions", tier: "advanced" },
  { key: "legLength", label: "Leg length", type: "range", min: 0, max: 100, step: 1, default: 52, group: "Proportions", tier: "basic" },
  { key: "legThickness", label: "Leg thickness", type: "range", min: 0, max: 100, step: 1, default: 48, group: "Proportions", tier: "advanced" },
  { key: "handSize", label: "Hand size", type: "range", min: 0, max: 100, step: 1, default: 46, group: "Proportions", tier: "advanced" },
  { key: "footSize", label: "Foot size", type: "range", min: 0, max: 100, step: 1, default: 48, group: "Proportions", tier: "advanced" },
  { key: "muscle", label: "Muscle definition", type: "range", min: 0, max: 100, step: 1, default: 35, group: "Proportions", tier: "advanced" },
  { key: "softness", label: "Body softness", type: "range", min: 0, max: 100, step: 1, default: 55, group: "Proportions", tier: "advanced" },
  { key: "headSize", label: "Head size (legacy)", type: "range", min: 0, max: 100, step: 1, default: 38, group: "Proportions", tier: "expert" },
  { key: "limbProportion", label: "Limb proportions", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Proportions", tier: "expert" },
  { key: "stanceWidth", label: "Stance width", type: "range", min: 0, max: 100, step: 1, default: 34, group: "Proportions", tier: "advanced" },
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
  if (!PROPORTION_PRESETS[name]) return null;
  const { label, ...measurements } = PROPORTION_PRESETS[name];
  void label;
  return measurements;
}

// The one canonical anatomy layout. Skin, garments, hair, accessories and rig
// joints all read these numbers; nothing downstream recomputes them. Joints are
// whole pixels, so parts meet exactly instead of leaving rounding gaps.
export function bodyLayout(values, width, height, options = {}) {
  const ageScale = options.ageScale ?? 1;
  const side = values.view === "side";
  const facing = values.facing === "right" ? 1 : -1;
  const n = (key, fallback = 50) => Number(values[key] ?? fallback) / 100;
  const groundY = Math.max(6, height - Math.max(2, Math.round(height * 0.025)));
  const available = Math.max(6, groundY - 1);
  // The legacy headSize slider nudges the ratio without overriding the explicit
  // head-to-body control. This keeps old presets visually familiar.
  const bodyHeads = clamp(
    Number(values.headBodyRatio ?? 4.2) - ((Number(values.headSize ?? 38) - 38) / 100) * 1.4,
    2,
    8,
  );
  // Tall hats, buns and afros need room above the skull. The figure only gives
  // way when its height would push them off the canvas.
  const headroom = Math.max(0, Number(options.headroom) || 0);
  // The smallest canvases cannot spare empty rows, so the figure fills them.
  const small = clamp((32 - height) / 16, 0, 1);
  const share = (0.76 + n("height") * 0.17) * (1 - small) + (0.88 + n("height") * 0.12) * small;
  // Below this many rows a face has no room for hair, eyes and skin at once.
  const headFloor = Math.max(3, Math.min(8, Math.round(height * 0.2 + 3)) - (bodyHeads > 6 ? 1 : 0));
  const targetH = clamp(
    Math.min(available * share * ageScale, available / (1 + headroom / Math.min(bodyHeads, available / headFloor))),
    6,
    available,
  );
  // The part format stops at 256 px, which must also hold hats and tall hair.
  const wantedHeadH = Math.round(Math.min(160, (targetH / bodyHeads) * (0.86 + n("headHeight", 52) * 0.27)));
  const headH = Math.max(wantedHeadH, Math.min(headFloor, Math.round(targetH * 0.55)));
  const headW = even(clamp(headH * (0.74 + n("headWidth", 55) * 0.4), 4, Math.min(160, width * 0.8)));
  const headTop = Math.round(groundY - targetH);
  const chinY = headTop + headH;
  const bodyH = Math.max(3, groundY - chinY);
  const neckH = Math.min(Math.floor(bodyH * 0.2), Math.max(0, Math.round(headH * (0.01 + n("neckLength", 34) * 0.24))));
  const torsoTop = chinY + neckH;
  const remaining = groundY - torsoTop;
  const torsoShare = clamp(0.43 + (n("torsoLength") - 0.5) * 0.3 - (n("legLength", 52) - 0.52) * 0.3, 0.26, 0.62);
  const torsoH = Math.max(2, Math.round(remaining * torsoShare));
  const hipY = torsoTop + torsoH;

  const muscle = n("muscle", 35);
  const softness = n("softness", 55);
  const shoulderW = Math.max(3, Math.min(width * 0.6, bodyH * (0.2 + n("shoulderWidth", 52) * 0.24)));
  const chestW = Math.max(3, Math.min(shoulderW * 1.26, bodyH * (0.128 + n("chestWidth", 52) * 0.32 + (muscle - 0.35) * 0.03)));
  const hipW = Math.max(3, Math.min(width * 0.6, bodyH * (0.12 + n("hipWidth", 52) * 0.3)));
  // The floor keeps an extreme hourglass from pinching the figure in two.
  const waistW = Math.max(
    2,
    Math.min(chestW, hipW) * 0.54,
    Math.min(
      Math.max(chestW, hipW) * 1.2,
      bodyH * (0.087 + n("waistWidth", 46) * 0.3 + (softness - 0.55) * 0.05),
    ),
  );
  const neckW = Math.max(2, Math.min(shoulderW * 0.44, headW * (0.2 + n("neckWidth", 44) * 0.34)));

  const limb = n("limbProportion");
  const upperShare = 0.52 + (limb - 0.5) * 0.18;
  const armTotal = Math.max(2, bodyH * (0.29 + n("armLength", 50) * 0.21));
  const armThickness = Math.max(1.6, bodyH * (0.04 + n("armThickness", 44) * 0.085));
  const legThickness = Math.max(1.8, Math.min(hipW * 0.56, bodyH * (0.058 + n("legThickness", 48) * 0.095)));
  const handSize = Math.max(1.6, bodyH * (0.036 + n("handSize", 46) * 0.075));
  const footH = Math.max(1, Math.round(bodyH * (0.034 + n("footSize", 48) * 0.036)));
  const footLen = Math.max(2, bodyH * (0.06 + n("footSize", 48) * 0.12));
  const centerX = Math.round(width / 2);
  const slope = n("shoulderSlope", 48);
  const slopeRows = torsoH * (0.045 + slope * 0.2);
  const shoulderY = Math.round(torsoTop + slopeRows + armThickness * 0.42);

  const depth = side ? 0.7 : 1;
  const sideFactor = (key) => 0.8 + n(key) * 0.4;
  const arm = { thickness: armThickness, length: armTotal, handSize };
  const leg = { thickness: legThickness, footH, footLen };
  const ankleY = groundY - footH;
  const stance = n("stanceWidth", 34);
  for (const [name, sign] of [["left", -1], ["right", 1]]) {
    const total = armTotal * sideFactor(`${name}ArmLength`);
    const elbowY = shoulderY + Math.max(1, Math.round(total * upperShare));
    const wristY = Math.max(elbowY + 1, shoulderY + Math.round(total));
    const thickness = armThickness * sideFactor(`${name}ArmThickness`);
    const near = side && sign === facing;
    // Arms pivot inside the shoulder so sleeve and torso overlap in any pose.
    // A ribcage wider than the shoulders pushes them out instead of hiding.
    const armX = side
      ? centerX - facing + (near ? 0 : facing * 2)
      : Math.round(centerX + sign * (Math.max(shoulderW, chestW * 0.97) / 2 - thickness * 0.24));
    arm[name] = {
      x: armX, shoulderY, elbowY, wristY, thickness, near,
      upperLen: elbowY - shoulderY,
      foreLen: wristY - elbowY,
    };
    const legThick = legThickness * sideFactor(`${name}LegThickness`);
    const legX = side
      ? centerX + (near ? facing : -facing) * Math.round(legThick * 0.12)
      : Math.round(centerX + sign * Math.max(legThick * 0.5, hipW * (0.17 + stance * 0.17)));
    // Unequal leg settings move the knee and shorten the free leg slightly, so
    // the character still stands on the ground line.
    const ownLength = sideFactor(`${name}LegLength`);
    const longest = Math.max(sideFactor("leftLegLength"), sideFactor("rightLegLength"));
    const footY = ankleY - Math.round((ankleY - hipY) * (1 - ownLength / longest) * 0.6);
    const legRoom = footY - hipY;
    const kneeY = hipY + clamp(Math.round(legRoom * (upperShare - 0.01) * (1 + (ownLength - 1) * 0.5)), 1, Math.max(1, legRoom - 1));
    leg[name] = {
      x: legX, hipY, kneeY, ankleY: footY, thickness: legThick, near,
      thighLen: Math.max(1, kneeY - hipY),
      shinLen: Math.max(1, footY - kneeY),
    };
  }
  return {
    width,
    height,
    canvasW: width,
    canvasH: height,
    view: values.view || "front",
    facing,
    groundY,
    // Lowest row for hanging cloth, hair and tails. The planner raises it for
    // poses that lower the figure.
    floorY: groundY,
    targetH,
    bodyH,
    bodyHeads,
    headRatioActual: headH / Math.max(1, targetH),
    // True when the head was enlarged to keep the face readable.
    headEnlarged: headH > wantedHeadH,
    headTop,
    headH,
    headW,
    neckH,
    neckW: neckW * (side ? 0.9 : 1),
    chinY,
    torsoTop,
    torsoBottom: hipY,
    torsoH,
    slopeRows,
    shoulderW: shoulderW * depth,
    chestW: chestW * (side ? 0.78 : 1),
    waistW: waistW * (side ? 0.8 : 1),
    hipW: hipW * (side ? 0.8 : 1),
    hipY,
    shoulderY,
    centerX,
    arm: { ...arm, upperLen: arm.left.upperLen, foreLen: arm.left.foreLen },
    leg: { ...leg, thighLen: leg.left.thighLen, shinLen: leg.left.shinLen },
    ageScale,
    muscle,
    softness,
    limbProportion: limb,
    upperShare,
  };
}

const smooth = (t) => t * t * (3 - 2 * t);
const even = (value) => Math.max(4, Math.round(value / 2) * 2);

// Half-width of the torso at t = 0 (neck base) … 1 (hip line).
export function torsoHalf(layout, t) {
  const shoulderT = layout.slopeRows / Math.max(1, layout.torsoH);
  const neck = layout.neckW * 0.62;
  const stops = [
    [0, Math.min(layout.shoulderW / 2, neck + layout.shoulderW * 0.06)],
    [Math.max(0.02, shoulderT), layout.shoulderW / 2],
    [Math.max(0.3, shoulderT + 0.1), layout.chestW / 2],
    [0.66, layout.waistW / 2],
    [0.94, layout.hipW / 2],
    [1.2, layout.hipW / 2],
  ];
  const at = clamp(t, 0, 1.2);
  for (let i = 1; i < stops.length; i++) {
    if (at > stops[i][0]) continue;
    const [t0, w0] = stops[i - 1];
    const [t1, w1] = stops[i];
    const local = (at - t0) / Math.max(0.001, t1 - t0);
    // The shoulder line is a straight slope; everything below it curves.
    return w0 + (w1 - w0) * (i === 1 ? Math.pow(local, 0.72) : smooth(local));
  }
  return layout.hipW / 2;
}

// Half-thickness along a whole arm (0 shoulder … 1 wrist).
export function armHalf(layout, side, s) {
  const thickness = (layout.arm[side] || layout.arm).thickness;
  const taper = 1.06 - s * (0.36 + (layout.limbProportion - 0.5) * 0.24);
  const deltoid = Math.exp(-(((s - 0.13) / 0.13) ** 2)) * (0.05 + layout.muscle * 0.3);
  const forearm = Math.exp(-(((s - 0.64) / 0.13) ** 2)) * (0.03 + layout.muscle * 0.2);
  return Math.max(0.8, (thickness / 2) * (taper + deltoid + forearm));
}

// Half-thickness along a whole leg (0 hip … 1 ankle).
export function legHalf(layout, side, s) {
  const thickness = (layout.leg[side] || layout.leg).thickness;
  const taper = 1.08 - s * (0.52 + (layout.limbProportion - 0.5) * 0.26);
  const thigh = Math.exp(-(((s - 0.18) / 0.2) ** 2)) * (0.04 + layout.softness * 0.1 + layout.muscle * 0.1);
  const calf = Math.exp(-(((s - 0.68) / 0.12) ** 2)) * (0.08 + layout.muscle * 0.16);
  return Math.max(0.9, (thickness / 2) * (taper + thigh + calf));
}

const FACE_SHAPES = {
  // cheek row, cheek width, jaw row, chin width, taper exponent
  oval: { jaw: 0.63, chin: 0.3, power: 1.55, brow: 1, cheek: 1 },
  round: { jaw: 0.7, chin: 0.46, power: 2.5, brow: 1.02, cheek: 1.06 },
  square: { jaw: 0.84, chin: 0.64, power: 2.4, brow: 0.99, cheek: 1 },
  heart: { jaw: 0.55, chin: 0.12, power: 1.06, brow: 1.06, cheek: 0.98 },
  diamond: { jaw: 0.61, chin: 0.16, power: 0.94, brow: 0.86, cheek: 1.08 },
  soft: { jaw: 0.66, chin: 0.4, power: 1.95, brow: 0.98, cheek: 1.02 },
};

export function headProfile(layout, face = {}) {
  const shape = FACE_SHAPES[face.faceShape] || FACE_SHAPES.oval;
  const jawBias = (Number(face.jawWidth ?? 50) - 50) / 50;
  const chinBias = (Number(face.chinLength ?? 50) - 50) / 50;
  const cheekBias = (Number(face.cheeks ?? 50) - 50) / 50;
  const rows = Math.max(3, Math.round(layout.headH));
  const half = layout.headW / 2;
  const jaw = clamp(shape.jaw + jawBias * 0.11 - chinBias * 0.05, 0.46, 0.92);
  const chin = clamp(shape.chin + jawBias * 0.2 - Math.max(0, chinBias) * 0.1, 0.08, 0.86);
  const power = Math.max(0.7, shape.power - chinBias * 0.5);
  // A short chin ends early; a long one uses the full head height.
  const end = clamp(1 - Math.max(0, -chinBias) * 0.09, 0.88, 1);
  return Array.from({ length: rows }, (_, i) => {
    const t = (i + 0.5) / rows;
    if (t > end) return 0;
    if (t < 0.46) {
      const dome = Math.sqrt(Math.max(0, 1 - ((0.46 - t) / 0.46) ** 2));
      const brow = 1 + (shape.brow - 1) * Math.sin((t / 0.46) * Math.PI * 0.5);
      return Math.max(1, half * Math.pow(dome, 0.86) * brow);
    }
    const cheek = 1 + (shape.cheek - 1 + cheekBias * 0.09) * Math.exp(-(((t - 0.62) / 0.12) ** 2));
    if (t <= jaw) return half * (shape.brow + (1 - shape.brow) * Math.min(1, (t - 0.46) / 0.12)) * cheek;
    const local = clamp((t - jaw) / Math.max(0.04, end - jaw), 0, 1);
    return Math.max(1, half * (chin + (1 - chin) * (1 - Math.pow(local, power))) * (1 + (cheek - 1) * (1 - local)));
  });
}
