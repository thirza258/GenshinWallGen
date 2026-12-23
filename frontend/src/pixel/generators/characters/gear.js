// Weapons, drapes, wings, tails, auras and worn accessories. Every part is
// sized from the canonical body layout and outlined once. Colours come from the
// ramps registered for the design, so each colour control has visible artwork.
import { Grid } from "../core/pixels.js";
import { createRandom } from "../core/seed.js";
import { RAMP, materialColor } from "../../character-engine/palette.js";
import {
  characterRendering,
  finishOutline,
  materialTone,
  tone,
} from "../../character-engine/shading.js";
import { armHalf, bodyLayout, torsoHalf } from "./proportions.js";
import { bump, clamp, ellipse, gem, lerp, onto, polygon, smooth, sweep, trimPart } from "./draw.js";

// Suggested stacking for the rig. A gripped weapon sits just under the arm, so
// the fingers close over the handle. The back view turns the figure around, so
// everything worn on the back moves in front of the body.
export const GEAR_Z = {
  wings: { front: 2, side: 2, back: 28 },
  tail: { front: 1, side: 1, back: 27 },
  cape: { front: 3, side: 3, back: 25 },
  mantle: { front: 26, side: 26, back: 26 },
  bag: { front: 23, side: 25, back: 23 },
  aura: { front: 36, side: 36, back: 36 },
};

export const gearZ = (part, view = "front") => GEAR_Z[part][view] ?? GEAR_Z[part].front;

// The part format ends at 256 px, so long gear stops growing on huge canvases.
const LIMIT = 250;
const px = (value, min = 1) => Math.max(min, Math.round(value));

function finish(grid, palette, values, style, pivotX, pivotY, world, options = {}) {
  finishOutline(grid, palette, values, style, options);
  options.after?.(grid);
  const part = trimPart(grid, pivotX, pivotY, world);
  if (part.empty) return null;
  return { grid: part.grid, pivotX: part.pivotX, pivotY: part.pivotY, world: part.world };
}

function bezier(points, t) {
  let list = points;
  while (list.length > 1) {
    const next = [];
    for (let i = 1; i < list.length; i++)
      next.push([lerp(list[i - 1][0], list[i][0], t), lerp(list[i - 1][1], list[i][1], t)]);
    list = next;
  }
  return list[0];
}

// A tapered stroke. Each pixel takes the closest point on the curve, so the
// painter receives a true surface normal and the shading follows every bend.
function stroke(grid, points, radius, paint, samples = 48) {
  const path = Array.from({ length: samples + 1 }, (_, i) => {
    const t = i / samples;
    const [x, y] = bezier(points, t);
    return { x, y, t, r: radius(t) };
  });
  const reach = Math.max(...path.map((point) => point.r)) + 1;
  const left = Math.floor(Math.min(...path.map((point) => point.x)) - reach);
  const right = Math.ceil(Math.max(...path.map((point) => point.x)) + reach);
  const top = Math.floor(Math.min(...path.map((point) => point.y)) - reach);
  const bottom = Math.ceil(Math.max(...path.map((point) => point.y)) + reach);
  for (let y = top; y <= bottom; y++)
    for (let x = left; x <= right; x++) {
      let best = null;
      let bestGap = Infinity;
      for (const point of path) {
        if (point.r <= 0) continue;
        const gap = Math.hypot(x + 0.5 - point.x, y + 0.5 - point.y) - point.r;
        if (gap < bestGap) {
          bestGap = gap;
          best = point;
        }
      }
      if (!best || bestGap > 0) continue;
      const nx = (x + 0.5 - best.x) / best.r;
      const ny = (y + 0.5 - best.y) / best.r;
      const color = paint(nx, ny, best.t, x, y);
      if (color !== undefined && color !== null && color >= 0) grid.set(x, y, color);
    }
}

// Cloth folds: a slow wave across the drape on top of the directional tone.
function foldTone(rendering, nx, ny, x, y, wave, bias = 0) {
  const base = tone(rendering, nx * 0.8, ny, x, y, bias);
  if (rendering.flat) return base;
  if (wave < -0.62) return Math.max(RAMP.deep, base - 1);
  if (wave > 0.74 && !rendering.lightNone) return Math.min(RAMP.light, base + 1);
  return base;
}

const metalRamp = (palette, values) => palette.tones(materialColor(values.weaponColor, "metal"));

/* -------------------------------------------------------------------------- */
/* Weapons                                                                    */
/* -------------------------------------------------------------------------- */

const LEFT_HANDED = new Set(["bow", "shield"]);
// Length above the grip as a share of body height, used to clear the head.
const REACH_UP = { sword: 0.66, dagger: 0.3, staff: 0.9, wand: 0.34, bow: 0.4, shield: 0.2, spear: 0.95, axe: 0.46, tome: 0.24, orb: 0.24 };
const PALM_UP = new Set(["tome", "orb"]);
const OPEN_ARM = { bow: [30, 46], wand: [20, 74], dagger: [18, 58] };

// Chibi bodies are short, so their gear follows overall height instead. The cap
// keeps the longest one-piece weapon inside a single part at 512 px.
const gearScale = (layout) => Math.min(LIMIT / 0.86, Math.max(layout.bodyH, layout.targetH * 0.72));

export const weaponHand = (values) => (LEFT_HANDED.has(values.weapon) ? "left" : "right");

function handAt(layout, hand, upper, fore) {
  const arm = layout.arm[hand];
  const a = (upper * Math.PI) / 180;
  const b = (fore * Math.PI) / 180;
  const reach = arm.foreLen + layout.arm.handSize * 0.5;
  return {
    out: Math.sin(a) * arm.upperLen + Math.sin(b) * reach,
    y: arm.shoulderY + Math.cos(a) * arm.upperLen + Math.cos(b) * reach,
  };
}

function solveStance(values, layout) {
  const { weapon } = values;
  const hand = weaponHand(values);
  const sideView = values.view === "side";
  const start = sideView ? 0 : Math.abs(layout.arm[hand].x - layout.centerX);
  if (weapon === "shield") return { hand, upper: 14, fore: sideView ? 58 : 8, tilt: 0 };
  if (PALM_UP.has(weapon)) return { hand, upper: 18, fore: 78, tilt: 0 };
  // Raise and extend the arm only as far as the weapon needs to miss the head.
  const clearance = layout.headW * 0.62 + Math.max(2, layout.bodyH * (weapon === "staff" ? 0.17 : 0.06));
  const up = REACH_UP[weapon] * gearScale(layout);
  // Short or two-ended weapons need an open arm, or the sleeve hides them.
  const low = OPEN_ARM[weapon] || (sideView ? [22, 52] : [12, 26]);
  let pose = null;
  for (let step = 0; step <= 12; step++) {
    const k = step / 12;
    const upper = lerp(low[0], 64, k);
    const fore = lerp(low[1], 94, k);
    const at = handAt(layout, hand, upper, fore);
    pose = { hand, upper, fore, tilt: 0 };
    if (at.y - up > layout.chinY - 1 || start + at.out >= clearance) return pose;
  }
  // Very large heads are wider than the arms are long: lean the weapon away.
  return { ...pose, tilt: 18 };
}

// Joint angles that hold the weapon clear of the body in the standing pose. The
// weapon angle cancels the arm, so an upright weapon keeps crisp pixels.
export function weaponStance(values, layout = null) {
  if (!values.weapon || values.weapon === "none") return {};
  const stance = solveStance(values, layout || bodyLayout(values, 128, 128));
  const sign = stance.hand === "left" ? -1 : 1;
  const out = values.view === "side" ? layout?.facing ?? (values.facing === "right" ? 1 : -1) : sign;
  const upper = Math.round(-out * stance.upper);
  const fore = Math.round(-out * (stance.fore - stance.upper));
  return {
    [`${stance.hand}-upper-arm`]: upper,
    [`${stance.hand}-forearm`]: fore,
    weapon: -(upper + fore) + out * stance.tilt,
  };
}

function bladeTone(rendering, nx, width) {
  if (rendering.lightNone) return nx < 0 ? RAMP.light : RAMP.base;
  const lit = rendering.lightFromLeft ? nx < 0 : nx > 0;
  if (width >= 6 && Math.abs(nx) < 0.3) return lit ? RAMP.specular : RAMP.base;
  if (width >= 5 && Math.abs(nx) > 0.72) return lit ? RAMP.specular : RAMP.light;
  if (width < 3) return lit ? RAMP.specular : RAMP.base;
  return lit ? RAMP.highlight : RAMP.shadow;
}

function shaft(kit, top, bottom, ramp, half = kit.B * 0.014) {
  const { grid, cx, rendering } = kit;
  sweep(grid, { cx, y: Math.round(top), rows: Math.max(1, Math.round(bottom - top)), side: 1, half: () => Math.max(0.5, half) },
    (nx, row, x, y, i, width) => ramp[width < 2 ? RAMP.base : tone(rendering, nx * 0.95)]);
}

function band(kit, y, half, height, ramp) {
  sweep(kit.grid, { cx: kit.cx, y: Math.round(y), rows: px(height), half: () => half }, (nx) => ramp[tone(kit.rendering, nx)]);
}

const WEAPONS = {
  sword(kit) {
    const { grid, cx, gy, B, metal, accent, leather, rendering } = kit;
    const guard = gy - px(B * 0.05);
    const length = px(B * 0.58, 7);
    const half = Math.max(1, B * 0.028);
    sweep(grid, { cx, y: guard - length, rows: length, half: (row) => {
      const tip = Math.min(1, (row + 0.6) / (length * 0.13));
      return Math.max(0.6, half * tip * lerp(0.86, 1.08, row / length));
    } }, (nx, row, x, y, i, width) => metal[bladeTone(rendering, nx, width)]);
    shaft(kit, guard, gy + px(B * 0.05), leather, B * 0.018);
    // The guard dips toward the blade and ends in small finials.
    const span = Math.max(2, B * 0.085);
    const thick = px(B * 0.022);
    band(kit, guard, span, thick, accent);
    if (span >= 4) {
      grid.rect(cx - Math.round(span), guard - 1, 1, 1, accent[RAMP.light]);
      grid.rect(cx + Math.round(span) - 1, guard - 1, 1, 1, accent[RAMP.base]);
    }
    const pommel = Math.max(1, B * 0.022);
    ellipse(grid, cx, gy + px(B * 0.06) + pommel, pommel, pommel, (nx, ny, x, y) => accent[tone(rendering, nx, ny, x, y)]);
  },
  dagger(kit) {
    const { grid, cx, gy, B, metal, accent, leather, rendering } = kit;
    const guard = gy - px(B * 0.045);
    const length = px(B * 0.24, 4);
    const half = Math.max(1, B * 0.032);
    // A curved single edge keeps it from reading as a short sword.
    sweep(grid, { cx, y: guard - length, rows: length, side: 1,
      shift: (row) => Math.pow(1 - row / length, 2) * B * 0.05,
      half: (row) => Math.max(0.5, half * Math.min(1, (row + 0.5) / (length * 0.45))) },
    (nx, row, x, y, i, width) => metal[width > 2 && nx > 0.4 ? RAMP.specular : bladeTone(rendering, nx, 3)]);
    shaft(kit, guard, gy + px(B * 0.045), leather, B * 0.018);
    band(kit, guard, Math.max(2, B * 0.045), px(B * 0.018), accent);
    const ring = Math.max(1, B * 0.026);
    ellipse(grid, cx, gy + px(B * 0.05) + ring, ring, ring, accent[RAMP.base]);
    if (ring > 2) ellipse(grid, cx, gy + px(B * 0.05) + ring, ring * 0.45, ring * 0.45, accent[RAMP.outline]);
  },
  staff(kit) {
    const { grid, cx, gy, B, metal, accent, wood, rendering, up, down } = kit;
    const r = Math.max(2.5, B * 0.08);
    const headY = gy - up + r * 1.5;
    shaft(kit, headY + r * 0.8, gy + down, wood, B * 0.017);
    // An open crescent cradles a floating crystal.
    const arm = Math.max(0.9, B * 0.019);
    for (const side of [-1, 1])
      stroke(grid, [[cx, headY + r * 1.15], [cx + side * r * 1.75, headY + r * 0.95], [cx + side * r * 1.35, headY - r * 1.05], [cx + side * r * 0.42, headY - r * 1.35]],
        (t) => arm * lerp(1.25, 0.6, t), (nx, ny, t, x, y) => metal[materialTone("metal", rendering, nx, ny, x, y)]);
    const c = Math.max(1.4, r * 0.56);
    polygon(grid, [[cx, headY - c * 1.5], [cx + c, headY - c * 0.1], [cx, headY + c * 1.25], [cx - c, headY - c * 0.1]],
      (nx, ny) => accent[rendering.lightNone ? RAMP.light : nx * rendering.lx + ny * rendering.ly > 0.25 ? RAMP.highlight : ny > 0.3 ? RAMP.shadow : RAMP.base]);
    grid.set(cx - 1, Math.round(headY - c * 0.5), accent[RAMP.specular]);
    band(kit, headY + r * 1.15, Math.max(1, B * 0.026), px(B * 0.028), accent);
    band(kit, gy + down - px(B * 0.03), Math.max(1, B * 0.02), px(B * 0.03), metal);
  },
  wand(kit) {
    const { grid, cx, gy, B, metal, accent, rendering } = kit;
    const r = Math.max(2.6, B * 0.062);
    const headY = gy - px(B * 0.25, 5);
    shaft(kit, headY + r * 0.6, gy + px(B * 0.07, 2), metal, B * 0.013);
    const points = Array.from({ length: 10 }, (_, i) => {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const radius = i % 2 ? r * 0.46 : r * 1.12;
      return [cx + Math.cos(angle) * radius, headY + Math.sin(angle) * radius];
    });
    polygon(grid, points, (nx, ny, x, y) => accent[Math.max(RAMP.base, tone(rendering, nx, ny, x, y) + 1)]);
    grid.rect(cx - 1, Math.round(headY) - 1, 2, 2, accent[RAMP.specular]);
    // Ribbon tails under the star.
    for (const side of [-1, 1])
      stroke(grid, [[cx, headY + r], [cx + side * r * 0.9, headY + r * 0.9], [cx + side * r * 0.95, headY + r * 1.9]],
        (t) => Math.max(0.55, B * 0.012 * (1.3 - t * 0.6)), () => accent[side < 0 ? RAMP.base : RAMP.shadow], 16);
    band(kit, gy + px(B * 0.07, 2), Math.max(1, B * 0.018), px(B * 0.018), accent);
  },
  spear(kit) {
    const { grid, cx, gy, B, metal, accent, wood, rendering, up, down } = kit;
    const length = px(B * 0.22, 5);
    const top = gy - up;
    const half = Math.max(1.4, B * 0.042);
    shaft(kit, top + length, gy + down, wood, B * 0.016);
    sweep(grid, { cx, y: top, rows: length, half: (row) => {
      const t = (row + 0.5) / length;
      return Math.max(0.6, half * (t < 0.68 ? Math.pow(t / 0.68, 0.8) : lerp(1, 0.35, (t - 0.68) / 0.32)));
    } }, (nx, row, x, y, i, width) => metal[bladeTone(rendering, nx, width)]);
    band(kit, top + length, Math.max(1, B * 0.026), px(B * 0.022), metal);
    // A tassel under the head separates it from a plain pole.
    const tassel = px(B * 0.1, 3);
    sweep(grid, { cx, y: top + length + px(B * 0.022), rows: tassel, half: (row) => Math.max(1, B * (0.022 + 0.03 * (row / tassel))) },
      (nx, row, x) => accent[row === tassel - 1 && x % 2 ? RAMP.deep : tone(rendering, nx) - (x % 3 === 0 ? 1 : 0)]);
    band(kit, gy + down - px(B * 0.03), Math.max(1, B * 0.018), px(B * 0.03), metal);
  },
  axe(kit) {
    const { grid, cx, gy, B, metal, accent, wood, rendering, out, up } = kit;
    const headY = gy - up + B * 0.17;
    shaft(kit, gy - up, gy + px(B * 0.3), wood, B * 0.019);
    const reach = Math.max(4.5, B * 0.19);
    const tall = Math.max(4, B * 0.17);
    const edge = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      edge.push([cx + out * reach * (0.74 + 0.26 * Math.sin(t * Math.PI)), headY + lerp(-tall, tall, t)]);
    }
    polygon(grid, [[cx, headY - B * 0.05], [cx + out * reach * 0.4, headY - B * 0.06], ...edge, [cx + out * reach * 0.4, headY + B * 0.05], [cx, headY + B * 0.045]],
      (nx, ny, x) => {
        const far = Math.abs(x + 0.5 - cx) / reach;
        if (far > 0.8) return metal[RAMP.specular];
        if (far > 0.62) return metal[RAMP.light];
        return metal[rendering.lightNone ? RAMP.base : ny * rendering.ly > -0.12 ? RAMP.base : RAMP.shadow];
      });
    // Back spike and binding.
    polygon(grid, [[cx, headY - B * 0.035], [cx - out * reach * 0.62, headY], [cx, headY + B * 0.035]], metal[RAMP.shadow]);
    band(kit, headY - B * 0.05, Math.max(1, B * 0.028), px(B * 0.1), accent);
    band(kit, gy + px(B * 0.3) - 1, Math.max(1, B * 0.028), px(B * 0.03), accent);
  },
  bow(kit) {
    const { grid, cx, gy, B, metal, accent, wood, rendering, out, up } = kit;
    const reach = up;
    const curve = B * 0.17;
    const limb = Math.max(0.95, B * 0.021);
    for (const side of [-1, 1]) {
      stroke(grid, [[cx, gy], [cx + out * curve * 0.35, gy + side * reach * 0.42], [cx - out * curve * 1.15, gy + side * reach * 0.72], [cx - out * curve * 0.62, gy + side * reach]],
        (t) => limb * lerp(1.35, 0.7, t),
        (nx, ny, t, x, y) => (t > 0.9 ? metal : wood)[tone(rendering, nx, ny, x, y)]);
      const wrapY = gy + side * B * 0.085;
      ellipse(grid, cx + out * curve * 0.1, wrapY, Math.max(1, limb * 1.5), px(B * 0.014), accent[RAMP.base]);
    }
    ellipse(grid, cx, gy, Math.max(1, limb * 1.5), B * 0.06, (nx, ny, x, y) => metal[materialTone("metal", rendering, nx, ny, x, y)]);
    // The string goes on after the outline, so it stays one pixel wide.
    kit.after = (target) => {
      const sx = Math.round(cx - out * curve * 0.62);
      for (let y = Math.round(gy - reach); y < Math.round(gy + reach); y++)
        for (let i = 0; i < rendering.unit; i++)
          if (target.get(sx - out * i, y) < 0) target.set(sx - out * i, y, metal[RAMP.shadow]);
    };
  },
  shield(kit) {
    const { grid, cx, gy, B, metal, accent, wood, values, rendering } = kit;
    const half = Math.max(4, B * (values.view === "side" ? 0.12 : 0.185));
    const top = gy - px(B * 0.2, 4);
    const rows = px(B * 0.47, 9);
    const rim = px(B * 0.026);
    const profile = (row) => {
      const t = (row + 0.5) / rows;
      return t < 0.42 ? half : half * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.42) / 0.58, 1.7)));
    };
    const back = values.view === "back";
    sweep(grid, { cx, y: top, rows, half: (row) => Math.max(0.6, profile(row)) }, (nx, row, x, y, i, width) => {
      const t = row / rows;
      const inset = Math.min(i, width - 1 - i, row, Math.floor((rows - 1 - row) * 0.8));
      if (inset < rim) return metal[materialTone("metal", rendering, nx, t * 2 - 1, x, y)];
      if (back) return wood[(x - cx + 64) % px(B * 0.05, 2) === 0 ? RAMP.deep : tone(rendering, nx, t - 0.5)];
      if (inset === rim && B > 60) return accent[RAMP.deep];
      const cross = Math.abs(x + 0.5 - cx) < Math.max(1, B * 0.021) || Math.abs(row - rows * 0.36) < Math.max(0.6, B * 0.019);
      if (cross) return metal[Math.max(RAMP.base, tone(rendering, nx, t - 0.5) + 1)];
      return accent[tone(rendering, nx * 0.9, t * 1.2 - 0.6, x, y)];
    });
    if (back) {
      band(kit, gy - px(B * 0.08), half * 0.55, px(B * 0.03), metal);
      band(kit, gy + px(B * 0.05), half * 0.5, px(B * 0.03), metal);
      return;
    }
    const boss = Math.max(1.5, B * 0.045);
    ellipse(grid, cx, top + rows * 0.36 + 0.5, boss, boss, (nx, ny, x, y) => metal[Math.min(RAMP.specular, tone(rendering, nx, ny, x, y) + 1)]);
  },
  tome(kit) {
    const { grid, cx, gy, B, metal, accent, paper, rendering } = kit;
    const half = Math.max(4, B * 0.15);
    const tall = px(B * 0.19, 5);
    const bottom = gy - px(B * 0.03);
    const lift = Math.max(1, B * 0.028);
    // An open book: the covers show as a border, the pages curl from the spine.
    const page = (x) => {
      const u = Math.abs(x + 0.5 - cx) / half;
      return { u, y: bottom - tall + Math.round(lift * (Math.pow(u, 2) * 1.6 - Math.sin(Math.min(1, u * 1.4) * Math.PI) * 0.8)) };
    };
    for (let x = cx - Math.round(half); x < cx + Math.round(half); x++) {
      const { u, y } = page(x);
      const cover = px(B * 0.02);
      for (let row = -cover; row < tall + cover; row++) grid.set(x, y + row, accent[row >= tall ? RAMP.shadow : RAMP.base]);
      if (u > 1 - cover / half) continue;
      for (let row = 0; row < tall; row++) {
        let slot = u < 0.12 ? RAMP.shadow : tone(rendering, x < cx ? -u : u, 0) + (u < 0.3 ? 0 : 1);
        const line = px(B * 0.042, 2);
        if (u > 0.26 && u < 0.8 && row >= line && row < tall - 1 && row % line === 0) slot = RAMP.shadow;
        grid.set(x, y + row, paper[clamp(slot, RAMP.shadow, RAMP.highlight)]);
      }
    }
    const corner = px(B * 0.03);
    for (const x of [cx - Math.round(half), cx + Math.round(half) - corner])
      for (const end of [0, 1]) {
        const { y } = page(x);
        grid.rect(x, end ? y + tall - corner + px(B * 0.02) : y - px(B * 0.02), corner, corner, metal[RAMP.light]);
      }
    band(kit, bottom - 1, Math.max(1, B * 0.02), px(B * 0.03) + 1, metal);
  },
  orb(kit) {
    const { grid, cx, gy, B, metal, accent, rendering } = kit;
    const r = Math.max(3, B * 0.105);
    const cy = gy - r - px(B * 0.075);
    ellipse(grid, cx, cy, r, r, (nx, ny, x, y) => {
      if (rendering.lightNone) return accent[RAMP.light];
      const glint = Math.hypot(nx - rendering.lx * 0.42, ny - (rendering.ly || -0.4) * 0.6);
      if (glint < 0.28) return accent[RAMP.specular];
      // Light also collects on the far rim, which is what makes it glass.
      if (Math.hypot(nx, ny) > 0.72 && nx * rendering.lx + ny * rendering.ly < -0.35) return accent[RAMP.light];
      return accent[tone(rendering, nx * 1.1, ny * 1.1, x, y)];
    });
    // A clawed metal cradle and two orbiting shards.
    for (const side of [-1, 1])
      stroke(grid, [[cx, cy + r * 1.3], [cx + side * r * 1.1, cy + r * 1.25], [cx + side * r * 1.18, cy + r * 0.2]],
        (t) => Math.max(0.6, B * 0.017 * (1.25 - t * 0.7)), (nx, ny, t, x, y) => metal[materialTone("metal", rendering, nx, ny, x, y)], 24);
    band(kit, cy + r * 1.15, Math.max(1, B * 0.03), px(B * 0.045), metal);
    const shard = Math.max(1, B * 0.022);
    for (const [dx, dy] of [[-1.55, -0.75], [1.5, -1.1]])
      polygon(grid, [[cx + dx * r, cy + dy * r - shard * 1.7], [cx + dx * r + shard, cy + dy * r], [cx + dx * r, cy + dy * r + shard * 1.7], [cx + dx * r - shard, cy + dy * r]],
        (nx) => accent[nx < 0 ? RAMP.highlight : RAMP.base]);
  },
};

export function drawWeapon(layout, values, palette, style) {
  const draw = WEAPONS[values.weapon];
  if (!draw) return null;
  const B = gearScale(layout);
  const { hand, upper, fore } = solveStance(values, layout);
  const sign = hand === "left" ? -1 : 1;
  const out = values.view === "side" ? layout.facing : sign;
  // Pole weapons are cut so that the butt stands on the ground at rest.
  const pole = ["staff", "spear"].includes(values.weapon);
  const handY = handAt(layout, hand, upper, fore).y;
  const room = layout.groundY - handY - 1;
  const tall = pole ? Math.min(B * REACH_UP[values.weapon], handY - 2) : B * REACH_UP[values.weapon];
  const scale = Math.min(1, LIMIT / Math.max(1, room + tall));
  const up = Math.max(6, Math.round(tall * (pole ? scale : 1)));
  const down = Math.max(3, Math.round(pole ? room * scale : B * 0.34));
  const cx = Math.ceil(B * 0.3) + 8;
  const gy = Math.ceil(Math.max(up, B * 0.68)) + 6;
  const grid = new Grid(cx * 2, gy + Math.ceil(Math.max(down, B * 0.42)) + 6, -1);
  const kit = {
    grid, cx, gy, B, up, down, out, values,
    rendering: characterRendering(values, layout),
    metal: metalRamp(palette, values),
    accent: palette.tones(values.accentColor),
    wood: palette.fixedRamp("wood"),
    leather: palette.fixedRamp("leather"),
    paper: palette.fixedRamp("paper"),
    after: null,
  };
  draw(kit);
  // The grip belongs in the middle of the palm, half a hand below the wrist.
  const arm = layout.arm[hand];
  const part = finish(grid, palette, values, style, cx, gy, { x: arm.x, y: arm.wristY + Math.round(layout.arm.handSize * 0.5) }, { after: kit.after });
  if (!part) return null;
  const carried = PALM_UP.has(values.weapon) || values.weapon === "shield";
  const far = values.view === "side" && !arm.near;
  return { ...part, hand, z: values.view === "back" ? 18 : far ? 9 : carried ? 35 : 23 };
}

/* -------------------------------------------------------------------------- */
/* Drapes behind the body                                                     */
/* -------------------------------------------------------------------------- */

// Shoulder line that clears the arms, measured in rows below the neck base.
function shoulderDrape(layout, ease = 1) {
  const neck = layout.neckW * 0.6 + 1;
  const outer = layout.shoulderW / 2 + layout.arm.thickness * 0.46 + ease;
  const drop = layout.slopeRows + layout.arm.thickness * 0.35;
  return { neck, outer, drop, half: (d) => (d >= drop ? outer + (d - drop) * 0.17 : lerp(neck, outer, Math.pow(clamp((d + 1) / (drop + 1), 0, 1), 0.62))) };
}

export function drawCape(layout, values, palette, style) {
  if (!["cape", "cloak"].includes(values.outerwear)) return null;
  const cloak = values.outerwear === "cloak";
  const B = layout.bodyH;
  const rendering = characterRendering(values, layout);
  const ramp = palette.tones(values.outerColor);
  const trim = palette.tones(values.accentColor);
  const back = values.view === "back";
  const side = values.view === "side";
  const reach = layout.groundY - layout.torsoTop;
  const rows = Math.max(5, Math.min(LIMIT - 4, Math.round(reach * (cloak ? 0.97 : 0.84))));
  const line = shoulderDrape(layout, 0);
  const top = Math.max(2, layout.shoulderW * (cloak ? 0.52 : 0.42));
  const bottom = Math.min(LIMIT / 2, layout.shoulderW * 0.5 + B * (cloak ? 0.17 : 0.215));
  const cx = Math.ceil(Math.max(bottom, line.outer) + B * 0.34) + 6;
  const grid = new Grid(cx * 2, rows + 14, -1);
  const y0 = 6;
  const folds = cloak ? 7 : 5;
  const away = side ? -layout.facing : 0;
  const hemDepth = Math.max(1, B * (cloak ? 0.012 : 0.035));
  const trimRows = px(B * 0.024);
  const width = (row) => {
    const t = row / rows;
    const start = lerp(line.neck, top, Math.min(1, row / Math.max(1, line.drop)));
    if (side) return lerp(start * 0.7, B * (cloak ? 0.2 : 0.17), smooth(t * 1.1));
    // A cape flares from the shoulder; a cloak drops as a heavy column.
    return cloak ? lerp(start, bottom, Math.pow(t, 0.55)) : lerp(start, bottom, Math.pow(t, 0.85));
  };
  sweep(grid, { cx, y: y0, rows, half: width, shift: (row) => (side ? away * (layout.torsoH * 0.08 + Math.pow(row / rows, 1.25) * B * (cloak ? 0.15 : 0.27)) : 0) }, (nx, row, x, y) => {
    const t = row / rows;
    // The hem rises between folds, which gives the bottom edge its rhythm.
    const wave = Math.sin(nx * folds * 1.55 + (cloak ? 0.4 : 0));
    const hem = rows - 1 - (1 - Math.abs(wave)) * hemDepth - (side ? 0 : Math.pow(Math.abs(nx), 3) * B * 0.04);
    if (row > hem) return -1;
    const strength = smooth(t * 1.6);
    const lining = !back && !side;
    let slot = foldTone(rendering, nx * (lining ? -0.7 : 0.9), t * 0.4 - 0.1, x, y, wave * strength);
    // Seen from the front this is the shaded inside of the cloth.
    if (lining) slot = Math.max(RAMP.deep, slot - 1);
    if (row > hem - trimRows && !(cloak && B < 50)) return trim[lining ? Math.max(RAMP.deep, slot) : slot];
    return ramp[slot];
  });
  if (back && !cloak && B > 34) {
    // A simple woven crest on the outside of the cape.
    const r = B * 0.085;
    const y = y0 + rows * 0.36;
    polygon(grid, [[cx, y - r * 1.35], [cx + r, y], [cx, y + r * 1.35], [cx - r, y]], (nx, ny) => trim[tone(rendering, nx, ny)]);
    polygon(grid, [[cx, y - r * 0.7], [cx + r * 0.5, y], [cx, y + r * 0.7], [cx - r * 0.5, y]], ramp[RAMP.base]);
  }
  return finish(grid, palette, values, style, cx, y0, { x: layout.centerX, y: layout.torsoTop + 1 });
}

/* -------------------------------------------------------------------------- */
/* Drapes over the shoulders                                                  */
/* -------------------------------------------------------------------------- */

function drapeFront(kit, { depth, from = -1, ramp, open = null, hem = null, folds = 5, curve = 0, fringe = null, bias = 0, ease = 1, taper = 0 }) {
  const { grid, cx, top, layout, rendering, face } = kit;
  const line = shoulderDrape(layout, ease);
  sweep(grid, { cx, y: top + from, rows: depth - from, half: (row) => line.half(row + from) - Math.max(0, row + from - line.drop) * taper }, (nx, row, x, y, i, width) => {
    const d = row + from;
    const off = nx * width * 0.5;
    const end = depth - curve * nx * nx;
    if (d > end) return -1;
    // Openings follow the chest, which turns with the figure in side view.
    if (open && Math.abs(off - face * layout.shoulderW * 0.42) < open(d)) return -1;
    if (fringe && d > end - fringe.rows) return x % 2 ? -1 : fringe.ramp[tone(rendering, nx)];
    if (hem && d > end - hem.rows - (fringe?.rows || 0)) return hem.ramp[tone(rendering, nx * 0.9)];
    const wave = Math.sin(nx * folds * 1.6 + 0.6) * smooth((d - line.drop * 0.4) / Math.max(1, depth * 0.5));
    return ramp[foldTone(rendering, nx, d < line.drop ? -0.55 : 0.1, x, y, wave, bias)];
  });
  return line;
}

function clasp(kit, x, y, radius, ramp, jewel) {
  const { grid, rendering } = kit;
  ellipse(grid, x, y, radius, radius, (nx, ny, px0, py0) => ramp[tone(rendering, nx, ny, px0, py0)]);
  if (radius >= 2) ellipse(grid, x, y, radius * 0.5, radius * 0.5, jewel[RAMP.light]);
}

// Rolled cloth around the neck, used by hoods, cowls and scarves.
function neckRoll(kit, ramp, { half, rise, drop, creases = 2 }) {
  const { grid, cx, top, rendering } = kit;
  const rows = rise + drop;
  sweep(grid, { cx, y: top - rise, rows, half: (row) => half * (0.86 + 0.2 * Math.sin(((row + 0.5) / rows) * Math.PI)) }, (nx, row, x, y) => {
    const t = (row + 0.5) / rows;
    const crease = (t * (creases + 1) + nx * nx * 0.55 + nx * 0.12) % 1;
    if (rows > 3 && crease > 0.8) return ramp[RAMP.deep];
    return ramp[foldTone(rendering, nx * 0.9, crease * 1.4 - 0.7, x, y, 0)];
  });
}

export function drawMantle(layout, values, palette, style) {
  const outer = ["cape", "cloak", "shawl", "mantle"].includes(values.outerwear) ? values.outerwear : null;
  const scarf = ["shawl", "long-scarf"].includes(values.scarf) ? values.scarf : null;
  if (!outer && !scarf) return null;
  const B = layout.bodyH;
  const back = values.view === "back";
  const face = values.view === "side" ? layout.facing : 0;
  const cx = Math.ceil(layout.shoulderW * 0.5 + layout.arm.thickness + B * 0.42) + 6;
  const top = Math.ceil(layout.neckH + layout.headH * 0.25 + B * 0.06) + 5;
  const grid = new Grid(cx * 2, top + Math.ceil(B * 0.62) + 8, -1);
  const kit = { grid, cx, top, layout, face, rendering: characterRendering(values, layout) };
  const accent = palette.tones(values.accentColor);
  const cloth = outer ? palette.tones(values.outerColor) : null;
  const line = shoulderDrape(layout);
  const seam = px(B * 0.024);
  const frontX = cx + face * layout.shoulderW * 0.42;
  if (outer === "cape") {
    // Only the shoulders are covered; a chain joins the two clasps.
    const depth = Math.round(line.drop + layout.arm.thickness * 0.72);
    drapeFront(kit, { depth, ramp: cloth, folds: 3, curve: -B * 0.03,
      open: back ? null : (d) => layout.neckW * 0.62 + Math.max(0, d) * 1.05, hem: { rows: seam, ramp: accent } });
    if (!back) {
      const reach = layout.shoulderW * 0.29;
      const y = top + Math.max(1, Math.round(layout.slopeRows * 0.85 + B * 0.015));
      const pair = face ? [frontX] : [cx - reach, cx + reach];
      if (!face)
        for (let x = Math.round(cx - reach); x < Math.round(cx + reach); x++) {
          const u = (x + 0.5 - cx) / reach;
          const sag = Math.round((1 - u * u) * B * 0.045);
          grid.rect(x, y + sag, 1, kit.rendering.unit, accent[x % 2 ? RAMP.highlight : RAMP.shadow]);
        }
      for (const x of pair) clasp(kit, x, y, Math.max(1, B * 0.028), accent, accent);
    }
  } else if (outer === "cloak") {
    const depth = Math.round(line.drop + layout.arm.left.upperLen * 1.02);
    drapeFront(kit, { depth, ramp: cloth, folds: 6, curve: B * 0.03, ease: Math.max(1, B * 0.02),
      open: back || face ? null : (d) => (d < line.drop * 0.8 ? 0 : (d - line.drop * 0.8) * 0.62), hem: { rows: seam, ramp: cloth } });
    // The lowered hood sits in heavy rolls around the neck.
    neckRoll(kit, cloth, { half: Math.max(layout.neckW * 0.95, layout.shoulderW * 0.34) + 1, rise: Math.max(1, Math.round(layout.neckH * 0.7 + B * 0.02)), drop: px(layout.slopeRows * 0.6 + B * 0.045, 2), creases: back ? 3 : 2 });
    if (!back) clasp(kit, frontX, top + Math.round(line.drop * 0.8 + B * 0.012), Math.max(1.2, B * 0.032), accent, accent);
  } else if (outer === "shawl") {
    // A wide knitted wrap: tied at the chest, longest in the middle, fringed.
    const depth = Math.round(line.drop + layout.torsoH * (back ? 0.66 : 0.56));
    drapeFront(kit, { depth, ramp: cloth, folds: 4, curve: layout.torsoH * 0.34, taper: 0.25, ease: Math.max(1, B * 0.012),
      open: back || face ? null : (d) => Math.max(0, layout.neckW * 0.72 - Math.max(0, d) * 0.62),
      hem: { rows: seam, ramp: accent }, fringe: { rows: px(B * 0.035), ramp: cloth } });
    if (!back) {
      const y = top + Math.round(line.drop + layout.torsoH * 0.17);
      const knot = Math.max(1.4, B * 0.036);
      for (const side of [-1, 1])
        polygon(grid, [[frontX, y], [frontX + side * knot * 2.1, y + knot * 3.4], [frontX + side * knot * 0.4, y + knot * 3.8]], cloth[side * kit.rendering.lx > 0 ? RAMP.light : RAMP.shadow]);
      ellipse(grid, frontX, y, knot * 1.2, knot, (nx, ny, x, y0) => cloth[tone(kit.rendering, nx, ny, x, y0)]);
    }
  } else if (outer === "mantle") {
    const depth = Math.round(line.drop + layout.arm.left.upperLen * 0.62);
    drapeFront(kit, { depth, ramp: cloth, folds: 6, ease: Math.max(1, B * 0.022),
      open: back || B < 30 ? null : (d) => (d > depth * 0.45 ? (d - depth * 0.45) * 0.3 : 0), hem: { rows: seam + (B > 60 ? 1 : 0), ramp: accent } });
    // A scalloped fur collar makes the short capelet unmistakable.
    const fur = palette.fixedRamp("shirt");
    const tuft = Math.max(1.3, B * 0.042);
    const ring = Math.max(5, Math.round((layout.shoulderW * 0.9) / tuft));
    for (let i = 0; i <= ring; i++) {
      const u = (i / ring) * 2 - 1;
      const x = cx + u * layout.shoulderW * 0.44;
      const y = top + layout.slopeRows * 0.5 + (back ? 0 : (1 - u * u) * B * 0.05);
      ellipse(grid, x, y, tuft, tuft * 1.12, (nx, ny, x0, y0) => fur[ny > 0.45 ? RAMP.shadow : tone(kit.rendering, nx * 0.6 + u * 0.5, ny, x0, y0)]);
    }
    if (!back) clasp(kit, frontX, top + Math.round(layout.slopeRows * 0.5 + B * 0.075), Math.max(1, B * 0.028), accent, accent);
  }
  if (scarf) {
    const ramp = palette.tones(values.scarfColor);
    const half = Math.max(layout.neckW * 0.82, layout.headW * 0.27) + 1;
    if (scarf === "shawl") {
      // A soft cowl that pools over the chest without reaching the arms.
      const depth = px(layout.slopeRows + layout.torsoH * 0.27, 3);
      const wide = Math.max(half, layout.shoulderW * 0.47);
      const rise = Math.max(1, Math.round(layout.neckH * 0.55));
      sweep(grid, { cx, y: top - rise, rows: rise + depth, half: (row) => {
        const t = (row + 0.5) / (rise + depth);
        return lerp(half * 0.9, wide, smooth(t * 2.2)) * Math.sqrt(Math.max(0.02, 1 - Math.pow(Math.max(0, t - 0.4) / 0.6, 2.4)));
      } }, (nx, row, x, y) => {
        const swag = (row / Math.max(2, B * 0.055) - (1 - nx * nx) * 0.9 + 4) % 1;
        if (swag > 0.78 && row > 1) return ramp[RAMP.shadow];
        return ramp[foldTone(kit.rendering, nx, swag - 0.6, x, y, 0)];
      });
    } else {
      // The free end streams away; the other hangs down the front.
      const stripes = (t) => t > 0.7 && t < 0.92 && Math.floor(t * 26) % 2 === 0;
      const paint = (nx, ny, t, x, y) => t > 0.985 || (t > 0.93 && (x + y) % 2) ? -1 : (stripes(t) ? accent : ramp)[foldTone(kit.rendering, nx, ny, x, y, Math.sin(t * 13) * 0.8)];
      const thick = Math.max(1.4, B * 0.036);
      const away = face ? -face : 1;
      stroke(grid, [[cx + away * half * 0.6, top], [cx + away * layout.shoulderW * 0.75, top - B * 0.04], [cx + away * layout.shoulderW * 0.72, top + B * 0.24], [cx + away * (layout.shoulderW * 0.5 + B * 0.24), top + B * 0.17]],
        (t) => thick * lerp(0.85, 1.35, t), paint);
      if (!back) {
        const x = cx + (face ? face * layout.shoulderW * 0.2 : -half * 0.42);
        const fall = Math.round(layout.torsoH * 0.86);
        sweep(grid, { cx: x, y: top, rows: fall, side: -1, half: (row) => thick * lerp(0.95, 1.3, row / fall) }, (nx, row, x0, y0) => {
          const t = row / fall;
          if (row >= fall - px(B * 0.026) && x0 % 2) return -1;
          return (stripes(t) ? accent : ramp)[foldTone(kit.rendering, nx, 0, x0, y0, Math.sin(nx * 4 + t * 3))];
        });
      }
      neckRoll(kit, ramp, { half, rise: Math.max(1, Math.round(layout.neckH * 0.8 + layout.headH * 0.03)), drop: px(layout.slopeRows * 0.7 + B * 0.03, 2) });
    }
  }
  return finish(grid, palette, values, style, cx, top, { x: layout.centerX, y: layout.torsoTop });
}

/* -------------------------------------------------------------------------- */
/* Wings and tails                                                            */
/* -------------------------------------------------------------------------- */

// One flight feather or covert: a rounded blade from its root to its tip.
function feather(grid, root, tip, half, paint) {
  const length = Math.hypot(tip[0] - root[0], tip[1] - root[1]);
  if (length < 1) return;
  const ax = (tip[0] - root[0]) / length;
  const ay = (tip[1] - root[1]) / length;
  const left = Math.floor(Math.min(root[0], tip[0]) - half - 1);
  const right = Math.ceil(Math.max(root[0], tip[0]) + half + 1);
  const top = Math.floor(Math.min(root[1], tip[1]) - half - 1);
  const bottom = Math.ceil(Math.max(root[1], tip[1]) + half + 1);
  for (let y = top; y <= bottom; y++)
    for (let x = left; x <= right; x++) {
      const dx = x + 0.5 - root[0];
      const dy = y + 0.5 - root[1];
      const along = (dx * ax + dy * ay) / length;
      if (along < -0.02 || along > 1) continue;
      const across = (dy * ax - dx * ay) / half;
      const edge = along > 0.72 ? Math.sqrt(Math.max(0, 1 - ((along - 0.72) / 0.28) ** 2)) : 0.8 + along * 0.28;
      if (Math.abs(across) > edge) continue;
      grid.set(x, y, paint(across / Math.max(0.1, edge), along, x, y));
    }
}

function featherWing(kit, sign, span) {
  const { grid, cx, y0, tall, ramp, accent, rendering } = kit;
  const at = (u, v) => [cx + sign * u * span, y0 + v * tall];
  // The leading edge climbs to the wrist and then falls away to the tip.
  const edge = (t) => {
    const [u, v] = bezier([[0.04, 0.02], [0.24, -0.86], [0.66, -1.02], [1, -0.62]], t);
    return at(u, v);
  };
  const lit = rendering.lightNone || sign * rendering.lx >= 0 ? 0 : -1;
  const row = (count, from, to, length, half, lean, lift) => {
    for (let i = 0; i < count; i++) {
      const t = lerp(from, to, count === 1 ? 0 : i / (count - 1));
      const root = edge(t);
      const reach = length(t) * tall;
      const angle = lerp(lean[0], lean[1], t);
      const tip = [root[0] + sign * Math.sin(angle) * reach, root[1] + Math.cos(angle) * reach];
      feather(grid, root, tip, half, (nx, along) => {
        if (nx * sign > 0.62) return ramp[RAMP.shadow + (lift > 1 ? 1 : 0)];
        const slot = RAMP.base + lit + (lift > 1 ? 1 : 0) + (along > 0.86 && lift === 0 ? -1 : 0) + (nx * sign < -0.45 ? 1 : 0);
        return ramp[clamp(slot, RAMP.shadow, RAMP.highlight)];
      });
    }
  };
  const base = Math.max(1.05, tall * 0.062);
  row(tall > 26 ? 9 : 6, 0.12, 1, (t) => 0.62 + Math.sin(t * Math.PI * 0.62) * 0.62, base * 1.12, [0.05, 0.62], 0);
  row(tall > 26 ? 8 : 5, 0.06, 0.94, (t) => 0.42 + Math.sin(t * Math.PI * 0.8) * 0.26, base * 1.05, [0.02, 0.56], 1);
  row(tall > 26 ? 8 : 5, 0.04, 0.9, () => 0.25, base * 1.05, [0, 0.5], 2);
  stroke(grid, [edge(0), at(0.24, -0.86), at(0.66, -1.02), edge(1)], (t) => Math.max(0.8, tall * 0.045 * (1.15 - t * 0.6)), (nx, ny, t, x, y) => ramp[Math.min(RAMP.highlight, tone(rendering, nx, ny, x, y) + 1)]);
  // A small gold cuff at the wrist ties the wings to the outfit's trim.
  const cuff = edge(0.52);
  ellipse(grid, cuff[0], cuff[1], Math.max(0.9, tall * 0.035), Math.max(0.9, tall * 0.035), accent[RAMP.light]);
}

function dragonWing(kit, sign, span) {
  const { grid, cx, y0, tall, ramp, claw, rendering } = kit;
  const at = (u, v) => [cx + sign * u * span, y0 + v * tall];
  const root = at(0.03, 0);
  const wrist = at(0.52, -0.66);
  const tips = [at(1, -0.36), at(0.95, 0.26), at(0.67, 0.62), at(0.34, 0.6)];
  const body = at(0.05, 0.34);
  const shade = rendering.lightNone || sign * rendering.lx >= 0 ? 0 : -1;
  // Membrane panels sag between the fingers, so the trailing edge is scalloped.
  const panel = (from, to, slot) => {
    const points = [wrist, from];
    const mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    const pull = [lerp(mid[0], wrist[0], 0.34), lerp(mid[1], wrist[1], 0.34)];
    for (let i = 1; i < 8; i++) points.push(bezier([from, pull, to], i / 8));
    points.push(to);
    polygon(grid, points, (nx, ny, x, y) => {
      const near = Math.hypot(x + 0.5 - wrist[0], y + 0.5 - wrist[1]) / tall;
      return ramp[clamp(slot + shade + (near < 0.3 ? -1 : 0), RAMP.deep, RAMP.light)];
    });
  };
  polygon(grid, [root, wrist, tips[3], body], ramp[clamp(RAMP.shadow + shade, RAMP.deep, RAMP.base)]);
  panel(tips[3], body, RAMP.shadow);
  panel(tips[2], tips[3], RAMP.base);
  panel(tips[1], tips[2], RAMP.shadow);
  panel(tips[0], tips[1], RAMP.base);
  const bone = Math.max(0.75, tall * 0.028);
  const paint = (nx, ny, t, x, y) => ramp[Math.min(RAMP.highlight, tone(rendering, nx, ny, x, y) + 2)];
  for (const tip of tips)
    stroke(grid, [wrist, [lerp(wrist[0], tip[0], 0.5), lerp(wrist[1], tip[1], 0.5) - tall * 0.05], tip], (t) => bone * (1.1 - t * 0.6), paint, 32);
  stroke(grid, [root, at(0.2, -0.3), wrist], (t) => bone * lerp(2, 1.5, t), paint, 32);
  const hook = Math.max(1.6, tall * 0.085);
  polygon(grid, [[wrist[0] - sign * hook * 0.4, wrist[1] + 1], [wrist[0] + sign * hook * 0.55, wrist[1] - hook * 1.7], [wrist[0] + sign * hook * 0.6, wrist[1] + 1]], claw[RAMP.light]);
}

export function drawWings(layout, values, palette, style) {
  if (!["feather", "dragon"].includes(values.wings)) return null;
  const B = layout.bodyH;
  const S = gearScale(layout);
  const scaly = values.wings === "dragon";
  const total = Math.min(LIMIT / 2 - 9, layout.width * 0.49 - 2, S * (scaly ? 0.68 : 0.72));
  const tall = Math.min(LIMIT * 0.45, S * (scaly ? 0.52 : 0.4));
  // The outermost feathers lean past the end of the wing bone.
  const span = scaly ? total : Math.max(3, total - tall * 0.64);
  const cx = Math.ceil(total) + 8;
  const y0 = Math.ceil(tall * 1.15) + 6;
  const grid = new Grid(cx * 2, y0 + Math.ceil(tall * 1.35) + 8, -1);
  const kit = {
    grid, cx, y0, tall,
    ramp: palette.tones(values.wingColor),
    accent: palette.tones(values.accentColor),
    claw: palette.fixedRamp("horn"),
    rendering: characterRendering(values, layout),
  };
  const draw = scaly ? dragonWing : featherWing;
  if (values.view === "side") {
    // Both wings sweep back; the far one shows as a narrower, higher echo.
    draw({ ...kit, y0: y0 - tall * 0.08 }, -layout.facing, span * 0.62);
    draw(kit, -layout.facing, span * 0.95);
  } else {
    draw(kit, -1, span);
    draw(kit, 1, span);
  }
  return finish(grid, palette, values, style, cx, y0, { x: layout.centerX, y: Math.round(layout.shoulderY + B * 0.05) });
}

export function drawTail(layout, values, palette, style) {
  const kind = values.tail;
  if (!["cat", "fox", "dragon"].includes(kind)) return null;
  const S = Math.min(LIMIT, gearScale(layout));
  const rendering = characterRendering(values, layout);
  const ramp = palette.tones(values.tailColor);
  const accent = palette.tones(values.accentColor);
  const cream = palette.fixedRamp("shirt");
  // Weapons sit on the right, so tails sweep to the open side.
  const dir = values.view === "side" ? -layout.facing : -1;
  const cx = Math.ceil(S * 0.8) + 8;
  const y0 = Math.ceil(S * 0.46) + 8;
  const grid = new Grid(cx * 2, y0 + Math.ceil(S * 0.62) + 8, -1);
  const at = (u, v) => [cx + dir * u * S, y0 + v * S];
  const hip = layout.hipW / 2 / S;
  if (kind === "cat") {
    const r = Math.max(1, S * 0.024);
    stroke(grid, [at(0, 0), at(hip + 0.22, 0.2), at(hip + 0.36, -0.06), at(hip + 0.02, -0.22), at(hip + 0.2, -0.4)],
      (t) => r * (t > 0.9 ? 1.2 : 1.05),
      (nx, ny, t, x, y) => (t > 0.84 ? cream : ramp)[tone(rendering, nx, ny, x, y) - (t > 0.3 && t < 0.84 && Math.floor(t * 18) % 4 === 0 ? 1 : 0)], 64);
  } else if (kind === "fox") {
    const r = S * 0.125;
    stroke(grid, [at(0, 0), at(hip + 0.24, 0.32), at(hip + 0.44, 0.02), at(hip + 0.26, -0.34)],
      (t) => Math.max(1, r * (t < 0.62 ? lerp(0.24, 1, smooth(t / 0.62)) : Math.sqrt(Math.max(0.01, 1 - ((t - 0.62) / 0.4) ** 2)))),
      (nx, ny, t, x, y) => {
        const jag = Math.sin(nx * 7 + ny * 5) * 0.05;
        return (t > 0.7 + jag ? cream : ramp)[foldTone(rendering, nx, ny, x, y, Math.sin((nx - ny) * 5 + t * 9))];
      }, 64);
  } else {
    const path = [at(0, -0.02), at(hip + 0.1, 0.42), at(hip + 0.34, 0.5), at(hip + 0.52, 0.16)];
    const r = S * 0.072;
    const radius = (t) => Math.max(0.8, r * (1 - t * 0.78));
    // Back plates, body with a pale belly, then a barbed tip.
    const plates = S > 48 ? 7 : 4;
    for (let i = 1; i <= plates; i++) {
      const t = i / (plates + 1);
      const [x, y] = bezier(path, t);
      const [x2, y2] = bezier(path, t + 0.02);
      const length = Math.hypot(x2 - x, y2 - y) || 1;
      const n = [((y2 - y) / length) * dir, (-(x2 - x) / length) * dir];
      const out = n[1] > 0.2 ? -1 : 1;
      const h = radius(t) + Math.max(1.6, S * 0.034 * (1.2 - t * 0.5));
      const w = Math.max(1.2, S * 0.026);
      const d = [(x2 - x) / length, (y2 - y) / length];
      polygon(grid, [[x - d[0] * w, y - d[1] * w], [x + n[0] * h * out + d[0] * w * 0.6, y + n[1] * h * out + d[1] * w * 0.6], [x + d[0] * w, y + d[1] * w]], accent[RAMP.base]);
    }
    stroke(grid, path, radius, (nx, ny, t, x, y) => {
      if (Math.floor(t * 40) % 4 === 0 && r > 3) return ramp[RAMP.shadow];
      return ramp[tone(rendering, nx, ny, x, y)];
    }, 64);
    const tip = bezier(path, 1);
    const b = Math.max(2, S * 0.05);
    polygon(grid, [[tip[0], tip[1] - b * 1.9], [tip[0] + b, tip[1] + b * 0.4], [tip[0], tip[1]], [tip[0] - b, tip[1] + b * 0.4]], accent[RAMP.light]);
  }
  return finish(grid, palette, values, style, cx, y0, { x: layout.centerX, y: Math.round(layout.hipY - layout.torsoH * 0.06) });
}

/* -------------------------------------------------------------------------- */
/* Auras                                                                      */
/* -------------------------------------------------------------------------- */

// A four-point star with a bright heart and tinted tips.
function spark(grid, x, y, size, ramp) {
  x = Math.round(x);
  y = Math.round(y);
  if (size < 1) {
    grid.set(x, y, ramp[RAMP.base]);
    return;
  }
  const limit = Math.pow(size + 0.35, 0.62);
  for (let dy = -size; dy <= size; dy++)
    for (let dx = -size; dx <= size; dx++) {
      const reach = (Math.pow(Math.abs(dx), 0.62) + Math.pow(Math.abs(dy), 0.62)) / limit;
      if (reach > 1) continue;
      grid.set(x + dx, y + dy, ramp[reach > 0.8 ? RAMP.shadow : reach > 0.5 ? RAMP.base : reach > 0.2 ? RAMP.light : RAMP.specular]);
    }
}

// One continuous zigzag: a wide coloured glow under a thin hot core.
function bolt(grid, rng, from, to, swing, thick, ramp) {
  const steps = 4;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy) || 1;
  const normal = [-dy / length, dx / length];
  const path = [from];
  const first = rng.chance(0.5) ? 1 : -1;
  for (let i = 1; i < steps; i++) {
    const offset = first * (i % 2 ? 1 : -1) * swing * rng.float(0.75, 1.1);
    // Kinks double back a little, which separates lightning from a wavy line.
    const t = (i + (i % 2 ? 0.28 : -0.28)) / steps;
    path.push([from[0] + dx * t + normal[0] * offset, from[1] + dy * t + normal[1] * offset]);
  }
  path.push(to);
  // On tiny canvases a full rim would read as a hollow tube.
  const glow = swing < 4 ? thick + 1 : thick + 2;
  const trace = (slot, width) => {
    for (let i = 1; i < path.length; i++) grid.line(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1], ramp[slot], width);
  };
  return { glow: () => trace(RAMP.base, glow), core: () => trace(RAMP.specular, thick) };
}

export function drawAura(layout, values, palette, style, rng = createRandom(1, "aura")) {
  if (!values.aura || values.aura === "none") return null;
  const S = gearScale(layout);
  const unit = Math.max(1, Math.round(S / 90));
  const ramp = palette.tones(values.auraColor);
  // The canvas window the aura may use, positioned for the effect on canvases
  // where the figure is taller than one part can be.
  const width = Math.min(LIMIT, layout.width);
  const fullTop = Math.max(0, Math.round(layout.headTop - layout.headH * 0.45));
  const full = layout.groundY + 2 - fullTop;
  const height = Math.min(LIMIT, full);
  const originY = values.aura === "holy" ? fullTop : layout.groundY + 2 - height;
  const originX = layout.centerX - Math.floor(width / 2);
  const grid = new Grid(width, height, -1);
  const cx = Math.floor(width / 2);
  const ground = layout.groundY - originY;
  const mid = (layout.torsoTop + layout.groundY) / 2 - originY;
  const bodyHalf = layout.shoulderW / 2 + layout.arm.thickness * 1.4 + S * 0.05;
  const outer = Math.min(width / 2 - 2 * unit, bodyHalf + S * 0.32);
  const chin = layout.chinY - originY;
  const headTop = layout.headTop - originY;
  const clearHead = (x, y) => Math.abs(x + 0.5 - cx) < layout.headW * 0.68 && y > headTop - layout.headH * 0.12 && y < chin + layout.headH * 0.08;
  const ring = (index, count, inner = 1) => {
    const angle = ((index + rng.float(0.15, 0.85)) / count) * Math.PI * 2;
    const distance = rng.float(inner, 1);
    return [cx + Math.cos(angle) * lerp(bodyHalf, outer, distance), mid + Math.sin(angle) * (full * 0.5) * lerp(0.78, 1, distance)];
  };
  if (values.aura === "sparkles") {
    for (let i = 0; i < 16; i++) {
      const [x, y] = ring(i, 16, 0);
      const size = i % 4 === 0 ? 0.062 : i % 2 ? 0.024 : 0.04;
      spark(grid, x, y, Math.max(1, Math.round(S * size)), ramp);
    }
  } else if (values.aura === "flames") {
    // Tongues rise highest beside the body and stay low in front of the feet.
    const count = S < 50 ? 9 : 13;
    for (const layer of [0, 1]) {
      for (let i = 0; i < count; i++) {
        const u = (i / (count - 1)) * 2 - 1;
        const x = cx + u * outer * 0.96;
        const tall = S * (0.07 + 0.42 * bump(Math.abs(u), 0.72, 0.24)) * rng.float(0.75, 1.15) * (layer ? 0.55 : 1);
        const half = Math.max(1.2, (outer / count) * (layer ? 0.75 : 1.25));
        const lean = rng.float(-0.5, 0.5) * half;
        const rows = Math.max(2, Math.round(tall));
        sweep(grid, { cx: x, y: Math.round(ground - rows + 1), rows, side: 1, shift: (row) => lean * Math.sin((1 - row / rows) * 4), half: (row) => half * Math.pow((row + 0.5) / rows, 0.62) },
          (nx, row) => ramp[layer ? (row / rows > 0.45 ? RAMP.specular : RAMP.highlight) : row / rows < 0.25 ? RAMP.shadow : RAMP.base]);
      }
    }
    for (let i = 0; i < 9; i++) {
      const side = i % 2 ? 1 : -1;
      const x = Math.round(cx + side * rng.float(bodyHalf, outer));
      const y = Math.round(ground - S * rng.float(0.45, 0.85));
      grid.rect(x, y, unit, S < 50 ? 1 : unit * 2, ramp[i % 3 ? RAMP.base : RAMP.light]);
    }
  } else if (values.aura === "holy") {
    // Halo, light shafts and a ring of light on the ground.
    const rx = layout.headW * 0.52;
    const ry = Math.max(1.6, layout.headH * 0.12);
    const haloY = Math.max(ry + 1, headTop - layout.headH * 0.24);
    const band = Math.max(1, S * 0.018);
    const inner = [Math.max(1, rx - band * 1.8), Math.max(0.7, ry - band)];
    ellipse(grid, cx, haloY, rx, ry, (nx, ny) => {
      if (Math.hypot((nx * rx) / inner[0], (ny * ry) / inner[1]) < 1) return -1;
      return ramp[ny > 0.55 ? RAMP.shadow : ny < -0.4 ? RAMP.base : nx * nx < 0.3 ? RAMP.specular : RAMP.light];
    });
    for (const [u, share] of [[-1, 0.62], [-0.72, 0.86], [0.72, 0.8], [1, 0.56]]) {
      const x = Math.round(cx + u * outer * 0.94);
      const rows = Math.round(full * share * rng.float(0.8, 1));
      const from = Math.round(Math.min(height, ground) - rows - full * 0.06);
      for (let row = 0; row < rows; row++) {
        const fade = Math.min(row, rows - row) / rows;
        if (fade < 0.18 && (row + x) % 2) continue;
        if (fade < 0.08 && row % 3) continue;
        grid.rect(x, from + row, unit, 1, ramp[RAMP.base]);
        if (fade > 0.24) grid.rect(x + unit, from + row, unit, 1, ramp[RAMP.highlight]);
      }
    }
    if (ground < height) {
      const gx = outer * 0.86;
      const gy = Math.max(1.6, S * 0.045);
      ellipse(grid, cx, ground - gy, gx, gy, (nx, ny) => {
        const edge = Math.min(gy * 0.45, 1 + S * 0.006);
        if (Math.hypot((nx * gx) / (gx - edge * 3), (ny * gy) / (gy - edge)) < 1) return -1;
        return ramp[ny > 0 ? RAMP.base : RAMP.light];
      });
    }
    for (let i = 0; i < 6; i++) {
      const [x, y] = ring(i, 6, 0.1);
      spark(grid, x, y, Math.max(1, Math.round(S * 0.034)), ramp);
    }
  } else if (values.aura === "dark") {
    // Heavy curling smoke with a pale rim, plus drifting motes.
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const base = cx + side * lerp(bodyHalf * 0.86, outer * 0.95, i / 2);
        const rise = S * lerp(0.86, 0.5, i / 2) * rng.float(0.88, 1.1);
        const sway = S * rng.float(0.08, 0.15) * (i % 2 ? -1 : 1) * side;
        const r = Math.max(1.4, S * 0.05);
        stroke(grid, [[base, ground], [base + sway * 1.6, ground - rise * 0.35], [base - sway * 1.7, ground - rise * 0.7], [base + sway * 1.3, ground - rise]],
          (t) => r * Math.pow(1 - t, 0.6) + 0.35,
          (nx, ny, t, x, y) => {
            if (t > 0.72 && (x + y) % 2) return -1;
            return ramp[nx * side > 0.45 ? RAMP.base : t < 0.3 ? RAMP.outline : RAMP.deep];
          }, 40);
      }
    for (let i = 0; i < 9; i++) {
      const [x, y] = ring(i, 9, 0.2);
      ellipse(grid, x, y, unit * (i % 3 ? 0.8 : 1.6), unit * (i % 3 ? 0.8 : 1.6), ramp[i % 3 ? RAMP.shadow : RAMP.deep]);
    }
  } else if (values.aura === "petals") {
    // Petals ride one loose spiral, so the eye follows the drift.
    const count = S < 50 ? 12 : 17;
    for (let i = 0; i < count; i++) {
      const t = (i + rng.float(0, 0.7)) / count;
      const angle = t * Math.PI * 4.4 + rng.float(-0.2, 0.2);
      const x = cx + Math.cos(angle) * lerp(outer, bodyHalf, t * 0.5) * rng.float(0.92, 1.05);
      const y = lerp(ground - 2, Math.max(3, headTop + layout.headH * 0.2), t) + Math.sin(angle) * S * 0.07;
      const size = Math.max(1.25, S * rng.float(0.018, 0.032));
      const turn = rng.float(0, Math.PI);
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      const place = (px0, py0) => [x + px0 * cos - py0 * sin, y + px0 * sin + py0 * cos];
      polygon(grid, [place(-size * 1.6, 0), place(-size * 0.3, -size), place(size * 1.4, -size * 0.7), place(size * 0.9, 0), place(size * 1.4, size * 0.7), place(-size * 0.3, size)],
        (nx, ny) => ramp[ny < 0 ? RAMP.light : RAMP.base]);
      grid.set(...place(-size * 0.6, 0), ramp[RAMP.shadow]);
    }
  } else if (values.aura === "electric") {
    const bolts = [];
    const thick = Math.max(1, Math.round(S * 0.012));
    for (const side of [-1, 1])
      for (let i = 0; i < 2; i++) {
        const y = lerp(chin + S * 0.04, ground - S * 0.4, i) + S * rng.float(-0.03, 0.05);
        const x = cx + side * lerp(bodyHalf * 1.02, outer * 0.9, rng.float(0.1, 0.6));
        bolts.push(bolt(grid, rng, [x, y], [x + side * S * rng.float(0.02, 0.1), y + S * rng.float(0.32, 0.4)], Math.max(2, S * 0.062), thick, ramp));
      }
    // Short arcs crawl along the ground on both sides of the feet.
    for (const side of [-1, 1])
      bolts.push(bolt(grid, rng, [cx + side * bodyHalf * 0.75, ground - S * 0.02], [cx + side * outer * 0.95, ground - S * 0.03], Math.max(1, S * 0.03), thick, ramp));
    for (const entry of bolts) entry.glow();
    for (const entry of bolts) entry.core();
    for (let i = 0; i < 7; i++) {
      const [x, y] = ring(i, 7, 0);
      spark(grid, x, y, 1, ramp);
    }
  }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) if (clearHead(x, y)) grid.set(x, y, -1);
  // Light has no ink line. Solid effects still get the usual outline.
  const solid = values.aura === "petals";
  if (solid) finishOutline(grid, palette, values, style);
  const pivotY = Math.min(height, Math.round(mid));
  const part = trimPart(grid, cx, pivotY, { x: originX + cx, y: originY + pivotY });
  return part.empty ? null : { grid: part.grid, pivotX: part.pivotX, pivotY: part.pivotY, world: part.world };
}

/* -------------------------------------------------------------------------- */
/* Worn accessories                                                           */
/* -------------------------------------------------------------------------- */

const worn = (values) => new Set([values.accessory, values.accessory2]);

function strapLine(grid, frame, from, to, thick, paint) {
  const steps = Math.ceil(Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])));
  for (let i = 0; i <= steps; i++) {
    const t = i / Math.max(1, steps);
    const x = Math.round(lerp(from[0], to[0], t));
    const y = Math.round(lerp(from[1], to[1], t));
    for (let k = 0; k < thick; k++) onto(grid, x + k, y, paint(k / Math.max(1, thick - 1), t));
  }
}

// Straps, chains and jewellery drawn on the finished top. Bags hang in front of
// skirts and coats, so their bodies come from drawBag as a separate part.
export function paintTorsoAccessories(grid, layout, frame, values, palette, rendering) {
  const items = worn(values);
  const ramp = palette.tones(values.accessoryColor);
  const leather = palette.fixedRamp("leather");
  const accent = palette.tones(values.accentColor);
  const back = values.view === "back";
  const face = values.view === "side" ? layout.facing : 0;
  const B = layout.bodyH;
  const { cx, top } = frame;
  const shoulderHalf = torsoHalf(layout, layout.slopeRows / layout.torsoH);
  const strap = px(B * 0.03);
  const strapPaint = (k) => leather[strap < 3 ? RAMP.base : k < 0.34 ? RAMP.light : k > 0.67 ? RAMP.deep : RAMP.base];
  const row = (t) => top + Math.round(layout.torsoH * t);
  if (items.has("satchel")) {
    const flip = back ? -1 : 1;
    strapLine(grid, frame, [cx - flip * shoulderHalf * 0.62, row(0.04)], [cx + flip * layout.hipW * 0.5, row(1.02)], strap, strapPaint);
    if (!back && B > 45) gem(grid, cx - Math.round(strap / 2), row(0.52), px(B * 0.03), ramp);
  }
  if (items.has("bag"))
    strapLine(grid, frame, [cx - shoulderHalf * 0.72, row(0.03)], [cx - layout.hipW * 0.42, row(1.02)], strap, strapPaint);
  if (items.has("belt")) {
    // A broad utility belt with a buckle and two pouches.
    const rows = px(B * 0.05, 2);
    const y0 = row(0.68);
    for (let y = y0; y < y0 + rows; y++)
      for (let x = 0; x < grid.width; x++)
        onto(grid, x, y, leather[y === y0 ? RAMP.light : y === y0 + rows - 1 ? RAMP.deep : RAMP.base]);
    const center = cx + Math.round(face * layout.waistW * 0.4);
    const pouch = px(B * 0.055, 2);
    for (const side of back ? [] : face ? [-face] : [-1, 1]) {
      const x = Math.round(cx + side * layout.waistW * 0.34 - pouch / 2);
      for (let y = y0 - 1; y < y0 + rows + pouch * 0.7; y++)
        for (let i = 0; i < pouch; i++) onto(grid, x + i, y, leather[y <= y0 + 1 ? RAMP.light : i === pouch - 1 ? RAMP.deep : RAMP.shadow]);
      onto(grid, x + Math.floor(pouch / 2), y0 + 2, ramp[RAMP.light]);
    }
    if (!back) {
      const half = px(B * 0.034);
      grid.rect(center - half, y0 - 1, half * 2, rows + 2, ramp[RAMP.base]);
      grid.rect(center - half, y0 - 1, half * 2, 1, ramp[RAMP.highlight]);
      if (half > 1) grid.rect(center - half + 1, y0 + 1, half * 2 - 2, Math.max(1, rows - 2), leather[RAMP.outline]);
    } else for (let x = 0; x < grid.width; x += px(B * 0.05, 3)) onto(grid, x, y0 + 1, ramp[RAMP.light]);
  }
  if (back) return;
  if (items.has("necklace")) {
    const reach = Math.max(2, layout.neckW * 0.72);
    const y0 = row(0.03);
    const drop = Math.max(2, layout.torsoH * 0.24);
    const middle = cx + face * layout.chestW * 0.34;
    for (let x = Math.round(middle - reach); x < Math.round(middle + reach); x++) {
      const u = (x + 0.5 - middle) / reach;
      const y = Math.round(y0 + (1 - Math.pow(Math.abs(u), 1.7)) * drop);
      for (let k = 0; k < rendering.unit; k++) onto(grid, x, y + k, ramp[(x + y) % 2 ? RAMP.highlight : RAMP.base]);
    }
    const size = Math.max(1.5, B * 0.038);
    const y = y0 + drop + size;
    polygon(grid, [[middle, y - size * 1.5], [middle + size * 1.2, y], [middle, y + size * 1.7], [middle - size * 1.2, y]], (nx, ny) => ramp[ny < -0.2 ? RAMP.highlight : nx < 0 ? RAMP.light : RAMP.shadow]);
    if (size > 1.6) onto(grid, Math.floor(middle) - 1, Math.round(y) - 1, ramp[RAMP.specular]);
  }
  if (items.has("brooch")) {
    // Worn on the left lapel, or at the collar when seen from the side.
    const x = Math.round(cx + (face ? face * layout.chestW * 0.28 : -layout.chestW * 0.24));
    const y = row(0.24);
    const size = Math.max(1.8, B * 0.036);
    for (const side of [-1, 1])
      polygon(grid, [[x, y], [x + side * size * 1.3, y + size * 2.8], [x + side * size * 0.2, y + size * 2.5]], accent[side < 0 ? RAMP.base : RAMP.shadow]);
    ellipse(grid, x, y, size, size, (nx, ny, x0, y0) => ramp[tone(rendering, nx, ny, x0, y0)]);
    grid.rect(x - Math.max(1, Math.round(size * 0.4)), y - Math.max(1, Math.round(size * 0.4)), Math.max(1, Math.round(size * 0.8)), Math.max(1, Math.round(size * 0.8)), ramp[RAMP.specular]);
  }
}

export function drawBag(layout, values, palette, style) {
  const items = worn(values);
  if (!items.has("bag") && !items.has("satchel")) return null;
  const B = layout.bodyH;
  const rendering = characterRendering(values, layout);
  const ramp = palette.tones(values.accessoryColor);
  const leather = palette.fixedRamp("leather");
  const metal = palette.fixedRamp("gold");
  const face = values.view === "side" ? layout.facing : 0;
  const back = values.view === "back";
  const cx = Math.ceil(layout.hipW * 0.6 + B * 0.24) + 6;
  const y0 = 8;
  const grid = new Grid(cx * 2, y0 + Math.ceil(B * 0.34) + 8, -1);
  const lineY = px(B * 0.02);
  if (items.has("bag")) {
    // A soft rounded shoulder bag in the accessory colour.
    const half = Math.max(2.5, B * 0.092);
    const rows = px(B * 0.185, 5);
    const x = cx + (face ? -face * layout.hipW * 0.16 : -(layout.hipW * 0.5 + half * 0.35));
    const flap = Math.round(rows * 0.5);
    sweep(grid, { cx: x, y: y0, rows, half: (row) => half * Math.min(1, 0.78 + (row / rows) * 0.5) * (row > rows * 0.8 ? 0.93 : 1) }, (nx, row, x0, y) => {
      if (row === flap) return ramp[RAMP.deep];
      const curve = row < flap ? 0.25 : 0;
      return ramp[clamp(tone(rendering, nx, (row / rows) * 1.2 - 0.6, x0, y, curve), RAMP.shadow, RAMP.light)];
    });
    if (!back) gem(grid, Math.round(x) - Math.round(px(B * 0.028) / 2), y0 + flap - lineY, px(B * 0.03), metal);
  }
  if (items.has("satchel")) {
    // A boxy leather case; the accessory colour covers its flap and buckles.
    const half = Math.max(3, B * 0.105);
    const rows = px(B * 0.15, 5);
    const x = Math.round(cx + (face ? face * layout.hipW * 0.1 : (back ? -1 : 1) * (layout.hipW * 0.5 + half * 0.2)));
    const flap = Math.round(rows * 0.62);
    sweep(grid, { cx: x, y: y0 + lineY, rows, half: () => half }, (nx, row, x0, y, i, width) => {
      if (row < flap) {
        if (row === flap - 1) return ramp[RAMP.deep];
        return ramp[row === 0 ? RAMP.light : i === 0 || i === width - 1 ? RAMP.shadow : RAMP.base];
      }
      return leather[tone(rendering, nx, 0.2, x0, y)];
    });
    for (const side of back ? [] : [-1, 1]) {
      const bx = Math.round(x + side * half * 0.5);
      grid.rect(bx - (side < 0 ? 0 : 1), y0 + lineY + flap - px(B * 0.03), px(B * 0.018), px(B * 0.05, 2), metal[RAMP.light]);
    }
  }
  return finish(grid, palette, values, style, cx, y0, { x: layout.centerX, y: Math.round(layout.hipY - B * 0.01) });
}

export function paintArmAccessories(grid, layout, frame, values, palette, rendering) {
  if (frame.segment !== "upper") return;
  const items = worn(values);
  // Asymmetry is the point: only the leading arm wears the piece.
  const chosen = values.view === "side" ? layout.arm[frame.side].near : frame.side === "left";
  if (!chosen) return;
  const ramp = palette.tones(values.accessoryColor);
  const accent = palette.tones(values.accentColor);
  const B = layout.bodyH;
  if (items.has("armband")) {
    const rows = px(B * 0.07, 3);
    const y0 = frame.top + Math.round(frame.length * 0.34);
    for (let y = y0; y < y0 + rows; y++) {
      let left = -1;
      let right = -1;
      for (let x = 0; x < grid.width; x++)
        if (grid.get(x, y) >= 0) {
          if (left < 0) left = x;
          right = x;
        }
      if (left < 0) continue;
      const edge = y === y0 || y === y0 + rows - 1;
      const width = right - left + 1;
      for (let x = left - 1; x <= right + 1; x++) {
        const nx = ((x - left + 0.5) / width) * 2 - 1;
        grid.set(x, y, edge && rows > 4 ? accent[RAMP.base] : ramp[tone(rendering, clamp(nx, -1, 1), 0, x, y)]);
      }
      if (!edge && Math.abs(y - y0 - rows / 2 + 0.5) < rows * 0.2) grid.rect(Math.round((left + right) / 2), y, px(B * 0.018), 1, accent[RAMP.specular]);
    }
  }
  if (items.has("shoulder-pad")) {
    const half = armHalf(layout, frame.side, 0.1);
    const rx = Math.max(3.4, half * 1.75 + B * 0.014);
    const ry = Math.max(3, half * 1.6);
    const x = frame.cx + frame.sign * half * 0.22;
    const y = frame.top + half * 0.1;
    // Two overlapping plates: a lower lame, then the dome with its trimmed rim.
    const plate = (cy, wide, high, cut) => ellipse(grid, x, cy, wide, high, (nx, ny, x0, y0) => {
      if (ny > cut) return -1;
      if (ny > cut - Math.max(0.2, 1.1 / high)) return accent[Math.max(RAMP.shadow, tone(rendering, nx, 0))];
      return ramp[Math.min(RAMP.highlight, tone(rendering, nx, ny, x0, y0) + (ny < -0.35 ? 1 : 0))];
    });
    if (ry > 4) plate(y + ry * 0.5, rx * 0.9, ry * 0.86, 0.6);
    plate(y, rx, ry, 0.36);
    if (rx > 4) gem(grid, Math.round(x) - 1, Math.round(y - ry * 0.55), 2 * rendering.unit, accent);
  }
}
