// Frame construction, software rig rasterization and sprite baking.
import { boneTransforms } from "../../model.js";
import {
  animationEvents,
  presetPose,
  proceduralAnimation,
} from "./poses.js";

export function buildCharacterFrames(rig, values = {}) {
  const animation = values.animation && values.animation !== "none" ? values.animation : "none";
  const fps = [8, 12, 24].includes(Number(values.fps)) ? Number(values.fps) : 8;
  const duration = Math.max(20, Math.round(1000 / fps));
  const frameCount =
    values.frameCount > 0 ? Math.max(1, Math.min(12, Number(values.frameCount))) : null;
  if (animation === "none") {
    const pose = presetPose(rig, values.pose || "standing", values);
    return [
      {
        duration,
        tag: "idle",
        pose,
        events: [],
        interpolation: values.interpolation || "stepped",
        loop: values.loop !== false,
      },
    ];
  }
  const count = frameCount || undefined;
  const poses = proceduralAnimation(rig, animation, {
    frames: count,
    seed: values.seed || 1,
    values,
  });
  const events = animationEvents(animation, poses.length);
  const loop = values.loop !== false;
  const smooth = values.interpolation === "smooth";
  const frames = [];
  poses.forEach((pose, index) => {
    const frame = {
      duration: smooth ? Math.max(20, Math.round(duration / 2)) : duration,
      tag: animation,
      pose,
      events: events.filter((event) => event.frame === index),
      interpolation: values.interpolation || "stepped",
      loop,
    };
    frames.push(frame);
    if (!smooth) return;
    // Smooth motion is baked as in-between frames, so it survives every export.
    // Only a looping cycle also needs one between its last and first pose.
    const next = poses[index + 1] || (loop && CYCLES.has(animation) ? poses[0] : null);
    if (next) frames.push({ ...frame, pose: roundPose(interpolatePose(pose, next, 0.5)), events: [] });
  });
  // A clip that does not repeat rests on its final pose.
  if (!loop) frames.at(-1).duration = Math.min(2000, frames.at(-1).duration * 4);
  return frames;
}

const CYCLES = new Set(["idle", "walk", "run", "fall", "cast", "block", "victory", "wave", "emote"]);

const roundPose = (pose) =>
  Object.fromEntries(Object.entries(pose).map(([id, angle]) => [id, Math.round(angle * 10) / 10]));

export function rasterizeRig(rig, pose, width, height, { pixelSnap = true } = {}) {
  const project = { rig, pixelSnap };
  const transforms = boneTransforms(project, pose);
  const pixels = new Int16Array(width * height).fill(-1);
  for (const part of rig) {
    const transform = transforms[part.id];
    if (!transform) continue;
    const cos = Math.cos(transform.angle);
    const sin = Math.sin(transform.angle);
    const corners = [
      [0, 0],
      [part.width, 0],
      [0, part.height],
      [part.width, part.height],
    ].map(([x, y]) => [
      transform.x + (x - part.pivotX) * cos - (y - part.pivotY) * sin,
      transform.y + (x - part.pivotX) * sin + (y - part.pivotY) * cos,
    ]);
    const left = Math.max(0, Math.floor(Math.min(...corners.map((corner) => corner[0]))));
    const right = Math.min(width, Math.ceil(Math.max(...corners.map((corner) => corner[0]))));
    const top = Math.max(0, Math.floor(Math.min(...corners.map((corner) => corner[1]))));
    const bottom = Math.min(height, Math.ceil(Math.max(...corners.map((corner) => corner[1]))));
    // The rotation is linear, so each column and each row adds a fixed share.
    const { width: partWidth, height: partHeight, pivotX, pivotY, pixels: source } = part;
    const across = [];
    const down = [];
    for (let x = left; x < right; x++) {
      across.push((x + 0.5 - transform.x) * cos);
      down.push(-(x + 0.5 - transform.x) * sin);
    }
    for (let y = top; y < bottom; y++) {
      const rowX = (y + 0.5 - transform.y) * sin;
      const rowY = (y + 0.5 - transform.y) * cos;
      for (let x = left; x < right; x++) {
        const px = Math.floor(across[x - left] + rowX + pivotX);
        if (px < 0 || px >= partWidth) continue;
        const py = Math.floor(down[x - left] + rowY + pivotY);
        if (py < 0 || py >= partHeight) continue;
        const color = source[py * partWidth + px];
        if (color >= 0) pixels[y * width + x] = color;
      }
    }
  }
  return Array.from(pixels);
}

export function bakeCharacterFrames(rig, frames, width, height, { pixelSnap = true } = {}) {
  return frames.map((frame) => ({
    pixels: rasterizeRig(rig, frame.pose, width, height, { pixelSnap }),
    duration: frame.duration,
    tag: frame.tag,
    events: frame.events || [],
    pose: frame.pose,
  }));
}

export function interpolatePose(from, to, progress) {
  const result = {};
  for (const id of new Set([...Object.keys(from), ...Object.keys(to)])) {
    const start = from[id] || 0;
    const end = to[id] || 0;
    const delta = ((end - start + 540) % 360) - 180;
    result[id] = start + delta * Math.max(0, Math.min(1, progress));
  }
  return result;
}

export function sampleAnimationFrames(frames, fps, { smooth = false } = {}) {
  if (!frames.length) return [];
  const total = frames.reduce((sum, frame) => sum + frame.duration, 0);
  const count = smooth ? Math.max(1, Math.ceil((total * fps) / 1000)) : frames.length;
  if (!smooth) return frames;
  return Array.from({ length: count }, (_, index) => {
    const time = (index * total) / count;
    let cursor = 0;
    for (let i = 0; i < frames.length; i++) {
      const next = cursor + frames[i].duration;
      if (time < next || i === frames.length - 1) {
        const progress = frames[i].duration
          ? (time - cursor) / frames[i].duration
          : 0;
        return {
          ...frames[i],
          pose: interpolatePose(
            frames[i].pose,
            frames[(i + 1) % frames.length].pose,
            progress,
          ),
          duration: Math.round(total / count),
        };
      }
      cursor = next;
    }
    return frames[0];
  });
}

export function validateAnimation(frames, rig) {
  const issues = [];
  const ids = new Set(rig.map((part) => part.id));
  if (!frames.length) issues.push({ level: "error", message: "The animation has no frames." });
  for (let index = 0; index < frames.length; index++) {
    const frame = frames[index];
    if (!Number.isFinite(frame.duration) || frame.duration < 20 || frame.duration > 10000)
      issues.push({
        level: "error",
        frame: index,
        message: `Frame ${index + 1} has an invalid duration.`,
      });
    if (!frame.tag)
      issues.push({ level: "warning", frame: index, message: `Frame ${index + 1} has no tag.` });
    for (const key of Object.keys(frame.pose || {}))
      if (!ids.has(key))
        issues.push({
          level: "error",
          frame: index,
          message: `Frame ${index + 1} targets missing part "${key}".`,
        });
  }
  for (const part of rig) {
    if (part.parent && !ids.has(part.parent))
      issues.push({
        level: "error",
        message: `Part "${part.name}" references a missing parent.`,
      });
    if (part.pivotX < 0 || part.pivotX > part.width || part.pivotY < 0 || part.pivotY > part.height)
      issues.push({
        level: "error",
        message: `Part "${part.name}" has an invalid pivot.`,
      });
  }
  const tags = new Set(frames.map((frame) => frame.tag));
  if (tags.size > 12)
    issues.push({ level: "warning", message: "This animation uses many frame tags." });
  return issues;
}