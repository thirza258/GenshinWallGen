// Pose presets, procedural animation clips and deterministic secondary motion.
//
// Angles are degrees relative to the parent part. A positive angle swings a
// hanging limb toward the left edge of the screen. Front-view poses therefore
// mirror left and right, while side-view poses are written as "forward" angles
// and signed by the facing direction, so a character always walks forwards.
import { createRandom } from "../core/seed.js";

// Shorthand for mirrored front poses: positive values open the limb outward.
const mirrored = ({ arm = 0, forearm = 0, thigh = 0, shin = 0, foot = 0, ...rest }) => ({
  ...rest,
  "left-upper-arm": arm,
  "right-upper-arm": -arm,
  "left-forearm": forearm,
  "right-forearm": -forearm,
  "left-thigh": thigh,
  "right-thigh": -thigh,
  "left-shin": shin,
  "right-shin": -shin,
  "left-foot": foot,
  "right-foot": -foot,
});

export const POSE_PRESETS = {
  // A relaxed A-pose. Straight vertical arms make even good anatomy read as a
  // mannequin, so the default stance opens the silhouette slightly.
  standing: mirrored({ arm: 13, forearm: -5 }),
  relaxed: {
    ...mirrored({ arm: 12, forearm: -6 }),
    head: 2,
    "right-upper-arm": -20,
    "right-forearm": 34,
    "left-thigh": 6,
    "left-shin": -5,
    "left-foot": -1,
  },
  heroic: mirrored({ arm: 47, forearm: -84, thigh: 9, shin: -7, foot: -2 }),
  "hand-on-hip": {
    ...mirrored({ arm: 13, forearm: -5 }),
    head: -2,
    "right-upper-arm": -46,
    "right-forearm": 86,
    "left-thigh": 5,
    "left-shin": -4,
    "left-foot": -1,
  },
  "arms-crossed": mirrored({ arm: 15, forearm: -98, thigh: 4, shin: -3, foot: -1 }),
  guard: {
    head: 1,
    "left-upper-arm": 26,
    "left-forearm": -92,
    "right-upper-arm": -48,
    "right-forearm": -42,
    "left-thigh": 13,
    "left-shin": -10,
    "left-foot": -3,
    "right-thigh": -13,
    "right-shin": 10,
    "right-foot": 3,
  },
  shy: { ...mirrored({ arm: 9, forearm: -48, thigh: -1, shin: 3, foot: -2 }), head: 4 },
  waving: {
    ...mirrored({ arm: 12, forearm: -5 }),
    head: -3,
    "right-upper-arm": -112,
    "right-forearm": -52,
  },
  sitting: mirrored({ arm: 22, forearm: -46, thigh: 74, shin: -112, foot: 30 }),
  walking: {
    "left-upper-arm": 20,
    "right-upper-arm": -8,
    "left-forearm": -14,
    "right-forearm": 26,
    "left-thigh": 3,
    "left-shin": -3,
    "right-thigh": -12,
    "right-shin": 22,
    "right-foot": -8,
    head: -1,
  },
  running: {
    "left-upper-arm": 38,
    "left-forearm": -96,
    "right-upper-arm": -34,
    "right-forearm": -36,
    "left-thigh": 24,
    "left-shin": -46,
    "left-foot": 14,
    "right-thigh": -8,
    "right-shin": 7,
    head: -3,
  },
  jumping: { ...mirrored({ arm: 138, forearm: 14, thigh: 26, shin: -52, foot: 14 }), head: -2 },
  attacking: {
    head: 2,
    "right-upper-arm": -72,
    "right-forearm": -26,
    "left-upper-arm": 34,
    "left-forearm": -62,
    "left-thigh": 18,
    "left-shin": -13,
    "left-foot": -5,
    "right-thigh": -16,
    "right-shin": 13,
    "right-foot": 3,
  },
  kneeling: {
    "left-upper-arm": 20,
    "left-forearm": -50,
    "right-upper-arm": -18,
    "right-forearm": 24,
    "left-thigh": 40,
    "left-shin": -44,
    "left-foot": 4,
    "right-thigh": -28,
    "right-shin": 112,
    "right-foot": -40,
    head: 1,
  },
  casting: mirrored({ arm: 78, forearm: 34, thigh: 6, shin: -5, foot: -1, head: -2 }),
  victory: mirrored({ arm: 134, forearm: 24, thigh: 7, shin: -6, foot: -1, head: -3 }),
};

// Forward-positive angles for the limb nearest to the viewer and the far one.
const SIDE_POSES = {
  standing: { "near-upper-arm": -3, "near-forearm": 9, "far-upper-arm": 5, "far-forearm": 8 },
  relaxed: { "near-upper-arm": 8, "near-forearm": 26, "far-upper-arm": -6, "far-forearm": 10, "near-thigh": 5, "near-shin": -5 },
  heroic: { "near-upper-arm": -34, "near-forearm": 78, "far-upper-arm": -20, "far-forearm": 70, "near-thigh": 10, "near-shin": -5, "far-thigh": -9, "far-shin": -2 },
  "hand-on-hip": { "near-upper-arm": -36, "near-forearm": 80, "far-upper-arm": 4, "far-forearm": 10 },
  "arms-crossed": { "near-upper-arm": 16, "near-forearm": 84, "far-upper-arm": 22, "far-forearm": 88 },
  guard: { "near-upper-arm": 34, "near-forearm": 58, "far-upper-arm": 52, "far-forearm": 46, "near-thigh": -20, "near-shin": -10, "far-thigh": 24, "far-shin": -22 },
  shy: { "near-upper-arm": 12, "near-forearm": 62, "far-upper-arm": 18, "far-forearm": 60, head: 4 },
  waving: { "near-upper-arm": -3, "near-forearm": 9, "far-upper-arm": 132, "far-forearm": 26 },
  sitting: { "near-upper-arm": 24, "near-forearm": 40, "far-upper-arm": 28, "far-forearm": 40, "near-thigh": 84, "near-shin": -82, "far-thigh": 80, "far-shin": -76 },
  walking: { "near-upper-arm": -26, "near-forearm": 14, "far-upper-arm": 26, "far-forearm": 18, "near-thigh": 24, "near-shin": -7, "far-thigh": -20, "far-shin": -20 },
  running: { torso: -9, head: 6, "near-upper-arm": -44, "near-forearm": 82, "far-upper-arm": 42, "far-forearm": 74, "near-thigh": 58, "near-shin": -52, "far-thigh": -28, "far-shin": -46 },
  jumping: { torso: -4, "near-upper-arm": 118, "near-forearm": 16, "far-upper-arm": 134, "far-forearm": 12, "near-thigh": 52, "near-shin": -76, "far-thigh": -8, "far-shin": -46 },
  attacking: { torso: -6, "near-upper-arm": 86, "near-forearm": 12, "far-upper-arm": -30, "far-forearm": 34, "near-thigh": 36, "near-shin": -24, "far-thigh": -30, "far-shin": -6 },
  kneeling: { "near-upper-arm": 18, "near-forearm": 40, "far-upper-arm": 26, "far-forearm": 46, "near-thigh": 6, "near-shin": -92, "far-thigh": 86, "far-shin": -84 },
  casting: { "near-upper-arm": 78, "near-forearm": 12, "far-upper-arm": 92, "far-forearm": 10, "near-thigh": 10, "near-shin": -6, "far-thigh": -10, "far-shin": -4 },
  victory: { "near-upper-arm": 158, "near-forearm": 8, "far-upper-arm": 146, "far-forearm": 14, head: -4 },
};

export const ANIMATIONS = [
  "none",
  "idle",
  "walk",
  "run",
  "jump",
  "fall",
  "land",
  "attack",
  "dodge",
  "cast",
  "block",
  "damage",
  "hurt",
  "victory",
  "defeat",
  "wave",
  "emote",
];

export const ANIMATION_TAGS = {
  none: "idle",
  idle: "idle",
  walk: "walk",
  run: "run",
  jump: "jump",
  fall: "fall",
  land: "land",
  attack: "attack",
  dodge: "dodge",
  cast: "cast",
  block: "block",
  damage: "hurt",
  hurt: "hurt",
  victory: "victory",
  defeat: "defeat",
  wave: "wave",
  emote: "emote",
};

const PARENT_CHAIN = {
  left: ["left-hand", "left-forearm", "left-upper-arm", "torso"],
  right: ["right-hand", "right-forearm", "right-upper-arm", "torso"],
};

function poseFor(rig, values) {
  const ids = new Set(rig.map((part) => part.id));
  const pose = {};
  for (const [key, angle] of Object.entries(values))
    if (ids.has(key)) pose[key] = Math.round(angle * 10) / 10;
  return pose;
}

function sidePose(angles, facing) {
  const sign = facing === "right" ? -1 : 1;
  const near = facing === "right" ? "right" : "left";
  const far = near === "right" ? "left" : "right";
  return Object.fromEntries(
    Object.entries(angles).map(([key, angle]) => [
      key.replace(/^near-/, `${near}-`).replace(/^far-/, `${far}-`),
      angle * sign,
    ]),
  );
}

// `blade` is the weapon's angle on screen. The part itself is relative to the
// hand, so everything the arm already adds has to be taken out again.
function holdWeapon(rig, pose, blade = 0, values = {}) {
  const weapon = rig.find((part) => part.id === "weapon");
  if (!weapon) return pose;
  const chain = PARENT_CHAIN[weapon.parent.startsWith("left") ? "left" : "right"];
  const held = chain.reduce((sum, id) => sum + (pose[id] || 0), 0);
  // A blade held straight up over the head would leave the canvas. The higher
  // the hand, the further it leans the way the arm is already pointing.
  const raised = blade ? 0 : Math.min(1, Math.max(0, (Math.abs(held) - 95) / 55)) * 58 * -Math.sign(held);
  const lean = raised || (blade ? 0 : trailing(chain, pose, values));
  return { ...pose, weapon: Math.round((blade + lean - held) * 10) / 10 };
}

// In profile the far hand swings behind the body, and an upright blade would
// vanish there for a few frames. The further back the hand is, the more the
// blade trails behind the figure. A shaft sticks out on both sides anyway and
// only leans a little.
const TRAIL = { sword: 70, dagger: 70, wand: 70, axe: 70, staff: 30, spear: 30 };
function trailing([hand, forearm, upperArm, torso], pose, values) {
  const near = values?.facing === "right" ? "right" : "left";
  if (viewOf(values) !== "side" || !TRAIL[values?.weapon] || hand.startsWith(near)) return 0;
  const forward = values?.facing === "right" ? -1 : 1;
  const upper = (((pose[torso] || 0) + (pose[upperArm] || 0)) * Math.PI) / 180;
  const lower = upper + ((pose[forearm] || 0) * Math.PI) / 180;
  const ahead = ((Math.sin(upper) + Math.sin(lower)) / 2) * forward;
  return forward * TRAIL[values.weapon] * Math.min(1, Math.max(0, (0.35 - ahead) / 0.45));
}

// Side poses are written with the near arm striking. When the weapon is in the
// far hand, that arm has to do the work instead.
function strikeWithWeapon(rig, angles, facing) {
  const weapon = rig.find((part) => part.id === "weapon");
  const near = facing === "right" ? "right" : "left";
  if (!weapon || weapon.parent.startsWith(near)) return angles;
  const swapped = { ...angles };
  for (const segment of ["upper-arm", "forearm"]) {
    swapped[`near-${segment}`] = angles[`far-${segment}`] || 0;
    swapped[`far-${segment}`] = angles[`near-${segment}`] || 0;
  }
  return swapped;
}

const viewOf = (values) => (values?.view === "side" ? "side" : "front");

export function presetPose(rig, name = "standing", values = {}) {
  const profile = SIDE_POSES[name] || SIDE_POSES.standing;
  const angles =
    viewOf(values) === "side"
      ? sidePose(name === "attacking" ? strikeWithWeapon(rig, profile, values.facing) : profile, values.facing)
      : POSE_PRESETS[name] || {};
  if (name === "standing" && values.weaponStance) {
    const { arms, blade } = armedStance(values.weaponStance);
    return holdWeapon(rig, poseFor(rig, { ...angles, ...arms }), blade);
  }
  const raised = name === "attacking" ? 48 : 0;
  return holdWeapon(rig, poseFor(rig, angles), viewOf(values) === "side" && values.facing !== "right" ? -raised : raised, values);
}

// The gear module solves how far the arm must open to keep each weapon clear
// of the body. Its weapon angle is relative; `blade` is the angle on screen.
function armedStance({ weapon = 0, ...arms }) {
  return { arms, blade: weapon + Object.values(arms).reduce((sum, angle) => sum + angle, 0) };
}

const DEFAULT_FRAMES = {
  idle: 6, walk: 8, run: 8, jump: 6, fall: 4, land: 5, attack: 6, dodge: 5, cast: 8, block: 4,
  damage: 4, hurt: 4, victory: 7, defeat: 6, wave: 6, emote: 8, none: 1,
};

// One-shot clips as key poses. Frames are sampled along them, so any frame
// count keeps the anticipation, hit and recovery instead of cutting them off.
const FRONT_CLIPS = {
  jump: [
    mirrored({ arm: 13, forearm: -5 }),
    mirrored({ arm: 34, forearm: -20, thigh: 30, shin: -58, foot: 26 }),
    { ...mirrored({ arm: 146, forearm: 10, thigh: 3, shin: -4, foot: 18 }), head: -3 },
    { ...mirrored({ arm: 120, forearm: 12, thigh: 26, shin: -52, foot: 14 }), head: -2 },
    mirrored({ arm: 78, forearm: 10, thigh: 14, shin: -20, foot: 5 }),
    mirrored({ arm: 30, forearm: -16, thigh: 24, shin: -46, foot: 20 }),
  ],
  land: [
    mirrored({ arm: 88, forearm: 8, thigh: 8, shin: -10 }),
    mirrored({ arm: 48, forearm: -30, thigh: 36, shin: -70, foot: 32, head: 3 }),
    mirrored({ arm: 30, forearm: -18, thigh: 20, shin: -38, foot: 18, head: 1 }),
    mirrored({ arm: 13, forearm: -5 }),
  ],
  attack: [
    { ...mirrored({ arm: 13, forearm: -5, thigh: 8, shin: -6 }), blade: 0 },
    { "right-upper-arm": -138, "right-forearm": -30, "left-upper-arm": 30, "left-forearm": -58, "left-thigh": 13, "left-shin": -9, "right-thigh": -10, "right-shin": 8, torso: 3, head: 3, blade: 52 },
    { "right-upper-arm": -70, "right-forearm": -10, "left-upper-arm": 46, "left-forearm": -40, "left-thigh": 22, "left-shin": -24, "right-thigh": -18, "right-shin": 14, torso: -3, head: -2, blade: -30 },
    { "right-upper-arm": 6, "right-forearm": 44, "left-upper-arm": 56, "left-forearm": -24, "left-thigh": 24, "left-shin": -28, "right-thigh": -20, "right-shin": 16, torso: -6, head: -3, blade: -118 },
    { "right-upper-arm": -6, "right-forearm": 24, "left-upper-arm": 34, "left-forearm": -20, "left-thigh": 14, "left-shin": -14, "right-thigh": -12, "right-shin": 9, torso: -2, blade: -60 },
    { ...mirrored({ arm: 13, forearm: -5, thigh: 4, shin: -3 }), blade: 0 },
  ],
  dodge: [
    mirrored({ arm: 13, forearm: -5 }),
    { ...mirrored({ arm: 48, forearm: -44, thigh: 22, shin: -36, foot: 14 }), torso: 10, head: 5 },
    { ...mirrored({ arm: 62, forearm: -52, thigh: 30, shin: -52, foot: 20 }), torso: 18, head: 8 },
    { ...mirrored({ arm: 34, forearm: -26, thigh: 14, shin: -20, foot: 6 }), torso: 6, head: 2 },
    mirrored({ arm: 13, forearm: -5 }),
  ],
  hurt: [
    { ...mirrored({ arm: 52, forearm: -30, thigh: 10, shin: -14 }), torso: 12, head: 14 },
    { ...mirrored({ arm: 40, forearm: -56, thigh: 14, shin: -22 }), torso: 8, head: 9 },
    { ...mirrored({ arm: 22, forearm: -26, thigh: 6, shin: -8 }), torso: 3, head: 3 },
    mirrored({ arm: 13, forearm: -5 }),
  ],
  defeat: [
    mirrored({ arm: 13, forearm: -5 }),
    { ...mirrored({ arm: 30, forearm: -20, thigh: 16, shin: -30, foot: 12 }), torso: 6, head: 9 },
    { ...mirrored({ arm: 12, forearm: -8, thigh: 32, shin: -78, foot: 36 }), torso: 4, head: 15 },
    { ...mirrored({ arm: 6, forearm: -20, thigh: 40, shin: -112, foot: 50 }), torso: 2, head: 20 },
  ],
};
FRONT_CLIPS.damage = FRONT_CLIPS.hurt;

const SIDE_CLIPS = {
  jump: [
    SIDE_POSES.standing,
    { torso: -12, "near-upper-arm": -48, "near-forearm": 30, "far-upper-arm": -40, "far-forearm": 30, "near-thigh": 62, "near-shin": -92, "far-thigh": 58, "far-shin": -90 },
    { torso: -3, "near-upper-arm": 142, "near-forearm": 8, "far-upper-arm": 150, "far-forearm": 8, "near-thigh": 6, "near-shin": -10, "far-thigh": -8, "far-shin": -14 },
    SIDE_POSES.jumping,
    { "near-upper-arm": 70, "near-forearm": 20, "far-upper-arm": 86, "far-forearm": 18, "near-thigh": 26, "near-shin": -24, "far-thigh": 12, "far-shin": -22 },
    { torso: -9, "near-upper-arm": 20, "near-forearm": 30, "far-upper-arm": 30, "far-forearm": 30, "near-thigh": 54, "near-shin": -80, "far-thigh": 48, "far-shin": -78 },
  ],
  land: [
    { "near-upper-arm": 74, "near-forearm": 18, "far-upper-arm": 88, "far-forearm": 18, "near-thigh": 18, "near-shin": -16 },
    { torso: -14, "near-upper-arm": 34, "near-forearm": 34, "far-upper-arm": 44, "far-forearm": 34, "near-thigh": 72, "near-shin": -106, "far-thigh": 66, "far-shin": -102 },
    { torso: -6, "near-upper-arm": 12, "near-forearm": 24, "far-upper-arm": 20, "far-forearm": 24, "near-thigh": 36, "near-shin": -52, "far-thigh": 30, "far-shin": -50 },
    SIDE_POSES.standing,
  ],
  attack: [
    { ...SIDE_POSES.guard, blade: 20 },
    { torso: 7, "near-upper-arm": -148, "near-forearm": 30, "far-upper-arm": 48, "far-forearm": 30, "near-thigh": 16, "near-shin": -18, "far-thigh": -14, "far-shin": -10, blade: -46 },
    { torso: -8, "near-upper-arm": 128, "near-forearm": 10, "far-upper-arm": -24, "far-forearm": 40, "near-thigh": 38, "near-shin": -26, "far-thigh": -32, "far-shin": -6, blade: 30 },
    { torso: -14, "near-upper-arm": 58, "near-forearm": 6, "far-upper-arm": -42, "far-forearm": 36, "near-thigh": 46, "near-shin": -32, "far-thigh": -36, "far-shin": -4, blade: 104 },
    { torso: -7, "near-upper-arm": 34, "near-forearm": 26, "far-upper-arm": -10, "far-forearm": 30, "near-thigh": 28, "near-shin": -20, "far-thigh": -20, "far-shin": -8, blade: 70 },
    { ...SIDE_POSES.guard, blade: 20 },
  ],
  dodge: [
    SIDE_POSES.standing,
    { torso: 14, head: -6, "near-upper-arm": 30, "near-forearm": 60, "far-upper-arm": 40, "far-forearm": 60, "near-thigh": 20, "near-shin": -40, "far-thigh": 36, "far-shin": -40 },
    { torso: 24, head: -10, "near-upper-arm": 46, "near-forearm": 60, "far-upper-arm": 56, "far-forearm": 60, "near-thigh": 26, "near-shin": -66, "far-thigh": 50, "far-shin": -54 },
    { torso: 8, "near-upper-arm": 20, "near-forearm": 30, "far-upper-arm": 24, "far-forearm": 30, "near-thigh": 14, "near-shin": -24, "far-thigh": 20, "far-shin": -26 },
    SIDE_POSES.standing,
  ],
  hurt: [
    { torso: 18, head: -16, "near-upper-arm": 40, "near-forearm": 20, "far-upper-arm": 52, "far-forearm": 20, "near-thigh": 10, "near-shin": -22, "far-thigh": -14, "far-shin": -10 },
    { torso: -12, head: 12, "near-upper-arm": 30, "near-forearm": 60, "far-upper-arm": 36, "far-forearm": 64, "near-thigh": 22, "near-shin": -30, "far-thigh": 6, "far-shin": -26 },
    { torso: -5, head: 5, "near-upper-arm": 10, "near-forearm": 30, "far-upper-arm": 14, "far-forearm": 34, "near-thigh": 10, "near-shin": -14 },
    SIDE_POSES.standing,
  ],
  defeat: [
    SIDE_POSES.standing,
    { torso: -10, head: 12, "near-upper-arm": 14, "near-forearm": 10, "far-upper-arm": 18, "far-forearm": 10, "near-thigh": 34, "near-shin": -56, "far-thigh": 28, "far-shin": -56 },
    { torso: -16, head: 18, "near-upper-arm": 22, "near-forearm": 8, "far-upper-arm": 26, "far-forearm": 8, "near-thigh": 22, "near-shin": -98, "far-thigh": 18, "far-shin": -98 },
    { torso: -26, head: 24, "near-upper-arm": 34, "near-forearm": 6, "far-upper-arm": 38, "far-forearm": 6, "near-thigh": 30, "near-shin": -104, "far-thigh": 26, "far-shin": -104 },
  ],
};
SIDE_CLIPS.damage = SIDE_CLIPS.hurt;

function samplePoses(clip, progress) {
  const position = Math.max(0, Math.min(1, progress)) * (clip.length - 1);
  const index = Math.min(clip.length - 2, Math.floor(position));
  const amount = position - index;
  const [from, to] = [clip[index], clip[index + 1]];
  const pose = {};
  for (const key of new Set([...Object.keys(from), ...Object.keys(to)]))
    pose[key] = (from[key] || 0) * (1 - amount) + (to[key] || 0) * amount;
  return pose;
}

function frontCycle(animation, phase, emote) {
  const wave = Math.sin(phase);
  const beat = Math.sin(phase * 2);
  switch (animation) {
    case "idle":
      return { ...mirrored({ arm: 13 + wave * 2.4, forearm: -6 - wave * 2.2 }), head: Math.sin(phase + 0.7) * 1.4 };
    case "walk":
    case "run": {
      // Seen from the front a stride is foreshortened: the lifted leg folds
      // outward while the other one carries the weight.
      const run = animation === "run";
      const lift = (offset) => Math.max(0, Math.sin(phase + offset));
      const left = lift(0);
      const right = lift(Math.PI);
      const thigh = run ? 26 : 13;
      const shin = run ? 50 : 25;
      return {
        torso: beat * (run ? 1.6 : 0.8),
        head: -beat * (run ? 1.4 : 0.8),
        "left-thigh": left * thigh,
        "left-shin": -left * shin,
        "left-foot": left * 12,
        "right-thigh": -right * thigh,
        "right-shin": right * shin,
        "right-foot": -right * 12,
        "left-upper-arm": (run ? 26 : 15) + right * (run ? 14 : 8),
        "left-forearm": -(run ? 58 : 10) - right * (run ? 34 : 24),
        "right-upper-arm": -(run ? 26 : 15) - left * (run ? 14 : 8),
        "right-forearm": (run ? 58 : 10) + left * (run ? 34 : 24),
      };
    }
    // The trunk stays straight here: rocking it on the spot redraws every fold.
    case "fall":
      return { ...mirrored({ arm: 122 + wave * 9, forearm: 16 + beat * 6, thigh: 16 + wave * 5, shin: -30, foot: 12 }), head: -3 };
    case "cast":
      return { ...mirrored({ arm: 74 + wave * 10, forearm: 38 + beat * 8, thigh: 7, shin: -6 }), head: -3 + wave * 1.5, blade: wave * 6 };
    case "block":
      return { ...POSE_PRESETS.guard, "left-forearm": -96 + wave * 4, "right-upper-arm": -30, "right-forearm": 74 + wave * 4 };
    case "victory":
      return { ...mirrored({ arm: 128 + Math.abs(wave) * 18, forearm: 20 + beat * 8, thigh: 6 + Math.abs(wave) * 5, shin: -6 - Math.abs(wave) * 9 }), head: -3 + wave * 3 };
    default:
      break;
  }
  switch (emote) {
    case "laugh":
      return { ...mirrored({ arm: 26, forearm: -92 + beat * 5 }), torso: beat * 1.8, head: -4 + beat * 4 };
    case "dance":
      return {
        torso: wave * 6,
        head: -wave * 6,
        "left-upper-arm": 74 + wave * 52,
        "left-forearm": 26 - wave * 34,
        "right-upper-arm": -74 + wave * 52,
        "right-forearm": -26 - wave * 34,
        "left-thigh": 8 + Math.max(0, wave) * 16 - wave * 6,
        "left-shin": -6 - Math.max(0, wave) * 30,
        "right-thigh": -8 + Math.min(0, wave) * 16 - wave * 6,
        "right-shin": 6 - Math.min(0, wave) * 30,
      };
    case "salute":
      return { ...POSE_PRESETS.standing, "right-upper-arm": -86, "right-forearm": -118 + Math.max(0, wave) * 12, "left-upper-arm": 5, "left-forearm": -2, head: -1 };
    case "shy":
      return { ...POSE_PRESETS.shy, "left-forearm": -56 + beat * 6, "right-forearm": 56 + beat * 6, torso: wave * 2.5, head: 5 + wave * 3 };
    case "cheer":
      return { ...mirrored({ arm: 146 + beat * 12, forearm: 14 - beat * 12, thigh: 5 + Math.abs(wave) * 7, shin: -5 - Math.abs(wave) * 12 }), head: -3 };
    default:
      return { ...POSE_PRESETS.standing, "right-upper-arm": -122, "right-forearm": -40 + wave * 26, head: -3 + wave * 1.5 };
  }
}

function sideCycle(animation, phase, emote) {
  const wave = Math.sin(phase);
  const beat = Math.sin(phase * 2);
  switch (animation) {
    case "idle":
      return { ...SIDE_POSES.standing, "near-upper-arm": -3 + wave * 2.4, "near-forearm": 10 + wave * 3, "far-upper-arm": 5 + wave * 2, head: Math.sin(phase + 0.7) * 1.4 };
    case "walk":
    case "run": {
      const run = animation === "run";
      const reach = run ? 46 : 25;
      const bend = run ? 74 : 34;
      const knee = (offset) => -Math.max(0, Math.cos(phase + offset)) * bend - (run ? 14 : 4);
      return {
        torso: run ? -9 + beat * 1.5 : -1 + beat,
        head: run ? 6 : beat * 0.8,
        "near-thigh": wave * reach + (run ? 10 : 2),
        "near-shin": knee(0),
        "far-thigh": -wave * reach + (run ? 10 : 2),
        "far-shin": knee(Math.PI),
        "near-upper-arm": -wave * (run ? 44 : 24),
        "far-upper-arm": wave * (run ? 44 : 24),
        "near-forearm": run ? 78 : 16 - wave * 8,
        "far-forearm": run ? 78 : 16 + wave * 8,
      };
    }
    case "fall":
      return { torso: 6, "near-upper-arm": 128 + wave * 10, "near-forearm": 10, "far-upper-arm": 146 - wave * 10, "far-forearm": 10, "near-thigh": 24 + wave * 6, "near-shin": -46, "far-thigh": -8 - wave * 6, "far-shin": -34 };
    case "cast":
      return { ...SIDE_POSES.casting, "near-upper-arm": 78 + wave * 10, "far-upper-arm": 94 + wave * 8, head: wave * 2, blade: wave * 6 };
    case "block":
      return { ...SIDE_POSES.guard, "near-forearm": 74 + wave * 4, "far-forearm": 62 + wave * 4, torso: 4 };
    case "victory":
      return { ...SIDE_POSES.victory, "near-upper-arm": 146 + Math.abs(wave) * 18, "far-upper-arm": 134 + Math.abs(wave) * 18, "near-thigh": Math.abs(wave) * 8, "near-shin": -Math.abs(wave) * 14 };
    default:
      break;
  }
  switch (emote) {
    case "laugh":
      return { torso: beat * 2.5, head: -6 + beat * 4, "near-upper-arm": 24, "near-forearm": 86, "far-upper-arm": 28, "far-forearm": 84 };
    case "dance":
      return { torso: wave * 6, head: -wave * 6, "near-upper-arm": 60 + wave * 60, "near-forearm": 30, "far-upper-arm": 60 - wave * 60, "far-forearm": 30, "near-thigh": Math.max(0, wave) * 40, "near-shin": -Math.max(0, wave) * 60, "far-thigh": Math.max(0, -wave) * 40, "far-shin": -Math.max(0, -wave) * 60 };
    case "salute":
      return { ...SIDE_POSES.standing, "far-upper-arm": 92, "far-forearm": 118 - Math.max(0, wave) * 12 };
    case "shy":
      return { ...SIDE_POSES.shy, torso: wave * 2.5, head: 6 + wave * 3 };
    case "cheer":
      return { ...SIDE_POSES.victory, "near-forearm": 10 + beat * 14, "far-forearm": 14 - beat * 14 };
    default:
      return { ...SIDE_POSES.waving, "far-forearm": 26 + wave * 26, head: -2 + wave * 1.5 };
  }
}

function secondary(pose, phase, values) {
  if (values.secondaryMotion === false) return pose;
  const ids = new Set(values.rigIds);
  const torso = pose.torso || 0;
  const head = pose.head || 0;
  const energy = { run: 2.1, walk: 1.3, jump: 1.8, fall: 2.2, attack: 1.8, dodge: 1.8, victory: 1.5 }[values.clip] || 1;
  // Loose parts trail the body, each a little later than the one before.
  const sway = (offset, amount) => Math.sin(phase - offset) * amount * energy;
  if (ids.has("hair-back")) pose["hair-back"] = -head * 0.5 + sway(0.6, 2);
  if (ids.has("hair-tails")) pose["hair-tails"] = -head * 0.5 + sway(0.9, 4) - torso * 0.35;
  if (ids.has("cape")) pose.cape = -torso * 0.7 + sway(1.2, 3);
  if (ids.has("mantle")) pose.mantle = -torso * 0.3 + sway(0.7, 1);
  if (ids.has("wings")) pose.wings = sway(0, 2.4);
  if (ids.has("skirt")) pose.skirt = -torso * 0.4 + sway(0.6, 1.6);
  if (ids.has("tail")) pose.tail = sway(1.1, 7) - torso * 0.4;
  return pose;
}

// A trunk or head that sways by about a pixel does not move. Its straight
// lines and the face only break into stairs, and in a cycle those flicker. It
// holds one angle for the whole clip instead. The head is judged by its angle
// on screen, so it stays upright on a turned body.
const STILL = 1.5;
function steady(rig, poses) {
  const sway = (id, angles) => {
    const part = rig.find((entry) => entry.id === id);
    const reach = part ? (Math.max(part.pivotY, part.height - part.pivotY) * Math.PI) / 180 : 0;
    const [low, high] = [Math.min(...angles), Math.max(...angles)];
    if (((high - low) / 2) * reach >= STILL) return angles;
    const middle = (low + high) / 2;
    return angles.map(() => (Math.abs(middle) * reach < STILL ? 0 : middle));
  };
  const torso = sway("torso", poses.map((pose) => pose.torso || 0));
  const carried = poses.map((pose, index) => torso[index] + (pose.neck || 0));
  const head = sway("head", poses.map((pose, index) => carried[index] + (pose.head || 0)));
  return poses.map((pose, index) => ({ ...pose, torso: torso[index], head: head[index] - carried[index] }));
}

export function proceduralAnimation(rig, animation, { frames = null, seed = 1, values = null } = {}) {
  const ids = rig.map((part) => part.id);
  const context = { rigIds: ids, clip: animation, ...(values || {}) };
  const rng = createRandom(seed, `animation:${animation}`);
  const count = frames || DEFAULT_FRAMES[animation] || 4;
  const side = viewOf(values) === "side";
  const clip = (side ? SIDE_CLIPS : FRONT_CLIPS)[animation];
  const emote = animation === "wave" ? "wave" : values?.emoteStyle || "wave";
  // A small seeded head offset keeps two characters in one scene from moving
  // in lockstep. It is constant within a clip, so loops never jitter.
  const lean = rng.float(-0.8, 0.8);
  const steps = Array.from({ length: count }, (_, index) => index);
  const rounded = (pose) => Object.fromEntries(ids.map((id) => [id, Math.round((pose[id] || 0) * 10) / 10]));
  if (animation === "none" || (!clip && !DEFAULT_FRAMES[animation]))
    return steps.map(() => rounded(presetPose(rig, values?.pose || "standing", values || {})));
  const phaseOf = (index) => (index / count) * Math.PI * 2;
  const blades = [];
  const bodies = steps.map((index) => {
    const phase = phaseOf(index);
    const source = clip
      ? samplePoses(clip, count > 1 ? index / (count - 1) : 1)
      : side
        ? sideCycle(animation, phase, emote)
        : frontCycle(animation, phase, emote);
    const { blade: clipBlade = 0, ...angles } = source;
    const facing = side && values?.facing !== "right" ? -1 : 1;
    let blade = side ? clipBlade * facing : clipBlade;
    const aimed = side && animation === "attack" ? strikeWithWeapon(rig, angles, values?.facing) : angles;
    const pose = poseFor(rig, side ? sidePose(aimed, values?.facing) : aimed);
    if (values?.weaponStance && ["idle", "walk"].includes(animation)) {
      const stance = armedStance(values.weaponStance);
      const drift = Math.sin(phase) * (animation === "walk" ? 4 : 2);
      for (const [id, angle] of Object.entries(stance.arms)) pose[id] = angle + drift;
      blade = stance.blade;
    }
    pose.head = (pose.head || 0) + lean;
    blades[index] = blade;
    return pose;
  });
  return steady(rig, bodies).map((pose, index) =>
    rounded(holdWeapon(rig, secondary(pose, phaseOf(index), context), blades[index], values)),
  );
}

export function animationEvents(animation, frameCount) {
  if (["walk", "run"].includes(animation))
    return [
      { frame: 0, event: "footstep" },
      { frame: Math.floor(frameCount / 2), event: "footstep" },
    ];
  if (animation === "jump")
    return [
      { frame: 1, event: "launch" },
      { frame: frameCount - 1, event: "land" },
    ];
  if (animation === "attack") return [{ frame: 2, event: "hit" }];
  if (animation === "cast") return [{ frame: 2, event: "cast" }];
  if (animation === "damage" || animation === "hurt") return [{ frame: 0, event: "hurt" }];
  if (animation === "dodge") return [{ frame: 1, event: "dodge" }];
  if (animation === "emote") return [{ frame: 0, event: "emote" }, { frame: Math.max(0, frameCount - 1), event: "emote-end" }];
  return [];
}