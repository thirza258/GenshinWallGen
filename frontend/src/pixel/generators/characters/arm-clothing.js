// Sleeves, cuffs, shoulder armor and gloves. A sleeve is one shape across the
// upper arm and the forearm, so folds and prints continue over the elbow.
import { materialColor, RAMP } from "../../character-engine/palette.js";
import { materialTone, shift, tone } from "../../character-engine/shading.js";
import { armRoom, limbSweep } from "./body.js";
import {
  border,
  cable,
  chase,
  clothLayer,
  columnAt,
  crease,
  fold,
  mailSlot,
  ORIGIN,
  patternMod,
  ribs,
  scallop,
  seam,
  stitch,
  threadOn,
  trace,
} from "./cloth.js";
import { bump, clamp, lerp, onto, polygon, smooth, sweep } from "./draw.js";
import { easeOf, OUTER_COATS, SLEEVE_ALIASES, topMaterial, topRecipe } from "./garment-recipes.js";
import {
  along,
  engrave,
  girth,
  hug,
  limbFold,
  limbLayer,
  limbRow,
  limbX,
  lozenge,
  onSegment,
  ring,
} from "./limb-cloth.js";

// Columns counted towards the outer side, the same on the left and the right limb.
const limbU = (frame, x) => ORIGIN + (frame.sign > 0 ? x - frame.cx : frame.cx - 1 - x);

// ---------------------------------------------------------------------------
// Sleeves, shoulders and hands
// ---------------------------------------------------------------------------

function sleeveCut(values) {
  const recipe = topRecipe(values);
  const chosen = values.sleeveStyle || "auto";
  const kind = values.topStyle === "none" ? "none" : chosen === "auto" ? recipe.sleeve : SLEEVE_ALIASES[chosen] || chosen;
  return kind;
}

// Every cut covers one continuous range of the whole arm, so a short sleeve is
// short once instead of repeating on the upper arm and the forearm.
function sleeveShape(kind, base, thickness, ease, layout) {
  const body = (s) => base(s) * (1.08 + ease * 0.62) + 0.25;
  const T = thickness;
  // On an arm of one or two columns a full sleeve would hide the figure.
  const full = T * Math.min(1, T / 2.2);
  switch (kind) {
    case "none":
      return null;
    case "short":
      return { to: 0.4 + ease * 0.1, half: (s) => body(s) + T * 0.07 + s * T * 0.16 };
    case "elbow":
      return { to: 0.56, half: (s) => body(s) + s * T * 0.18 };
    case "drop":
      return { to: 0.58, half: (s) => body(s) + T * 0.16 + s * T * 0.26 };
    case "rolled":
      return { to: 0.56, half: (s) => body(s) + (s > 0.46 ? T * 0.14 : 0), roll: true };
    case "puff":
      return { to: 0.38, half: (s) => body(s) + T * 0.62 * Math.sin(clamp(s / 0.36, 0, 1) * Math.PI) ** 0.7, gather: true };
    case "puff-long":
      return { to: 0.97, half: (s) => body(s) + (s < 0.36 ? T * 0.5 * Math.sin((s / 0.36) * Math.PI) : 0) + T * 0.34 * bump(s, 0.82, 0.1), gather: true };
    case "bell":
      return { to: 0.95, half: (s) => body(s) + full * 1.05 * smooth((s - 0.42) / 0.55), wide: true };
    case "wide":
      return { to: 0.95, half: (s) => body(s) + full * (0.1 + 0.95 * smooth((s - 0.2) / 0.75)), wide: true };
    case "kimono":
      return { to: 0.84, half: (s) => body(s) + full * (0.14 + 1.15 * smooth((s - 0.08) / 0.5)), square: true, wide: true };
    case "off-shoulder":
      return { from: 0.16, to: 0.62, half: (s) => body(s) + T * 0.5 * Math.sin(clamp((s - 0.14) / 0.48, 0, 1) * Math.PI) ** 0.8, gather: true };
    case "mail":
      return { to: 0.72, half: (s) => body(s) + T * 0.04, mail: true };
    case "plate":
      return { to: 0.98, half: (s) => body(s) + T * (0.08 + 0.16 * bump(s, 0.5, 0.06) + 0.14 * bump(s, 0.08, 0.1)), plate: true };
    default:
      return { to: 0.965, half: (s) => body(s) + (layout.arm.thickness < 3 ? 0 : 0.1) };
  }
}

// Sleeves give way at the edge of a narrow canvas. What they add to the arm
// shrinks evenly, so a puff stays a puff, and only the rest is cut straight.
function withinCanvas(shape, layout, frame) {
  if (!shape) return shape;
  const room = (s) => armRoom(layout, frame.side, s * frame.total);
  // When the arm is lifted sideways the forearm stands upright at its end. The
  // mouth of a wide sleeve then has the rest of the canvas for half its width.
  const lifted = shape.wide && layout.view !== "side" ? Math.max(armRoom(layout, frame.side) + 1 - layout.arm[frame.side].upperLen, layout.arm[frame.side].thickness * 1.1) : Infinity;
  let share = 1;
  for (let s = shape.from || 0; s <= shape.to; s += 0.05) {
    const extra = shape.half(s) - frame.half(s);
    if (extra > 0.4) share = Math.min(share, (Math.min(room(s), lifted) - frame.half(s)) / extra);
  }
  if (share >= 1) return shape;
  const kept = Math.max(0.45, share);
  return { ...shape, half: (s) => lerp(frame.half(s), shape.half(s), kept), limit: room };
}

// share   length of the cuff in arm lengths
// flare   how far it stands out from the sleeve, in arm widths
// fabric  what it is made of: the sleeve itself, the shirt, or the accent colour
const CUFFS = {
  band: { share: 0.085, flare: 0.05, fabric: "own" },
  rib: { share: 0.1, flare: 0.01, fabric: "own" },
  white: { share: 0.05, flare: -0.06, fabric: "shirt" },
  frill: { share: 0.11, flare: 0.3, fabric: "shirt" },
  turned: { share: 0.12, flare: 0.2, fabric: "shirt" },
  stripe: { share: 0.1, flare: 0.04, fabric: "accent" },
  trim: { share: 0.075, flare: 0.04, fabric: "accent" },
  wide: { share: 0.15, flare: 0.12, fabric: "accent" },
  glow: { share: 0.05, flare: 0, fabric: "accent" },
};

function paintCuff(grid, layout, frame, rendering, body, { shape, ramp, kind, accent, shirt, thread, cuff, edge }) {
  const spec = CUFFS[cuff];
  const level = rendering.level("cuffs");
  if (!spec || !level) return;
  const T = layout.arm[frame.side].thickness;
  const rows = Math.round(spec.share * frame.total) || (frame.total >= 9 ? 1 : 0);
  if (!rows) return;
  const end = Math.round(shape.to * frame.total);
  const first = end - rows;
  const breaks = rendering.level("contourBreaks");
  const flare = spec.flare * T * (breaks ? 1 : 0.4);
  const half = (s) => {
    const local = clamp((s * frame.total - first) / rows, 0, 1);
    return shape.half(Math.min(s, shape.to)) + flare * (cuff === "frill" ? 0.3 + local * 0.7 : cuff === "turned" ? 1 - local * 0.6 : 1);
  };
  const own = spec.fabric === "own";
  const tint = own ? ramp : spec.fabric === "shirt" ? shirt : accent;
  const layer = limbLayer(grid, frame, rendering, { ramp: tint, kind: own ? kind : "fabric" });
  const lobe = Math.max(3, Math.round(T * 0.42));
  const top = frame.top - frame.start;
  limbSweep(grid, frame, { from: first / frame.total, to: end / frame.total, half }, (nx, s, x, y, i, width) => {
    if (shape.limit && frame.sign * (x + 0.5 - frame.pivotX) > shape.limit(s)) return;
    const row = y - top - first;
    // Scalloped hems end in small lobes. The gap between two of them is open,
    // so the sleeve below the cuff goes as well.
    if (breaks && row === rows - 1 && rows > 2 && cuff === "frill" && !scallop(x - frame.cx, lobe)) {
      grid.set(x, y, -1);
      return;
    }
    layer.paint(x, y, nx, 0.05, cuff === "glow" ? 0.7 : 0.04, width / 2);
    if (cuff === "frill" && rows > 2 && row > 0 && !scallop(x - frame.cx, lobe)) layer.step(x, y, -1);
    else if (cuff === "band" && T < 4.5) layer.step(x, y, -1);
  });
  const reach = Math.ceil(half(end / frame.total)) + 1;
  if (cuff === "rib") ribs(layer, rendering, frame.cx - reach, frame.cx + reach, top + first, rows, frame.cx);
  if (T < 4.5 || level < 2) return;
  const line = (row, steps, on = layer) => ring(on, frame, top + row, half((row + 0.5) / frame.total), steps, 0);
  // The sleeve is gathered into the cuff, or the cuff lies on top of it.
  line(first - 1, cuff === "wide" ? 2 : 1, body);
  if (own && cuff === "band" && rendering.level("stitching")) {
    // Thread along the cuff, and the slit above it that lets the hand through.
    const row = (y) => trace([[frame.cx - reach, y], [frame.cx + reach - 1, y]]);
    stitch(layer, rendering, row(top + first), 0, rows > 3 ? 1 : 0, true);
    if (rows > 5) stitch(layer, rendering, row(top + end - 1), 0, -1, true);
    const slit = along(frame, half, [[0.3, first / frame.total - 0.09], [0.3, (first - 1) / frame.total]]);
    if (T >= 9 && kind === "fabric") {
      seam(body, slit, 2);
      stitch(body, rendering, slit, frame.sign, 0, true);
    }
  }
  if (cuff === "white") line(first, 1);
  if (cuff === "turned" && rows > 3) {
    // The lining is folded back over the sleeve twice. The upper turn catches
    // the light along its edge and lies on the lower one.
    if (!rendering.flat && !rendering.lightNone) line(first, -1);
    ring(layer, frame, top + first + Math.round(rows * 0.56), half((first + rows * 0.56) / frame.total), 1, 0.12);
    if (rows > 6) line(end - 1, 1);
  }
  if (cuff === "wide" && rows > 4) line(first, -1);
  // A cord runs along the band.
  if (cuff === "wide" && rendering.unit > 1 && rendering.level("motifs")) for (const [x, y] of line(first - 3, 0, body)) body.paintOver(x, y, accent);
  if (["trim", "wide", "stripe"].includes(cuff) && rows > 2) line(end - 1, 1);
  if (cuff === "stripe" && rendering.level("trim"))
    for (const row of rows > 5 ? [1, 3] : [1]) for (let x = frame.cx - reach; x < frame.cx + reach; x++) if (layer.has(x, top + first + row)) grid.set(x, top + first + row, shirt[Math.min(RAMP.base, layer.slot(x, top + first + row))]);
  if (cuff === "band" && kind !== "knit" && T >= 6 && rendering.level("fasteners") > 1) {
    const x = limbX(frame, 1, half(shape.to) * 0.45);
    for (let k = 0; k < 2; k++) onto(grid, x - frame.sign * k, top + first + Math.floor(rows / 2), accent[RAMP.light]);
  }
  if (["wide", "trim"].includes(cuff) && rows > 5)
    border(layer, rendering, grid, edge, { from: frame.cx - reach, to: frame.cx + reach, edge: () => top + end - 2, ramp: cuff === "wide" ? thread : ramp, shirt, center: frame.cx, rise: 0 });
}

function paintSleeve(grid, layout, frame, rendering, spec) {
  const { shape, ramp, accent, pattern, cuff, stripe } = spec;
  const T = layout.arm[frame.side].thickness;
  const kind = shape.plate ? "metal" : shape.mail ? "fabric" : spec.kind;
  const layer = limbLayer(grid, frame, rendering, { ramp, kind, accent, pattern });
  const elbow = frame.segment === "upper" ? frame.length / frame.total : frame.start / frame.total;
  const formed = T >= 5 && !rendering.lightNone && !layer.rigid;
  limbSweep(grid, frame, { from: shape.from || 0, to: shape.to, half: shape.half }, (nx, s, x, y, i, width) => {
    if (shape.limit && frame.sign * (x + 0.5 - frame.pivotX) > shape.limit(s)) return;
    // The cap of the shoulder looks up; the inside of the elbow turns away.
    const form = formed ? 0.14 * bump(s, 0.1, 0.09) - 0.3 * bump(s, elbow, 0.05) * Math.max(0, -nx * frame.sign) : 0;
    layer.paint(x, y, nx, lerp(-0.5, 0.08, smooth(s / 0.12)), form, width / 2);
    if (!shape.mail) return;
    const slot = layer.slot(x, y);
    layer.step(x, y, mailSlot(rendering, slot, limbU(frame, x), y - frame.top + frame.start) - slot);
  });
  hug(grid, layer);
  if (shape.plate) paintArmPlates(layer, frame, rendering, shape, accent, elbow, T);
  else if (!shape.mail) paintSleeveFolds(layer, frame, rendering, shape, elbow, T, CUFFS[cuff]?.share || 0, spec.sewn || kind === "leather");
  if (kind === "knit" && T >= 5 && shape.to > 0.8 && rendering.level("motifs")) {
    const origin = frame.top - frame.start;
    cable(layer, frame.cx, Math.max(frame.top - Math.round(T * 0.3), 0), limbRow(frame, shape.to - (CUFFS[cuff]?.share || 0)), origin, T >= 9);
  }
  if (spec.ornate && T >= 5 && rendering.level("motifs")) lozenge(layer, frame, rendering, shape.to > 0.7 ? shape.to - (CUFFS[cuff]?.share || 0) - 0.1 : shape.to * 0.55, accent);
  if (stripe) {
    // Sports stripes follow the outer edge of the arm.
    const wide = Math.max(1, Math.round(T * 0.13));
    for (let y = 0; y < grid.height; y++) {
      const s = (y - frame.top + frame.start + 0.5) / frame.total;
      const x = limbX(frame, 1, shape.half(clamp(s, 0, shape.to)) * 0.5);
      for (const offset of T >= 9 ? [0, wide + 2] : [0])
        for (let k = 0; k < wide; k++) {
          const at = x - frame.sign * (offset + k);
          if (layer.has(at, y)) grid.set(at, y, accent[layer.slot(at, y) < RAMP.base ? RAMP.base : RAMP.light]);
        }
    }
  }
  if (shape.roll) {
    // Turned up twice: the roll is thicker than the sleeve and shades it.
    const y = limbRow(frame, 0.46);
    ring(layer, frame, y, shape.half(0.47), 2, 0);
    if (T >= 8) ring(layer, frame, limbRow(frame, 0.5), shape.half(0.5), 1, 0);
  }
  paintCuff(grid, layout, frame, rendering, layer, { ...spec, kind });
  return layer;
}

function paintSleeveFolds(layer, frame, rendering, shape, elbow, T, cuffShare, sewn) {
  const level = rendering.level("folds");
  const { half } = shape;
  if (rendering.level("seams") && frame.segment === "upper" && !shape.from) {
    // The armhole, where the sleeve is set into the shoulder.
    const drop = Math.max(2, Math.round(T * 0.42));
    const armhole = [];
    for (let row = -Math.round(T * 0.4); row < drop; row++) {
      const x = limbX(frame, -1, half(0.02));
      for (let k = 0; k < 3; k++) if (layer.has(x + frame.sign * k, frame.top + row)) {
        armhole.push([x + frame.sign * k, frame.top + row]);
        break;
      }
    }
    seam(layer, armhole);
    stitch(layer, rendering, armhole, frame.sign, 0, true);
  }
  if (layer.kind === "leather" && T >= 9 && rendering.level("stitching") && !shape.from) {
    // Riding jackets are quilted over the shoulder.
    const last = limbRow(frame, 0.25);
    for (let y = limbRow(frame, 0.07); y < last; y++)
      if (onSegment(frame, y)) for (let x = 0; x < frame.cx * 2; x++) {
        const v = y - frame.top + frame.start;
        const a = patternMod(x - frame.cx + v, 7);
        const b = patternMod(x - frame.cx - v, 7);
        const lit = !rendering.flat && !rendering.lightNone && (rendering.lx < 0 ? a === 1 || a === 2 : b === 1 || b === 2);
        layer.step(x, y, !a || !b ? -1 : lit ? 1 : 0);
      }
    ring(layer, frame, last, half(0.25), 2, 0);
  }
  if (sewn && T >= 5 && rendering.level("stitching")) {
    // Work clothes have a flat seam down the back of the sleeve.
    const line = along(frame, half, [[0.5, 0.12], [0.62, elbow], [0.56, shape.to - cuffShare - 0.02]]);
    if (T >= 9) seam(layer, line);
    stitch(layer, rendering, line, T >= 9 ? -frame.sign : 0, 0, T < 12);
  }
  if (!level || T < 4.5 || layer.rigid) return;
  const thick = Math.max(1, Math.round(T / 7));
  const crest = level > 1 && T >= 8;
  const wedge = (s, side, slope, share, width = thick, lit = crest) => s < shape.to - 0.03 && limbFold(layer, rendering, frame, s, side, half, slope, share, width, lit);
  if (shape.gather) {
    // Cloth gathered at the shoulder and into the band below it.
    const low = shape.to < 0.7 ? shape.to : 0.35;
    const lines = Math.max(2, Math.round(half(0.18) / 2));
    for (let i = 0; i < lines; i++) {
      const at = (((i + 0.5) / lines) * 2 - 1) * frame.sign;
      const x = columnAt(frame.cx, at * half(0.12) * 0.72);
      const down = limbRow(frame, low) - 1;
      if (frame.segment === "upper") {
        let y = 0;
        while (y < frame.top + frame.length && !layer.has(x, y)) y++;
        fold(layer, rendering, x, y, at * 0.3, 1, T * (i % 2 ? 0.62 : 0.4), 1);
      }
      if (onSegment(frame, down)) fold(layer, rendering, x, down, at * 0.3, -1, T * (i % 2 ? 0.4 : 0.62), 1);
    }
  } else wedge(0.15, -1, 0.8, 0.5);
  if (shape.to > elbow + 0.1) {
    // A crease at the inner elbow gives long sleeves some weight. All of them
    // meet there and point away from it.
    wedge(elbow + 1.5 / frame.total, -1, 0.45, 0.62);
    if (T >= 8) wedge(elbow - 1.5 / frame.total, -1, -0.45, 0.5);
    if (level > 1 && T >= 9) wedge(elbow + 0.06, 1, 0.5, 0.3, 1, false);
  }
  if (rendering.level("drape") && T >= 5) {
    // Longer folds wind around the arm from the shoulder to the elbow and from
    // there to the wrist.
    const wide = Math.max(1, Math.round(T / 6));
    const end = Math.min(shape.to, elbow);
    if (!shape.gather && !shape.from && end > 0.3) crease(layer, rendering, along(frame, half, [[0.86, 0.1], [0.7, 0.18], [0.24, Math.min(end - 0.07, 0.36)]]), wide);
    const wrist = shape.to - cuffShare - 0.13;
    if (wrist > elbow + 0.1) crease(layer, rendering, along(frame, half, [[0.88, elbow + 0.05], [0.6, elbow + 0.1], [0.05, wrist]]), wide);
  }
  if (shape.wide) {
    // Wide sleeves hang in long folds that open towards the hem.
    for (const [side, share] of rendering.level("drape") ? [[-1, 0.34], [1, 0.1], [1, 0.62]] : [[-1, 0.2]]) {
      const y = limbRow(frame, shape.to) - 1;
      if (onSegment(frame, y)) fold(layer, rendering, limbX(frame, side, half(shape.to) * share), y, -side * frame.sign * 0.12, -1, frame.total * 0.24, thick + (T >= 9 ? 1 : 0), crest);
    }
  } else if (shape.to > 0.8) {
    // Cloth settles above the cuff.
    const cuffed = shape.to - cuffShare;
    wedge(cuffed - 0.045, 1, -0.35, 0.6);
    if (level > 1 && T >= 8) wedge(cuffed - 0.1, -1, -0.3, 0.42);
  } else if (level > 1 && T >= 6) wedge(shape.to - 0.05, 1, -0.6, 0.45, 1);
}

// Plates follow each other along the arm, with a dome at the elbow.
function paintArmPlates(layer, frame, rendering, shape, accent, elbow, T) {
  const shaded = !rendering.flat && !rendering.lightNone;
  const edge = (s, lit = true) => {
    const y = limbRow(frame, s);
    const cells = ring(layer, frame, y, shape.half(s), 2);
    if (lit) chase(layer, rendering, cells, frame.total * 0.1);
    if (lit && shaded && T >= 5) ring(layer, frame, y + 1, shape.half(s), -1, 0.14, 0.6);
  };
  if (frame.total <= 14) return edge(elbow, false);
  for (const s of T >= 9 ? [0.17, 0.27, 0.38] : [0.2, 0.36]) edge(s);
  edge(elbow + 0.075);
  edge(0.86);
  if (T >= 5.5) engrave(layer, frame, rendering, shape.half, elbow + 0.13, 0.81, accent);
  if (!rendering.level("trim")) return undefined;
  const { cx } = frame;
  for (const s of [elbow - 0.06, 0.93]) girth(layer, frame, limbRow(frame, s), shape.half(s), accent);
  if (rendering.level("gearFittings") > 1 && T >= 6) {
    const y = limbRow(frame, elbow + 0.02);
    if (onSegment(frame, y)) for (let k = 0; k < 2; k++) layer.paintOver(cx - 1 + k, y, accent, 1);
  }
  return undefined;
}

export function paintArmClothing(grid, layout, frame, values, palette, rendering) {
  const recipe = topRecipe(values);
  const accent = palette.tones(values.accentColor);
  const shirt = palette.fixedRamp("shirt");
  const thickness = layout.arm[frame.side].thickness;
  const kind = sleeveCut(values);
  const shape = withinCanvas(sleeveShape(kind, frame.half, thickness, easeOf(values, recipe), layout), layout, frame);
  const upper = frame.segment === "upper";
  if (shape) {
    const material = topMaterial(values, palette);
    const fromShirt = recipe.sleeveFrom === "shirt";
    const layer = paintSleeve(grid, layout, frame, rendering, {
      shape,
      ramp: fromShirt ? shirt : shape.mail ? palette.tones(materialColor(values.topColor, "metal")) : material.ramp,
      kind: fromShirt ? "fabric" : material.kind,
      accent,
      shirt,
      thread: threadOn(palette, accent, shirt, material.ramp),
      pattern: fromShirt || shape.mail || shape.plate ? "none" : values.topPattern,
      cuff: recipe.cuff,
      edge: recipe.border,
      stripe: recipe.stripe,
      sewn: recipe.cut === "yoke" && !fromShirt,
      ornate: recipe.ornate && !fromShirt,
    });
    if (recipe.panels) {
      // Lit rings mark the segments of the suit.
      for (const s of thickness >= 6 ? [0.2, 0.72] : [0.23]) {
        const y = limbRow(frame, s);
        if (onSegment(frame, y)) for (let x = 0; x < grid.width; x++) if (layer.has(x, y)) grid.set(x, y, accent[layer.slot(x, y) < RAMP.base ? RAMP.base : RAMP.light]);
        if (thickness >= 6 && rendering.level("seams")) ring(layer, frame, y + 2, shape.half(s), 2);
      }
    }
  }
  if (shape && shape.to < 0.9 && thickness >= 4.5) {
    // A sleeve that ends on the arm shades the skin below it.
    const depth = rendering.lightNone ? 0 : rendering.contact(Math.max(1, thickness * 0.1));
    for (let y = limbRow(frame, shape.to); y < limbRow(frame, shape.to) + depth; y++)
      if (onSegment(frame, y)) for (let x = 0; x < grid.width; x++) shift(grid, palette, x, y, -1);
  }
  paintGloveCuff(grid, layout, frame, values, palette, rendering, shape);
  const coat = OUTER_COATS[values.outerwear];
  if (coat) {
    const outer = sleeveShape(coat.sleeve, frame.half, thickness, coat.ease + easeOf(values, recipe) * 0.6, layout);
    paintSleeve(grid, layout, frame, rendering, {
      shape: withinCanvas({ ...outer, half: (s) => Math.max(outer.half(s), shape ? shape.half(s) * 0.9 : 0) + 0.3 }, layout, frame),
      ramp: palette.tones(values.outerColor),
      kind: coat.material,
      accent,
      shirt,
      pattern: "none",
      cuff: coat.collar === "band" ? "trim" : "band",
      edge: "wave",
    });
  } else if (upper && recipe.front.includes("epaulettes")) paintEpaulette(grid, layout, frame, accent, rendering);
  if (upper) paintShoulderArmor(grid, layout, frame, values, palette, rendering);
}

// A stiff board on the shoulder with a fringe over the sleeve.
function paintEpaulette(grid, layout, frame, accent, rendering) {
  const T = layout.arm[frame.side].thickness;
  if (T < 2.6) return;
  const reach = Math.min(frame.half(0.06) * 1.3 + 0.6, armRoom(layout, frame.side));
  const board = Math.max(1, Math.round(T * 0.26));
  const fringe = rendering.level("trim") ? Math.max(1, Math.round(T * 0.4)) : 0;
  const top = frame.top - Math.round(T * 0.4);
  sweep(grid, { cx: frame.cx, y: top, rows: board + fringe, side: frame.sign, half: (row) => reach * (row === 0 && board > 1 ? 0.84 : 1) }, (nx, row, x) => {
    if (row < board) return accent[row === board - 1 && board > 1 ? RAMP.shadow : Math.max(RAMP.base, tone(rendering, nx, -0.5))];
    // Twisted cords, two pixels wide, end at different heights.
    const strand = patternMod(limbU(frame, x), 3);
    if (strand === 2) return row < board + fringe - 1 ? accent[RAMP.shadow] : -1;
    return accent[tone(rendering, nx, 0) === RAMP.shadow ? RAMP.shadow : RAMP.base];
  });
}

function paintShoulderArmor(grid, layout, frame, values, palette, rendering) {
  const kind = values.shoulderArmor;
  if (!kind || kind === "none") return;
  const metal = palette.tones(materialColor(values.topColor, "metal"));
  const accent = palette.tones(values.accentColor);
  const T = layout.arm[frame.side].thickness;
  const light = kind === "light";
  const height = Math.max(3, Math.round(frame.total * (light ? 0.2 : 0.3)));
  const room = armRoom(layout, frame.side, height);
  // The plate may not leave the canvas. It keeps its inner edge and gives way
  // outside, so it stays a plate over the shoulder.
  const shift = T * (light ? 0.06 : 0.2);
  const wanted = Math.max(2, T * (light ? 0.86 : 1.3) + layout.bodyH * 0.012);
  const outer = Math.min(shift + wanted, room);
  const width = (outer + wanted - shift) / 2;
  const rise = Math.round(T * (light ? 0.5 : 0.72));
  const rows = height + rise;
  const cx = frame.pivotX + frame.sign * (outer - width);
  const layer = clothLayer(grid, rendering, { ramp: metal, kind: "metal", cx: frame.cx, top: frame.top });
  const shaded = !rendering.flat && !rendering.lightNone;
  // Heavier shoulders are built from a dome and the plates that slide below it.
  const lames = light || rows < 7 ? 0 : rows < 14 ? 1 : 2;
  const dome = Math.round(rows * (lames ? 0.6 : 1));
  const plate = (from, to, half, trim) => {
    const cells = [];
    sweep(grid, { cx, y: frame.top - rise + from, rows: to - from, side: frame.sign, half: (row) => half(from + row) }, (nx, row, x, y, i, w) => {
      cells.push([x, y]);
      if (trim && row >= to - from - Math.max(1, rendering.unit)) return accent[row === to - from - 1 && rendering.unit > 1 ? RAMP.shadow : RAMP.base];
      layer.paint(x, y, nx, ((from + row) / rows) * 1.5 - 0.9);
      if (row === to - from - 1) layer.step(x, y, -2);
      else if (w > 4 && (i === 0 || i === w - 1)) layer.step(x, y, -1);
      return undefined;
    });
    return cells;
  };
  const arch = (row) => width * Math.sqrt(clamp(1 - ((row + 0.5) / rows - 0.62) ** 2 / 0.42, 0.08, 1));
  for (let k = lames; k > 0; k--) {
    const from = dome + Math.round(((rows - dome) * (k - 1)) / lames) - 1;
    plate(from, dome + Math.round(((rows - dome) * k) / lames), (row) => arch(row) * (0.9 - 0.05 * k), k === lames);
  }
  plate(0, dome, lames ? (row) => width * Math.sqrt(clamp(1 - ((row + 0.5) / dome - 0.86) ** 2 / 0.86, 0.1, 1)) : arch, true);
  if (rendering.level("gearFittings") > 1 && T >= 6)
    for (const side of [-1, 1]) for (let k = 0; k < 2; k++) onto(grid, columnAt(cx, side * (width * 0.62 + k)), frame.top - rise + Math.round(dome * 0.74), accent[RAMP.light]);
  if (rendering.level("gearRelief") && dome >= 7) {
    // A raised band follows the rim of the dome.
    const y = frame.top - rise + Math.round(dome * 0.42);
    for (let x = Math.round(cx - width * 0.7); x < cx + width * 0.7; x++) {
      const drop = Math.round(((x + 0.5 - cx) / width) ** 2 * dome * 0.3);
      layer.step(x, y + drop, -2);
      if (shaded) layer.step(x, y + drop - 1, 1);
    }
  }
  if (kind === "spiked") {
    const at = (reach) => frame.pivotX + frame.sign * Math.min(reach, room);
    const spike = (points) => polygon(grid, points, (nx) => metal[nx * rendering.lx > 0 ? (shaded ? RAMP.specular : RAMP.light) : RAMP.shadow]);
    spike([[at(width * 0.5), frame.top - rise + 1], [at(shift + width + T * 0.9), frame.top - rise - T * 0.8], [at(width * 1.05), frame.top + height * 0.3]]);
    spike([[at(-width * 0.15), frame.top - rise + 2], [at(width * 0.3), frame.top - rise - T * 0.95], [at(width * 0.7), frame.top - rise + 2]]);
  }
}

const PLATED_GLOVES = new Set(["metal", "gauntlets"]);

function gloveRamp(values, palette) {
  return palette.tones(PLATED_GLOVES.has(values.gloves) ? materialColor(values.gloveColor, "metal") : values.gloveColor);
}

const gloveMaterial = (values) => (PLATED_GLOVES.has(values.gloves) ? "metal" : values.gloves === "silk" ? "silk" : "leather");

function paintGloveCuff(grid, layout, frame, values, palette, rendering, sleeve) {
  const from = { leather: 0.86, metal: 0.76, silk: 0.56, gauntlets: 0.68, fingerless: 0.88 }[values.gloves];
  if (!from) return;
  const over = PLATED_GLOVES.has(values.gloves);
  const T = layout.arm[frame.side].thickness;
  // Cloth gloves tuck under a long sleeve; armoured ones go over it.
  if (!over && sleeve && sleeve.to > from) return;
  const accent = palette.tones(values.accentColor);
  const layer = limbLayer(grid, frame, rendering, { ramp: gloveRamp(values, palette), kind: gloveMaterial(values) });
  const flared = values.gloves === "gauntlets";
  const half = (s) => (over && sleeve ? Math.max(frame.half(s), Math.min(sleeve.half(s), frame.half(s) + T * 0.3)) : frame.half(s)) + 0.5 + (flared ? T * 0.42 * (1 - smooth((s - from) / 0.2)) : 0);
  const room = armRoom(layout, frame.side, from * frame.total);
  const rim = Math.max(1, Math.round(0.045 * frame.total));
  const top = limbRow(frame, from);
  limbSweep(grid, frame, { from, to: 1, half }, (nx, s, x, y, i, width) => {
    if (frame.sign * (x + 0.5 - frame.pivotX) > room) return;
    layer.paint(x, y, nx, 0, 0, width / 2);
    if (y < top + rim) over ? layer.paintOver(x, y, accent) : layer.step(x, y, -1);
  });
  if (T < 5) return;
  if (over) {
    // Plates that let the wrist bend.
    for (const s of flared ? [0.8, 0.88, 0.95] : [0.86, 0.94]) {
      ring(layer, frame, limbRow(frame, s), half(s), 2);
      if (!rendering.flat && !rendering.lightNone && T >= 8) ring(layer, frame, limbRow(frame, s) + 1, half(s), -1, 0.14, 0.6);
    }
  } else if (values.gloves === "silk") {
    // Long gloves wrinkle at the elbow and at the wrist.
    if (rendering.level("folds")) for (const [s, side] of [[0.64, -1], [0.88, 1], [0.94, -1]]) limbFold(layer, rendering, frame, s, side, half, 0.3, 0.45, 1, false);
  } else if (rendering.level("fasteners") > 1) {
    // A strap closes the glove at the wrist.
    const y = limbRow(frame, 0.95);
    ring(layer, frame, y, half(0.95), 2, 0);
    for (let k = 0; k < 2; k++) onto(grid, limbX(frame, 1, half(0.95) * 0.3) - frame.sign * k, y, palette.fixedRamp("gold")[RAMP.light]);
  }
}

export function handRamp(values, palette) {
  if (values.gloves === "none" || values.gloves === "fingerless") return palette.tones(values.skinTone);
  return gloveRamp(values, palette);
}

export function paintHandClothing(grid, layout, frame, side, values, palette, rendering) {
  const length = Math.max(2, Math.round(frame.size * 1.12));
  if (values.gloves !== "none") paintGlove(grid, frame, values, palette, rendering, length);
  // A long sleeve shades the back of the hand it falls on.
  const sleeve = sleeveShape(sleeveCut(values), () => 1, 1, 0, layout);
  const covered = (sleeve && sleeve.to > 0.9 && !sleeve.mail) || ["jacket", "coat"].includes(values.outerwear);
  const depth = frame.size >= 4.5 && !rendering.lightNone && covered && !PLATED_GLOVES.has(values.gloves) ? rendering.contact(1) : 0;
  for (let row = -1; row < depth; row++) for (let x = 0; x < grid.width; x++) if (depth) shift(grid, palette, x, frame.top + row, -1);
}

function paintGlove(grid, frame, values, palette, rendering, length) {
  const ramp = gloveRamp(values, palette);
  const row = (share) => frame.top + Math.round(length * share);
  const line = (y, slot) => {
    for (let x = 0; x < grid.width; x++) onto(grid, x, y, ramp[slot]);
  };
  if (values.gloves === "fingerless") {
    const end = frame.top + Math.max(1, Math.round(length * 0.55));
    for (let y = frame.top - 1; y < end; y++)
      for (let x = 0; x < grid.width; x++) onto(grid, x, y, ramp[y === end - 1 && frame.size >= 4 ? RAMP.deep : tone(rendering, (x + 0.5 - frame.cx) / (frame.size * 0.5))]);
    return;
  }
  const kind = gloveMaterial(values);
  const reach = frame.size * 0.44;
  // The hand is already shaped; only its surface changes with the material.
  if (kind !== "silk" && frame.size >= 3)
    for (let y = frame.top - 1; y < frame.top + length; y++)
      for (let x = 0; x < grid.width; x++)
        if (grid.get(x, y) >= 0 && grid.get(x, y) !== ramp[RAMP.shadow]) grid.set(x, y, ramp[materialTone(kind, rendering, clamp((x + 0.5 - frame.cx) / reach, -1, 1), ((y - frame.top) / length) * 1.2 - 0.6, x, y)]);
  // Leather shows a stitched wrist seam, silk a bright streak along the hand.
  if (values.gloves === "leather") line(row(0.14), RAMP.deep);
  if (values.gloves === "silk") for (let y = row(0.2); y < row(0.7); y++) onto(grid, frame.cx + (rendering.lightFromLeft ? -1 : 0), y, ramp[rendering.lightNone ? RAMP.base : RAMP.highlight]);
  if (kind === "metal" && frame.size >= 4) {
    // Knuckles and finger plates.
    for (const share of frame.size >= 8 ? [0.36, 0.56, 0.74] : [0.4]) {
      line(row(share), RAMP.deep);
      if (!rendering.lightNone && !rendering.flat) for (let k = 0; k < 2; k++) onto(grid, frame.cx - (rendering.lx > 0 ? 0 : 2) + k, row(share) - 1, ramp[RAMP.specular]);
    }
  }
}
