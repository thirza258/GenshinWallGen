// Two-bone inverse kinematics on top of the existing FK rig.
import { boneTransforms } from "../../model.js";

const toDegrees = (radians) => (radians * 180) / Math.PI;

function normalizeAngles(value) {
  return ((value + 540) % 360) - 180;
}

// Solve a two-bone chain (upper → lower) so the lower bone's tip reaches the
// target. Rotations are written in local, FK-compatible degrees.
export function solveTwoBoneIK(rig, pose, upperId, lowerId, target, options = {}) {
  const upper = rig.find((part) => part.id === upperId);
  const lower = rig.find((part) => part.id === lowerId);
  if (!upper || !lower) throw new Error("Choose a valid two-bone chain.");
  const transforms = boneTransforms({ rig, pixelSnap: false }, pose);
  const shoulder = transforms[upper.id];
  const parent = upper.parent
    ? transforms[upper.parent]
    : { angle: 0 };
  const upperLength = Math.max(1, upper.height - upper.pivotY);
  const lowerLength = Math.max(1, lower.height - lower.pivotY);
  const dx = target.x - shoulder.x;
  const dy = target.y - shoulder.y;
  const distance = Math.max(0.001, Math.hypot(dx, dy));
  const reach = upperLength + lowerLength;
  const minReach = Math.abs(upperLength - lowerLength) + 0.001;
  const clamped = Math.max(minReach, Math.min(reach * 0.999, distance));
  const baseAngle = Math.atan2(dy, dx);
  const cosUpper =
    (upperLength * upperLength + clamped * clamped - lowerLength * lowerLength) /
    (2 * upperLength * clamped);
  const cosLower =
    (upperLength * upperLength + lowerLength * lowerLength - clamped * clamped) /
    (2 * upperLength * lowerLength);
  const alpha = Math.acos(Math.max(-1, Math.min(1, cosUpper)));
  const beta = Math.acos(Math.max(-1, Math.min(1, cosLower)));
  const flip = options.flip ? -1 : 1;
  // Bones point down the local +Y axis; convert the desired direction into a
  // rotation relative to that axis.
  const globalUpper = toDegrees(baseAngle - Math.PI / 2) - flip * toDegrees(alpha);
  const globalLower = globalUpper + flip * (180 - toDegrees(beta));
  const next = { ...pose };
  next[upper.id] = normalizeAngles(globalUpper - toDegrees(parent.angle || 0));
  next[lower.id] = normalizeAngles(globalLower - globalUpper);
  return next;
}

export function solveArmIK(rig, pose, side, target, options = {}) {
  return solveTwoBoneIK(
    rig,
    pose,
    `${side}-upper-arm`,
    `${side}-forearm`,
    target,
    options,
  );
}

export function solveLegIK(rig, pose, side, target, options = {}) {
  return solveTwoBoneIK(
    rig,
    pose,
    `${side}-thigh`,
    `${side}-shin`,
    target,
    options,
  );
}

export function ikChains(rig) {
  const ids = new Set(rig.map((part) => part.id));
  const chains = [];
  for (const side of ["left", "right"]) {
    if (ids.has(`${side}-upper-arm`) && ids.has(`${side}-forearm`))
      chains.push({
        id: `arm-${side}`,
        label: `${side === "left" ? "Left" : "Right"} arm`,
        upper: `${side}-upper-arm`,
        lower: `${side}-forearm`,
        tip: `${side}-hand`,
      });
    if (ids.has(`${side}-thigh`) && ids.has(`${side}-shin`))
      chains.push({
        id: `leg-${side}`,
        label: `${side === "left" ? "Left" : "Right"} leg`,
        upper: `${side}-thigh`,
        lower: `${side}-shin`,
        tip: `${side}-foot`,
      });
  }
  return chains;
}

export function tipPosition(rig, pose, tipId) {
  const transforms = boneTransforms({ rig, pixelSnap: false }, pose);
  return transforms[tipId] || null;
}