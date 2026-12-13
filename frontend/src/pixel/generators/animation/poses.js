// Pose presets, procedural animation clips and deterministic secondary motion.
import { createRandom } from "../core/seed.js";

export const POSE_PRESETS = {
  // A relaxed A-pose. Straight vertical arms make even good anatomy read as a
  // mannequin, so the default stance opens the silhouette slightly.
  standing: {
    torso: 0,
    head: 0.8,
    "left-upper-arm": 8,
    "right-upper-arm": -8,
    "left-forearm": -5,
    "right-forearm": 5,
    "left-thigh": 2.5,
    "right-thigh": -2.5,
    "left-shin": -1.5,
    "right-shin": 1.5,
  },
  sitting: {
    torso: -3,
    "left-thigh": 88,
    "right-thigh": 88,
    "left-shin": -88,
    "right-shin": -88,
    "left-upper-arm": -8,
    "right-upper-arm": 8,
    "left-forearm": -10,
    "right-forearm": 10,
  },
  walking: {
    "left-thigh": 24,
    "right-thigh": -24,
    "left-shin": -12,
    "right-shin": 20,
    "left-upper-arm": -18,
    "right-upper-arm": 18,
    "left-forearm": 6,
    "right-forearm": -6,
    head: -1,
  },
  running: {
    torso: 8,
    "left-thigh": 40,
    "right-thigh": -34,
    "left-shin": -30,
    "right-shin": 42,
    "left-upper-arm": -34,
    "right-upper-arm": 34,
    "left-forearm": 24,
    "right-forearm": -24,
    head: -4,
  },
  jumping: {
    "left-thigh": 32,
    "right-thigh": -20,
    "left-shin": -40,
    "right-shin": -20,
    "left-upper-arm": 150,
    "right-upper-arm": -150,
    "left-forearm": 16,
    "right-forearm": -16,
  },
  attacking: {
    torso: 6,
    "right-upper-arm": 110,
    "right-forearm": -35,
    "left-upper-arm": -24,
    head: 2,
  },
  kneeling: {
    torso: 6,
    "left-thigh": 82,
    "left-shin": -84,
    "right-thigh": 20,
    "right-shin": -70,
    "left-upper-arm": 16,
    "right-upper-arm": -10,
    "left-forearm": -12,
    "right-forearm": 12,
    head: -2,
  },
  casting: {
    torso: -2,
    head: -3,
    "left-upper-arm": 92,
    "right-upper-arm": -92,
    "left-forearm": 38,
    "right-forearm": -38,
  },
  victory: {
    torso: -3,
    head: -4,
    "left-upper-arm": 138,
    "right-upper-arm": -138,
    "left-forearm": 26,
    "right-forearm": -26,
  },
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

function poseFor(rig, values) {
  const ids = new Set(rig.map((part) => part.id));
  const pose = {};
  for (const [key, angle] of Object.entries(values))
    if (ids.has(key)) pose[key] = Math.round(angle * 10) / 10;
  return pose;
}

export function presetPose(rig, name = "standing") {
  return poseFor(rig, POSE_PRESETS[name] || {});
}

function legSwing(phase, amplitude, bend = 20) {
  const swing = Math.sin(phase) * amplitude;
  const bendAmount = Math.max(0, -Math.sin(phase)) * bend;
  return { swing, bend: bendAmount };
}

function secondary(pose, phase, values) {
  if (values.secondaryMotion === false) return pose;
  const ids = new Set(values.rigIds);
  const torso = pose.torso || 0;
  const head = pose.head || 0;
  const tilt = (pose["left-thigh"] || 0) - (pose["right-thigh"] || 0);
  if (ids.has("hair-back"))
    pose["hair-back"] = -head * 0.6 + Math.sin(phase + 0.8) * 4;
  if (ids.has("hair-front"))
    pose["hair-front"] = -head * 0.35 + Math.sin(phase + 0.4) * 1.5;
  if (ids.has("hair-tails"))
    pose["hair-tails"] = -head * 0.5 + Math.sin(phase + 0.6) * 7 - torso * 0.35;
  if (ids.has("cape")) pose.cape = -torso * 0.7 + Math.sin(phase + 1.4) * 5 - tilt * 0.12;
  if (ids.has("wings")) pose.wings = Math.sin(phase) * 3;
  if (ids.has("skirt")) pose.skirt = Math.sin(phase + 0.5) * 2;
  if (ids.has("tail")) pose.tail = Math.sin(phase + 1.1) * 7 - torso * 0.4;
  return pose;
}

export function proceduralAnimation(rig, animation, { frames = null, seed = 1, values = null } = {}) {
  const ids = rig.map((part) => part.id);
  const context = { rigIds: ids, ...(values || {}) };
  const rng = createRandom(seed, `animation:${animation}`);
  const count =
    frames ||
    {
      idle: 6,
      walk: 6,
      run: 8,
      jump: 5,
      fall: 4,
      land: 4,
      attack: 6,
      dodge: 5,
      cast: 8,
      block: 4,
      damage: 3,
      hurt: 3,
      victory: 7,
      defeat: 5,
      wave: 5,
      emote: 6,
      none: 1,
    }[animation] ||
    4;
  const make = (index) => {
    const phase = (index / count) * Math.PI * 2;
    let pose;
    if (animation === "none") {
      pose = presetPose(rig, values?.pose || "standing");
      return poseFor(rig, pose);
    }
    if (animation === "idle") {
      pose = poseFor(rig, {
        torso: Math.sin(phase) * 1.6,
        head: Math.sin(phase + 0.7) * 1.2,
        "left-upper-arm": Math.sin(phase + Math.PI) * 2,
        "right-upper-arm": Math.sin(phase) * 2,
        "left-forearm": Math.sin(phase + 0.4) * 1.5,
        "right-forearm": Math.sin(phase + 0.8) * 1.5,
      });
    } else if (animation === "walk") {
      const left = legSwing(phase, 24, 22);
      const right = legSwing(phase + Math.PI, 24, 22);
      pose = poseFor(rig, {
        torso: Math.sin(phase * 2) * 1.2,
        head: -Math.sin(phase * 2) * 0.8,
        "left-thigh": left.swing,
        "right-thigh": right.swing,
        "left-shin": -left.bend,
        "right-shin": -right.bend,
        "left-upper-arm": -Math.sin(phase) * 18,
        "right-upper-arm": Math.sin(phase) * 18,
        "left-forearm": 5,
        "right-forearm": -5,
      });
    } else if (animation === "run") {
      const left = legSwing(phase, 38, 38);
      const right = legSwing(phase + Math.PI, 38, 38);
      pose = poseFor(rig, {
        torso: 9 + Math.sin(phase * 2) * 2,
        head: -5,
        "left-thigh": left.swing,
        "right-thigh": right.swing,
        "left-shin": -left.bend,
        "right-shin": -right.bend,
        "left-upper-arm": -Math.sin(phase) * 34,
        "right-upper-arm": Math.sin(phase) * 34,
        "left-forearm": 26,
        "right-forearm": -26,
      });
    } else if (animation === "jump") {
      const phases = [
        { torso: 2, "left-thigh": 8, "right-thigh": 8, "left-shin": -6, "right-shin": -6, "left-upper-arm": -6, "right-upper-arm": 6 },
        { torso: 10, "left-thigh": 34, "right-thigh": 34, "left-shin": -54, "right-shin": -54, "left-upper-arm": 30, "right-upper-arm": -30 },
        { torso: -2, "left-thigh": 24, "right-thigh": -16, "left-shin": -36, "right-shin": -18, "left-upper-arm": 150, "right-upper-arm": -150 },
        { torso: 2, "left-thigh": 10, "right-thigh": 10, "left-shin": -10, "right-shin": -10, "left-upper-arm": 60, "right-upper-arm": -60 },
        { torso: 8, "left-thigh": 16, "right-thigh": 16, "left-shin": -24, "right-shin": -24, "left-upper-arm": -10, "right-upper-arm": 10 },
      ];
      pose = poseFor(rig, phases[index % phases.length]);
    } else if (animation === "fall") {
      pose = poseFor(rig, {
        torso: -4 + Math.sin(phase) * 2,
        "left-thigh": 20,
        "right-thigh": -14,
        "left-shin": -26,
        "right-shin": -18,
        "left-upper-arm": 130 + Math.sin(phase) * 6,
        "right-upper-arm": -130 - Math.sin(phase) * 6,
        "left-forearm": 12,
        "right-forearm": -12,
      });
    } else if (animation === "land") {
      const squash = [10, 16, 8, 4][index % 4];
      pose = poseFor(rig, {
        torso: squash * 0.5,
        "left-thigh": squash * 2,
        "right-thigh": squash * 2,
        "left-shin": -squash * 3,
        "right-shin": -squash * 3,
        "left-upper-arm": -squash,
        "right-upper-arm": squash,
      });
    } else if (animation === "attack") {
      const keyframes = [
        { torso: -4, "right-upper-arm": -30, "left-upper-arm": -10 },
        { torso: -8, "right-upper-arm": -70, "right-forearm": 30, "left-upper-arm": 20 },
        { torso: 12, "right-upper-arm": 125, "right-forearm": -20, "left-upper-arm": -30, head: 4 },
        { torso: 8, "right-upper-arm": 85, "right-forearm": -35, "left-upper-arm": -20 },
        { torso: 2, "right-upper-arm": 30, "right-forearm": -10 },
        { torso: 0 },
      ];
      pose = poseFor(rig, keyframes[Math.min(keyframes.length - 1, index % keyframes.length)]);
    } else if (animation === "dodge") {
      const t = Math.sin(phase);
      pose = poseFor(rig, {
        torso: -12 * t,
        "left-thigh": 18 + t * 14,
        "right-thigh": -8 + t * 12,
        "left-shin": -20,
        "right-shin": -14,
        "left-upper-arm": -20 - t * 20,
        "right-upper-arm": 20 + t * 20,
        head: -6 * t,
      });
    } else if (animation === "cast") {
      pose = poseFor(rig, {
        torso: -2 + Math.sin(phase) * 2,
        head: -4,
        "left-upper-arm": 100 + Math.sin(phase) * 8,
        "right-upper-arm": -100 + Math.sin(phase + Math.PI) * 8,
        "left-forearm": 45,
        "right-forearm": -45,
      });
    } else if (animation === "block") {
      pose = poseFor(rig, {
        torso: -2,
        "left-upper-arm": 70,
        "right-upper-arm": -70,
        "left-forearm": 80,
        "right-forearm": -80,
        head: -2,
      });
    } else if (animation === "damage" || animation === "hurt") {
      const keyframes = [
        { torso: 16, head: 12, "left-upper-arm": -30, "right-upper-arm": 30 },
        { torso: -8, head: -6, "left-upper-arm": 10, "right-upper-arm": -10 },
        { torso: 0 },
      ];
      pose = poseFor(rig, keyframes[Math.min(keyframes.length - 1, index % keyframes.length)]);
    } else if (animation === "victory") {
      const bounce = Math.abs(Math.sin(phase * 2)) * 4;
      pose = poseFor(rig, {
        torso: -2 - bounce,
        head: -4,
        "left-upper-arm": 135 + bounce * 2,
        "right-upper-arm": -135 - bounce * 2,
        "left-forearm": 30,
        "right-forearm": -30,
      });
    } else if (animation === "defeat") {
      const t = index / Math.max(1, count - 1);
      pose = poseFor(rig, {
        torso: -12 - t * 28,
        head: 8 + t * 20,
        "left-thigh": 30 * t,
        "right-thigh": 24 * t,
        "left-shin": -40 * t,
        "right-shin": -36 * t,
        "left-upper-arm": -20 - t * 30,
        "right-upper-arm": 20 + t * 30,
      });
    } else if (animation === "wave" || animation === "emote") {
      const emote = values?.emoteStyle || (animation === "wave" ? "wave" : "cheer");
      if (emote === "laugh") {
        pose = poseFor(rig, {
          torso: -3 + Math.sin(phase * 2) * 2,
          head: -5 + Math.sin(phase * 2) * 2,
          "left-upper-arm": 24 + Math.sin(phase) * 5,
          "right-upper-arm": -24 - Math.sin(phase) * 5,
          "left-forearm": 35,
          "right-forearm": -35,
        });
      } else if (emote === "dance") {
        pose = poseFor(rig, {
          torso: Math.sin(phase) * 8,
          head: Math.sin(phase + 0.6) * 5,
          "left-upper-arm": 45 + Math.sin(phase) * 28,
          "right-upper-arm": -45 + Math.sin(phase + Math.PI) * 28,
          "left-forearm": 25 + Math.cos(phase) * 12,
          "right-forearm": -25 - Math.cos(phase) * 12,
          "left-thigh": Math.sin(phase + 0.4) * 8,
          "right-thigh": -Math.sin(phase + 0.4) * 8,
        });
      } else if (emote === "salute") {
        pose = poseFor(rig, {
          torso: -1,
          head: -1,
          "right-upper-arm": -112,
          "right-forearm": -48,
          "left-upper-arm": 5,
        });
      } else if (emote === "shy") {
        pose = poseFor(rig, {
          torso: 4,
          head: 7,
          "left-upper-arm": -10,
          "right-upper-arm": -22,
          "left-forearm": 48,
          "right-forearm": 58,
        });
      } else if (emote === "cheer") {
        pose = poseFor(rig, {
          torso: -2,
          head: -3,
          "left-upper-arm": 150 + Math.sin(phase) * 6,
          "right-upper-arm": -150 - Math.sin(phase) * 6,
          "left-forearm": 18,
          "right-forearm": -18,
        });
      } else {
        pose = poseFor(rig, {
          torso: 2,
          head: -2,
          "right-upper-arm": -150 + Math.sin(phase) * 12,
          "right-forearm": -25 + Math.cos(phase) * 8,
          "left-upper-arm": 4,
        });
      }
    } else {
      pose = presetPose(rig, values?.pose || "standing");
    }
    // A tiny seeded idle variation keeps repeated same-frame previews alive.
    if (rng.next() > 0.5 && ids.includes("head"))
      pose.head = (pose.head || 0) + rng.float(-0.6, 0.6);
    return secondary(pose, phase, context);
  };
  return Array.from({ length: count }, (_, index) => {
    const pose = make(index);
    const filtered = {};
    for (const id of ids) filtered[id] = Math.round((pose[id] || 0) * 10) / 10;
    return filtered;
  });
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