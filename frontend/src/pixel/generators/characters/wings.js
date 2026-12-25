// Wings and tails.
import { RAMP } from "../../character-engine/palette.js";
import { characterRendering, tone } from "../../character-engine/shading.js";
import { Grid } from "../core/pixels.js";
import { bend, cover, hang, lay, plainCloth, sheet, TRIM, valley } from "./capes.js";
import { bump, clamp, ellipse, lerp, polygon, smooth } from "./draw.js";
import {
  bezier,
  facing,
  finish,
  knobTone,
  LIMIT,
  litSide,
  planeSlot,
  seamOf,
  slotOf,
  stroke,
} from "./gear-tools.js";
import { gearScale } from "./weapons.js";

/* -------------------------------------------------------------------------- */
/* Wings and tails                                                            */
/* -------------------------------------------------------------------------- */

// One flight feather or covert: a rounded blade from its root to its tip.
// `point` sharpens the tip, which opens gaps between neighbouring feathers.
function feather(grid, root, tip, half, paint, point = 0.72) {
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
      const edge = along > point ? Math.sqrt(Math.max(0, 1 - ((along - point) / (1 - point)) ** 2)) : 0.8 + along * (0.2 / point);
      if (Math.abs(across) > edge) continue;
      grid.set(x, y, paint(across / Math.max(0.1, edge), along, x, y));
    }
}

// Colours of a wing: feathers or membrane, the trim, and horn for claws.
const HORN = 2;

// A bird's wing: three overlapping rows that hang from the leading edge. Each
// row covers the roots of the one below it and leaves its shadow there.
function featherWing(kit, sign, span) {
  const { cx, y0, tall, rendering } = kit;
  const wing = sheet(kit);
  const at = (u, v) => [cx + sign * u * span, y0 + v * tall];
  // The leading edge climbs to the wrist and then falls away to the tip.
  const edge = (t) => {
    const [u, v] = bezier([[0.04, 0.02], [0.24, -0.86], [0.66, -1.02], [1, -0.62]], t);
    return at(u, v);
  };
  const shaft = rendering.level("gearRelief") > 0;
  const tips = rendering.level("contourLayers") ? 0.5 : rendering.level("contourBreaks") ? 0.62 : 0.74;
  const contact = Math.max(1, tall * 0.03);
  const row = (count, from, to, length, half, lean, lift) => {
    const piece = sheet(kit);
    for (let i = 0; i < count; i++) {
      const t = lerp(from, to, count === 1 ? 0 : i / (count - 1));
      const root = edge(t);
      const reach = length(t) * tall;
      const angle = lerp(lean[0], lean[1], t);
      const tip = [root[0] + sign * Math.sin(angle) * reach, root[1] + Math.cos(angle) * reach];
      // Each vane is a shallow arch, so its two halves face the light in turn.
      const normal = [(tip[1] - root[1]) / reach, -(tip[0] - root[0]) / reach];
      feather({ set: (x, y, slot) => lay(piece, x, y, slot) }, root, tip, half, (across, along) => {
        // The inner rim lies on the feather before it; a thin line parts them.
        if (across * sign > 1 - 1.15 / half) return !i ? slotOf(rendering, RAMP.shadow) : lift ? RAMP.shadow : seamOf(rendering);
        const amount = facing(rendering, sign * 0.34 - normal[0] * across * 0.5, -0.3 - normal[1] * across * 0.5) + (lift - 1) * 0.2;
        if (shaft && half > 2.4 && along > 0.2 && along < 0.86 && Math.abs(across * half) < 0.6) return slotOf(rendering, amount > 0 ? RAMP.highlight : RAMP.light);
        return slotOf(rendering, amount > 0.42 ? RAMP.light : amount < -0.4 ? RAMP.shadow : RAMP.base);
      }, lift ? Math.max(tips, 0.6) : tips);
    }
    cover(wing, piece, kit, contact);
  };
  const base = Math.max(1.05, tall * 0.062);
  const many = tall > 44 ? 10 : tall > 26 ? 8 : tall > 14 ? 6 : 4;
  const wide = (count) => Math.max(1.05, Math.min(base * 1.9, (span * 1.35) / count / 2 + 0.8));
  row(many, 0.12, 1, (t) => 0.62 + Math.sin(t * Math.PI * 0.62) * 0.62, wide(many), [0.05, 0.62], 0);
  row(many - 1, 0.06, 0.94, (t) => 0.42 + Math.sin(t * Math.PI * 0.8) * 0.26, wide(many) * 0.95, [0.02, 0.56], 1);
  if (tall > 11) row(many - 1, 0.04, 0.9, () => 0.25, wide(many) * 0.95, [0, 0.5], 2);
  const arm = sheet(kit);
  stroke({ set: (x, y, slot) => lay(arm, x, y, slot) }, [edge(0), at(0.24, -0.86), at(0.66, -1.02), edge(1)], (t) => Math.max(0.8, tall * 0.045 * (1.15 - t * 0.6)),
    (nx, ny, t, x, y) => tone(rendering, nx * 0.8 + sign * 0.15, ny, x, y, 0.22), clamp(Math.ceil(span * 2), 24, 200));
  cover(wing, arm, kit, contact);
  if (rendering.level("trim")) {
    // A small gold cuff at the wrist ties the wings to the outfit's trim.
    const cuff = edge(0.52);
    const r = Math.max(1, tall * 0.04);
    ellipse({ set: (x, y, slot) => lay(wing, x, y, slot, TRIM) }, cuff[0], cuff[1], r, r, (nx, ny) => knobTone(rendering, nx, ny));
  }
  return wing;
}

// A dragon's wing: skin stretched between long fingers. Each panel sags, so the
// half behind the finger on the light side lies in shadow.
function dragonWing(kit, sign, span) {
  const { cx, y0, tall, rendering } = kit;
  const wing = sheet(kit);
  const at = (u, v) => [cx + sign * u * span, y0 + v * tall];
  const root = at(0.03, 0);
  const wrist = at(0.52, -0.66);
  const tips = [at(1, -0.36), at(0.95, 0.26), at(0.67, 0.62), at(0.34, 0.6)];
  const body = at(0.05, 0.34);
  const skin = { set: (x, y, slot) => lay(wing, x, y, slot) };
  const angle = (point) => Math.atan2(point[1] - wrist[1], point[0] - wrist[0]);
  const torn = rendering.level("contourLayers");
  const sag = rendering.level("contourBreaks") ? 0.34 : 0.22;
  const veins = rendering.level("gearRelief");
  // Membrane panels sag between the fingers, so the trailing edge is scalloped.
  const panel = (from, to, index) => {
    const points = [wrist, from];
    const mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    const pull = [lerp(mid[0], wrist[0], sag), lerp(mid[1], wrist[1], sag)];
    for (let i = 1; i < 12; i++) points.push(bezier([from, pull, to], i / 12));
    points.push(to);
    // Old wings are torn: one narrow notch per panel, off its middle.
    if (torn && index % 2 === 0 && tall > 24) {
      const nick = bezier([from, pull, to], 0.62);
      points.splice(9, 0, [nick[0] - (nick[0] - wrist[0]) * 0.17, nick[1] - (nick[1] - wrist[1]) * 0.17]);
    }
    const start = angle(from);
    let turn = angle(to) - start;
    if (turn > Math.PI) turn -= Math.PI * 2;
    if (turn < -Math.PI) turn += Math.PI * 2;
    const across = [-Math.sin(start + turn / 2) * Math.sign(turn), Math.cos(start + turn / 2) * Math.sign(turn)];
    polygon(skin, points, (nx, ny, x, y) => {
      let place = Math.atan2(y + 0.5 - wrist[1], x + 0.5 - wrist[0]) - start;
      if (place > Math.PI) place -= Math.PI * 2;
      if (place < -Math.PI) place += Math.PI * 2;
      const bow = clamp((place / turn) * 2 - 1, -1, 1);
      const amount = facing(rendering, sign * 0.2 - across[0] * bow * 0.75, -0.1 - across[1] * bow * 0.75);
      return slotOf(rendering, amount > 0.42 ? RAMP.base : amount < -0.3 ? RAMP.deep : RAMP.shadow);
    });
    if (!veins || tall < 28) return;
    // Veins branch off the wrist and fade before they reach the edge.
    for (const [share, reach] of veins > 1 ? [[0.34, 0.8], [0.68, 0.66]] : [[0.5, 0.72]]) {
      const end = bezier([from, pull, to], share);
      const goal = [lerp(wrist[0], end[0], reach), lerp(wrist[1], end[1], reach)];
      const bow = [lerp(wrist[0], end[0], reach * 0.55) + across[0] * tall * 0.03, lerp(wrist[1], end[1], reach * 0.55) + across[1] * tall * 0.03];
      const vein = [[lerp(wrist[0], end[0], 0.22), lerp(wrist[1], end[1], 0.22)], bow, goal];
      stroke({ set: (x, y) => bend(wing, rendering, x, y, -1) }, vein, () => 0.62, () => 0, clamp(Math.ceil(tall), 20, 120));
    }
  };
  const near = facing(rendering, sign) > -0.2;
  polygon(skin, [root, wrist, tips[3], body], () => slotOf(rendering, near ? RAMP.shadow : RAMP.deep));
  panel(tips[3], body, 3);
  panel(tips[2], tips[3], 2);
  panel(tips[1], tips[2], 1);
  panel(tips[0], tips[1], 0);
  const bone = Math.max(0.75, tall * 0.028);
  const bones = sheet(kit);
  const limb = { set: (x, y, slot) => lay(bones, x, y, slot) };
  // A thin bone has no room for a lit and a shaded side and stays in one shade.
  const paint = (nx, ny, t, x, y) => {
    if (bone < 1.5 && !rendering.dither) return slotOf(rendering, near ? RAMP.light : RAMP.base);
    return slotOf(rendering, Math.min(RAMP.light, tone(rendering, nx * 0.85 + sign * 0.12, ny, x, y, 0.3)));
  };
  for (const tip of tips) {
    const elbow = [lerp(wrist[0], tip[0], 0.5), lerp(wrist[1], tip[1], 0.5) - tall * 0.05];
    stroke(limb, [wrist, elbow, tip], (t) => bone * (1.1 - t * 0.6) * (tall > 40 ? 1 + 0.4 * bump(t, 0.46, 0.05) : 1), paint, clamp(Math.ceil(tall * 1.4), 20, 180));
  }
  stroke(limb, [root, at(0.2, -0.3), wrist], (t) => bone * lerp(2, 1.5, t), paint, clamp(Math.ceil(tall * 1.4), 20, 180));
  cover(wing, bones, kit, Math.max(1, tall * 0.022), rendering.lightNone || rendering.flat);
  const horn = { set: (x, y, slot) => lay(wing, x, y, slot, HORN) };
  const hook = Math.max(1.6, tall * 0.085);
  const claw = (nx, ny) => slotOf(rendering, facing(rendering, nx, ny * 0.4) > 0.1 ? RAMP.light : RAMP.shadow);
  const thumb = [[-0.4, 1], [0.55, -hook * 1.7], [0.6, 1]].map(([u, v]) => [wrist[0] + sign * hook * u, wrist[1] + v]);
  polygon(horn, thumb, claw);
  if (rendering.level("contourLayers") && tall > 24)
    for (const tip of tips) {
      const way = angle(tip);
      const long = tall * 0.075;
      const thick = Math.max(0.9, bone * 0.9);
      const [c, s] = [Math.cos(way), Math.sin(way)];
      polygon(horn, [[-s * thick, c * thick], [c * long, s * long], [s * thick, -c * thick]].map(([u, v]) => [tip[0] + u, tip[1] + v]), claw);
    }
  return wing;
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
  const rendering = characterRendering(values, layout);
  const kit = { grid, cx, y0, tall, B, rendering, plain: plainCloth(palette.tones(values.wingColor)) };
  const draw = scaly ? dragonWing : featherWing;
  const cloth = sheet(kit);
  if (values.view === "side") {
    // Both wings sweep back; the far one shows as a narrower, higher echo.
    const far = draw({ ...kit, y0: y0 - tall * 0.08 }, -layout.facing, span * 0.62);
    if (!rendering.lightNone && !rendering.flat) for (let cell = 0; cell < far.shade.length; cell++) if (far.shade[cell] > RAMP.deep) far.shade[cell]--;
    cover(cloth, far, kit, 0);
    cover(cloth, draw(kit, -layout.facing, span * 0.95), kit, tall * 0.04, true);
  } else {
    cover(cloth, draw(kit, -1, span), kit, 0);
    cover(cloth, draw(kit, 1, span), kit, 0);
  }
  hang(grid, cloth, [palette.tones(values.wingColor), palette.tones(values.accentColor), palette.fixedRamp("horn")], rendering);
  return finish(grid, palette, values, style, cx, y0, { x: layout.centerX, y: Math.round(layout.shoulderY + B * 0.05) }, { rendering });
}

export function drawTail(layout, values, palette, style) {
  const kind = values.tail;
  if (!["cat", "fox", "dragon"].includes(kind)) return null;
  const S = Math.min(LIMIT, gearScale(layout));
  const rendering = characterRendering(values, layout);
  // Weapons sit on the right, so tails sweep to the open side.
  const dir = values.view === "side" ? -layout.facing : -1;
  const cx = Math.ceil(S * 0.8) + 8;
  const y0 = Math.ceil(S * 0.46) + 8;
  const grid = new Grid(cx * 2, y0 + Math.ceil(S * 0.62) + 8, -1);
  const kit = { grid, cx, B: S, rendering, plain: plainCloth(palette.tones(values.tailColor)) };
  const cloth = sheet(kit);
  const hip = layout.hipW / 2 / S;
  // The curve past the hip gives way on narrow canvases, so the tip, which
  // tells the tails apart, stays in the picture. On the smallest sprites it
  // swings wider instead, or the hair would cover it.
  const small = rendering.figure < 16;
  const room = (dir < 0 ? layout.centerX : layout.canvasW - layout.centerX) - (small ? 1 : 2);
  const free = room - layout.hipW / 2;
  const squeeze = clamp(free / (S * { cat: 0.36, fox: 0.52, dragon: 0.58 }[kind]), kind === "dragon" ? 0.32 : 0.5, small ? 1.6 : 1);
  const at = (u, v) => [cx + dir * S * (u > hip ? hip + (u - hip) * squeeze : u), y0 + v * S];
  const length = S * (hip + 0.9);
  const fine = clamp(Math.ceil(length * 1.5), 40, 220);
  // Short or bent legs leave less height than the curve needs. It sags less then
  // and stays above the ground. Where the hips nearly fill the canvas, it is also
  // drawn in further than the squeeze above allows. Seen from the front that would
  // hide it behind the arm, and a tail cut by the edge is easier to recognize.
  const origin = Math.round(layout.hipY - layout.torsoH * 0.06);
  const fitted = (path, radius) => {
    const run = Array.from({ length: 25 }, (_, index) => {
      const [x, y] = bezier(path, index / 24);
      return { out: Math.abs(x - cx), down: y - y0, r: radius(index / 24) };
    });
    // The share of one direction that keeps the thickest place inside as well.
    const share = (key, limit) => {
      const far = run.reduce((best, point) => (point[key] + point.r > best[key] + best.r ? point : best));
      return far[key] > 0 && far[key] + far.r > limit ? Math.max(0, limit - far.r) / far[key] : 1;
    };
    const across = values.view === "front" ? 1 : share("out", room);
    const sag = share("down", layout.floorY - origin);
    return path.map(([x, y]) => [cx + (x - cx) * across, y > y0 ? y0 + (y - y0) * sag : y]);
  };
  const patterned = rendering.level("gearHighlights") > 0;
  const paint = (dye = 0) => ({ set: (x, y, slot) => lay(cloth, x, y, slot, dye) });
  // Slots from 8 up belong to the second colour: a pale tip or a belly.
  const twoTone = { set: (x, y, code) => lay(cloth, x, y, code % 8, code > 7 ? TRIM : 0) };
  if (kind === "cat") {
    const r = Math.max(1, S * 0.024);
    // Tabby rings, each as long as the tail is thick, and a pale tip.
    const ring = Math.max(2, r * 1.7) / length;
    // The smallest sprites have room for a hook, but not for a double curve.
    const radius = (t) => r * (t > 0.9 ? 1.2 : 1.05);
    const path = fitted(small
      ? [at(0, 0.04), at(hip + 0.32, 0.3), at(hip + 0.32, 0), at(hip + 0.24, -0.3)]
      : [at(0, 0), at(hip + 0.22, 0.2), at(hip + 0.36, -0.06), at(hip + 0.02, -0.22), at(hip + (rendering.figure < 44 ? 0.3 : 0.2), -0.4)], radius);
    stroke(twoTone, path, radius,
      (nx, ny, t, x, y) => {
        const slot = tone(rendering, nx, ny, x, y);
        if (t > 0.84) return slot + 8;
        const place = (0.8 - t) / (ring * 2.6);
        const dark = patterned && place > 0 && place < 3 && place % 1 < 1 / 2.6 * 1.05;
        return dark ? Math.max(slotOf(rendering, RAMP.deep), slot - 1) : slot;
      }, fine);
  } else if (kind === "fox") {
    const r = S * 0.125 * lerp(0.7, 1, squeeze);
    const radius = (t) => Math.max(1, r * (t < 0.62 ? lerp(0.24, 1, smooth(t / 0.62)) : Math.sqrt(Math.max(0.01, 1 - ((t - 0.62) / 0.4) ** 2))));
    const path = fitted([at(0, 0), at(hip + 0.24, 0.32), at(hip + 0.44, 0.02), at(hip + 0.26, -0.34)], radius);
    const tufts = rendering.level("contourTips");
    if (tufts && r > 3)
      // Tufts of fur break the outline where the brush is fullest.
      for (const t of (tufts > 1 ? [0.34, 0.52, 0.7, 0.86] : [0.5, 0.74])) {
        const [x, y] = bezier(path, t);
        const [x2, y2] = bezier(path, t + 0.02);
        const run = Math.hypot(x2 - x, y2 - y) || 1;
        const d = [(x2 - x) / run, (y2 - y) / run];
        const n = [-d[1] * dir, d[0] * dir];
        const h = radius(t);
        // Corners as steps outward and along the tail.
        const tuft = [[0.7, -0.9], [1.26, 0.5], [0.5, 0.6]].map(([u, v]) => [x + (n[0] * u + d[0] * v) * h, y + (n[1] * u + d[1] * v) * h]);
        polygon(paint(t > 0.7 ? TRIM : 0), tuft, planeSlot(rendering, facing(rendering, n[0], n[1]), 0.3));
      }
    stroke(twoTone, path, radius,
      (nx, ny, t, x, y, side) => {
        // The pale tip meets the coat in points of fur.
        const tooth = Math.abs(((side * 1.5 + 4) % 1) - 0.5) * 2;
        return tone(rendering, nx, ny, x, y) + (t > 0.68 + tooth * 0.09 ? 8 : 0);
      }, fine);
    // Long strands follow the sweep of the brush.
    const strandsOf = [[0.3, 0.7, -0.3, 1], [0.42, 0.72, 0.38, 0.9], [0.76, 0.97, 0.1, 0.8], [0.24, 0.5, 0.28, 0.6]];
    if (r > 2.4)
      for (const [from, to, side, wide] of strandsOf.slice(0, !patterned ? 1 : r < 6 ? 2 : r < 12 ? 3 : 4)) {
        const points = [0, 0.5, 1].map((k) => {
          const t = lerp(from, to, k);
          const [x, y] = bezier(path, t);
          const [x2, y2] = bezier(path, t + 0.02);
          const run = Math.hypot(x2 - x, y2 - y) || 1;
          const off = side * radius(t) * (1 - k * 0.3);
          return [x - ((y2 - y) / run) * off, y + ((x2 - x) / run) * off];
        });
        const middle = [points[1][0] * 2 - (points[0][0] + points[2][0]) / 2, points[1][1] * 2 - (points[0][1] + points[2][1]) / 2];
        valley(cloth, rendering, [points[0], middle, points[2]], (t) => wide * r * 0.2 * Math.sin(Math.PI * clamp(t, 0.08, 0.95)));
      }
  } else {
    // Without room at the side the tail hangs behind the leg and hooks upward.
    const tight = squeeze < 0.5;
    const r = S * 0.072;
    const radius = (t) => Math.max(0.8, r * (1 - t * 0.78));
    const path = fitted(tight
      ? [at(0, 0), at(hip * 0.8, 0.52), at(hip + 0.62, 0.56), at(hip + 0.46, 0.08)]
      : [at(0, -0.02), at(hip + 0.1, 0.42), at(hip + 0.34, 0.5), at(hip + 0.52, 0.16)], radius);
    // Back plates, body with a pale belly, then a barbed tip.
    const plates = tight ? 0 : S > 100 ? 7 : S > 48 ? 5 : 4;
    for (let i = 1; i <= plates; i++) {
      const t = i / (plates + 1);
      const [x, y] = bezier(path, t);
      const [x2, y2] = bezier(path, t + 0.02);
      const run = Math.hypot(x2 - x, y2 - y) || 1;
      const n = [((y2 - y) / run) * dir, (-(x2 - x) / run) * dir];
      const out = n[1] > 0.2 ? -1 : 1;
      const h = radius(t) + Math.max(1.6, S * 0.046 * (1.2 - t * 0.5));
      const w = Math.max(1.3, S * 0.036 * (1.1 - t * 0.4));
      const d = [(x2 - x) / run, (y2 - y) / run];
      // Each plate is a wedge with one face toward the light.
      polygon(paint(TRIM), [[x - d[0] * w, y - d[1] * w], [x + n[0] * h * out + d[0] * w * 0.6, y + n[1] * h * out + d[1] * w * 0.6], [x + d[0] * w, y + d[1] * w]],
        (nx, ny, px0, py0) => {
          const half = (px0 + 0.5 - x) * d[0] + (py0 + 0.5 - y) * d[1] > w * 0.2 ? 1 : -1;
          return slotOf(rendering, w > 1.6 && facing(rendering, d[0] * half, d[1] * half) < -0.1 ? RAMP.shadow : RAMP.base);
        });
    }
    const scales = r > 3.4 && patterned;
    const p = Math.max(4, r * 0.72);
    stroke(twoTone, path, radius, (nx, ny, t, x, y, side) => {
      const slot = tone(rendering, nx, ny, x, y);
      if (!scales) return slot;
      const across = side * dir;
      const s = t * length;
      const here = radius(t);
      if (across > 0.42 && here > 2.6) {
        // Broad belly plates, one seam between two of them.
        return (s % (p * 1.15)) < 1 ? seamOf(rendering) + 8 : Math.min(slot, RAMP.light) + 8;
      }
      if (here < 2.6) return slot;
      const line = Math.max(RAMP.deep, slot - 1);
      // Thin tails carry rings of plates, thick ones overlapping scales: rows
      // of arcs, each row shifted by half a scale.
      if (r < 8) return (s + (1 - across * across) * 2.4) % (p * 1.7) < 1 ? line : slot;
      const high = p * 0.8;
      const down = (across + 1) * here;
      const first = Math.floor(down / high);
      for (const row of [first - 1, first, first + 1]) {
        const cell = ((((s / p + (row & 1) * 0.5) % 1) + 1) % 1) * 2 - 1;
        const rim = down - (row + 1 - cell * cell * 0.7) * high;
        if (Math.abs(rim) < 0.5 * Math.hypot(1, (2.8 * cell * high) / p)) return line;
      }
      return slot;
    }, fine);
    const tip = bezier(path, 1);
    const b = Math.max(2, S * 0.05);
    const barb = [[0, -1.9], [1, 0.4], [0, 0], [-1, 0.4]].map(([u, v]) => [tip[0] + u * b, tip[1] + v * b]);
    polygon(paint(TRIM), barb, (nx) => slotOf(rendering, nx * litSide(rendering) > 0 ? RAMP.light : RAMP.shadow));
  }
  hang(grid, cloth, [palette.tones(values.tailColor), kind === "dragon" ? palette.tones(values.accentColor) : palette.fixedRamp("shirt")], rendering);
  return finish(grid, palette, values, style, cx, y0, { x: layout.centerX, y: origin }, { rendering });
}
