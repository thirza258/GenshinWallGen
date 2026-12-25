// Trousers, leg armor, socks, boots and shoes.
import { materialColor, RAMP } from "../../character-engine/palette.js";
import { shift, tone } from "../../character-engine/shading.js";
import { footShape, hipFlow, limbSweep, SIDE_SIGN } from "./body.js";
import {
  chase,
  clothLayer,
  crease,
  fold,
  patternMod,
  ribs,
  scallop,
  seam,
  stitch,
  trace,
} from "./cloth.js";
import { bump, clamp, lerp, onto, smooth, sweep } from "./draw.js";
import { SHAFT_TOP, topRecipe, TROUSERS } from "./garment-recipes.js";
import {
  along,
  engrave,
  girth,
  hug,
  limbFold,
  limbLayer,
  limbRow,
  limbX,
  onSegment,
  patch,
  ring,
} from "./limb-cloth.js";
import { legHalf, torsoHalf } from "./proportions.js";
import { skirtPanels } from "./skirts.js";

function trouserShape(layout, values, side) {
  const T = layout.leg[side].thickness;
  const base = (s) => legHalf(layout, side, s);
  const shape = TROUSERS[values.bottomStyle]?.(base, T);
  const shaft = SHAFT_TOP[values.footwear];
  if (!shape || !shaft || shape.to <= shaft) return shape || null;
  // Trouser legs disappear into the shaft instead of showing beside it. Wide
  // ones are pulled together just above it.
  const pull = shape.gather ? 0.1 : 0.05;
  return { ...shape, to: shaft + 0.03, tucked: true, half: (s) => lerp(shape.half(s), Math.min(shape.half(s), base(s) + 0.5), smooth((s - shaft + pull) / pull)) };
}

// Half-width of whatever covers the leg at `s`: cloth where there is some.
export function legCover(layout, values, side, s) {
  const shape = trouserShape(layout, values, side);
  return shape && s <= shape.to ? shape.half(s) : legHalf(layout, side, s);
}

export function paintLegClothing(grid, layout, frame, values, palette, rendering) {
  paintSocks(grid, layout, frame, values, palette, rendering);
  paintTrousers(grid, layout, frame, values, palette, rendering);
  paintHemShadow(grid, layout, frame, values, palette, rendering);
  paintLegArmor(grid, layout, frame, values, palette, rendering);
  paintBootShaft(grid, layout, frame, values, palette, rendering);
}

function paintTrousers(grid, layout, frame, values, palette, rendering) {
  const shape = trouserShape(layout, values, frame.side);
  if (!shape) return;
  const T = layout.leg[frame.side].thickness;
  const accent = palette.tones(values.accentColor);
  const recipe = topRecipe(values);
  const thigh = frame.segment === "thigh";
  const ramp = shape.under
    ? palette.tones(values.topStyle === "none" ? values.bottomColor : values.topColor)
    : palette.tones(shape.plate ? materialColor(values.bottomColor, "metal") : values.bottomColor);
  const kind = shape.plate ? "metal" : "fabric";
  const layer = limbLayer(grid, frame, rendering, { ramp, kind, accent, pattern: shape.under || shape.plate ? "none" : values.bottomPattern });
  const knee = layout.leg[frame.side].thighLen / frame.total;
  const formed = T >= 6 && !rendering.lightNone && !layer.rigid;
  const front = values.view === "front";
  const slack = values.bottomStyle === "harem-pants" ? 0.1 : values.bottomStyle === "pants" ? 0.04 : 0;
  const flow = thigh ? hipFlow(layout, frame.side, torsoHalf(layout, 1) * (1 + slack) + 0.2, shape.half(0)) : null;
  limbSweep(grid, frame, { to: shape.to, half: shape.half, flow }, (nx, s, x, y, i, width) => {
    // The knee comes forward; the inside of the thigh lies in shade.
    const form = formed ? (front ? 0.16 * bump(s, knee, 0.05) * (1 - nx * nx) : 0) - 0.24 * bump(s, 0.03, 0.09) * Math.max(0, -nx * frame.sign) : 0;
    layer.paint(x, y, nx, 0.05, form, width / 2);
  });
  hug(grid, layer);
  if (shape.plate) return paintLegPlates(layer, frame, rendering, shape, accent, knee, T);
  if (recipe.stripe && !shape.under) {
    const wide = Math.max(1, Math.round(T * 0.12));
    for (let y = 0; y < grid.height; y++) {
      const s = (y - frame.top + frame.start + 0.5) / frame.total;
      const x = limbX(frame, 1, shape.half(clamp(s, 0, shape.to)) * 0.72);
      for (const offset of T >= 11 ? [0, wide + 2] : [0])
        for (let k = 0; k < wide; k++) layer.paintOver(x - frame.sign * (offset + k), y, accent, layer.slot(x, y) < RAMP.base ? 1 : 1);
    }
  }
  if (T < 5 || shape.under) return undefined;
  paintTrouserSeams(layer, layout, frame, values, rendering, shape, T);
  paintTrouserFolds(layer, frame, rendering, shape, knee, T);
  if (shape.sheen && !rendering.lightNone && !rendering.flat && rendering.lx) {
    // Stretched cloth keeps one long, even gleam.
    for (let y = frame.top; y < frame.top + frame.length; y++) {
      const s = (y - frame.top + frame.start + 0.5) / frame.total;
      if (s < 0.08 || s > 0.84 || Math.abs(s - knee) < 0.045) continue;
      const x = Math.round(frame.cx + rendering.lx * shape.half(s) * 0.42 - 0.5);
      if (layer.slot(x, y) === RAMP.base) layer.step(x, y, 1);
    }
  }
  const end = limbRow(frame, shape.to);
  const reach = Math.ceil(shape.half(shape.to)) + 1;
  const hem = (row, steps) => {
    if (onSegment(frame, row)) for (let x = frame.cx - reach; x < frame.cx + reach; x++) layer.step(x, row, -steps);
  };
  if (shape.cuff) {
    // Turned-up hem.
    const rows = Math.max(2, Math.round(T * 0.26));
    hem(end - rows, 2);
    if (T < 8) hem(end - 1, 1);
    else if (!rendering.flat && !rendering.lightNone) hem(end - rows + 1, -1);
  } else if (shape.gather && !shape.tucked) {
    // An ankle band holds the volume.
    const rows = Math.max(2, Math.round(T * 0.3));
    for (let row = end - rows; row < end; row++) if (onSegment(frame, row)) for (let x = frame.cx - reach; x < frame.cx + reach; x++) layer.paintOver(x, row, accent, row === end - rows ? -1 : 0);
  } else if (!shape.tucked && !shape.sheen && rendering.level("seams") && T >= 8) {
    const row = end - Math.max(2, Math.round(T * 0.16));
    hem(row, 1);
    if (onSegment(frame, row)) stitch(layer, rendering, trace([[frame.cx - reach, row], [frame.cx + reach, row]]), 0, -1);
  }
  return undefined;
}

function paintTrouserSeams(layer, layout, frame, values, rendering, shape, T) {
  if (!rendering.level("seams") || values.bottomPattern !== "none") return;
  const column = (share, from, to, steps) => {
    const cells = [];
    for (let y = Math.max(frame.top, limbRow(frame, from)); y < Math.min(frame.top + frame.length, limbRow(frame, to)); y++)
      cells.push([limbX(frame, Math.sign(share) || 1, Math.abs(share) * shape.half((y - frame.top + frame.start + 0.5) / frame.total)), y]);
    seam(layer, cells, steps);
    return cells;
  };
  if (values.view === "side") {
    stitch(layer, rendering, column(0.04, 0.02, shape.to, 1), 1, 0);
    return;
  }
  // Pressed trousers have a sharp front crease, work trousers an outer seam.
  const pressed = shape.crease && topRecipe(values).pressed && T >= 6;
  if (pressed) {
    const cells = column(0.02, 0.1, shape.to, 0);
    for (const [x, y] of cells) if (!rendering.lightNone && !rendering.flat && layer.slot(x, y) === RAMP.base) layer.step(x, y, 1);
  }
  if (shape.crease && !pressed && T >= 10 && values.view === "front" && !topRecipe(values).skirt) patch(layer, frame, rendering, shape.half, 0.4, 0.56);
  if (T >= 7 && (!pressed || rendering.level("stitching"))) stitch(layer, rendering, column(0.74, 0.06, shape.to, 1), -frame.sign, 0, T < 14);
}

function paintTrouserFolds(layer, frame, rendering, shape, knee, T) {
  const level = rendering.level("folds");
  if (!level || shape.sheen) {
    // Tight cloth only wrinkles where the knee bends.
    if (level > 1 && T >= 6) for (const [s, slope] of [[knee - 0.02, -0.3], [knee + 0.03, 0.3]]) limbFold(layer, rendering, frame, s, -1, shape.half, slope, 0.32, 1, false);
    return;
  }
  const thick = Math.max(1, Math.round(T / 8));
  const crest = level > 1 && T >= 11;
  const wedge = (s, side, slope, share, width = thick, lit = crest) => s < shape.to - 0.02 && limbFold(layer, rendering, frame, s, side, shape.half, slope, share, width, lit);
  // Pulled from the crotch, bent at the knee, and settled above hem or boot.
  wedge(0.045, -1, 0.42, 0.62);
  if (shape.to > knee + 0.05) {
    const broad = T >= 11;
    if (broad) wedge(knee - 0.025, -1, -0.4, 0.5, thick, false);
    wedge(knee + 0.03, -1, 0.42, 0.58);
    if (level > 1 && broad) wedge(knee + 0.012, 1, 0.3, 0.34, thick, false);
    const settle = shape.to - (shape.tucked ? 0.045 : 0.06);
    if (broad || !shape.tucked) wedge(settle, 1, 0.28, 0.7, thick, crest && !shape.tucked);
    if (level > 1 && !shape.tucked) wedge(settle - 0.055, -1, 0.3, 0.55, thick, false);
  }
  if (!rendering.level("drape") || T < 6) return;
  // The cloth is pulled from the hip to the knee and from there to the hem.
  const wide = Math.max(1, Math.round(T / 5));
  const end = Math.min(shape.to - 0.05, 0.86);
  if (!shape.gather) {
    crease(layer, rendering, along(frame, shape.half, [[0.9, 0.09], [0.66, 0.16], [0.42, 0.25], [0.3, Math.min(end, knee - 0.1)]]), wide);
    if (end > knee + 0.12) crease(layer, rendering, along(frame, shape.half, [[-0.9, knee + 0.08], [-0.6, knee + 0.14], [-0.34, end]]), wide);
    if (T >= 11 && end > knee + 0.2) crease(layer, rendering, along(frame, shape.half, [[0.94, knee + 0.05], [0.6, knee + 0.1], [0.42, knee + 0.2]]), wide - 1);
  }
  if (shape.gather) for (const share of [0.55, -0.1, -0.6]) {
    const y = limbRow(frame, shape.to - 0.06);
    if (onSegment(frame, y)) fold(layer, rendering, limbX(frame, Math.sign(share), Math.abs(share) * shape.half(shape.to - 0.06)), y, share * frame.sign * 0.3, -1, frame.total * 0.2, thick, crest);
  } else if (shape.to > 0.8) wedge(shape.to - 0.17, 1, 0.26, 0.4, 1);
}

function paintLegPlates(layer, frame, rendering, shape, accent, knee, T) {
  const shaded = !rendering.flat && !rendering.lightNone;
  const edge = (s) => {
    const y = limbRow(frame, s);
    chase(layer, rendering, ring(layer, frame, y, shape.half(s), 2), frame.total * 0.1);
    if (shaded && T >= 6) ring(layer, frame, y + 1, shape.half(s), -1, 0.14, 0.6);
  };
  if (frame.total <= 14) {
    ring(layer, frame, limbRow(frame, knee) - 1, shape.half(knee), 2);
    return;
  }
  for (const s of T >= 10 ? [0.12, 0.24, 0.36, 0.8] : [0.2, 0.36, 0.8]) edge(s);
  if (T >= 6) engrave(layer, frame, rendering, shape.half, knee + 0.1, 0.76, accent);
  // The knee cop: a trimmed plate that overlaps both halves of the leg.
  for (const s of [knee - 0.055, knee + 0.06]) {
    ring(layer, frame, limbRow(frame, s) + 1, shape.half(s), 2, 0);
    girth(layer, frame, limbRow(frame, s), shape.half(s), accent);
  }
}

function paintSocks(grid, layout, frame, values, palette, rendering) {
  let from = { short: 0.84, long: 0.54, "thigh-high": 0.24, striped: 0.36 }[values.socks];
  if (!from) return;
  // Socks shorter than a boot would vanish. They fold over its edge instead.
  const boot = SHAFT_TOP[values.footwear];
  if (boot && from >= boot) from = boot - 0.075;
  const accent = palette.tones(values.accentColor);
  const T = layout.leg[frame.side].thickness;
  const layer = limbLayer(grid, frame, rendering, { ramp: palette.tones(values.sockColor), kind: values.socks === "thigh-high" ? "silk" : "knit" });
  const top = frame.top - frame.start;
  const first = Math.round(from * frame.total);
  const welt = Math.max(1, Math.round(0.055 * frame.total));
  const half = (s) => frame.half(s) + 0.2 + (s * frame.total < first + welt ? 0.4 : 0);
  // Stripes keep the same height all the way down, whole rows of them.
  const stripe = Math.max(1, Math.round(T * 0.36));
  limbSweep(grid, frame, { from: first / frame.total, to: 1, half }, (nx, s, x, y, i, width) => {
    layer.paint(x, y, nx, 0, 0, width / 2);
    const row = y - top - first;
    if (values.socks === "striped" && patternMod(Math.floor(row / stripe), 2)) layer.paintOver(x, y, accent);
    else if (row < welt && values.socks === "thigh-high") layer.paintOver(x, y, accent);
  });
  hug(grid, layer);
  const reach = Math.ceil(half(from)) + 1;
  if (values.socks === "thigh-high") {
    // Lace below the band, once the leg is wide enough for its scallops.
    if (T >= 8 && rendering.level("trim")) for (let x = frame.cx - reach; x < frame.cx + reach; x++) if (scallop(x - frame.cx, 4)) layer.paintOver(x, top + first + welt, accent, -1);
    return;
  }
  if (values.socks !== "striped") {
    if (welt >= 3 && rendering.level("cuffs") > 1) ribs(layer, rendering, frame.cx - reach, frame.cx + reach, top + first, welt, frame.cx);
    else for (let x = frame.cx - reach; x < frame.cx + reach; x++) layer.step(x, top + first + welt - 1, -1);
  }
}

function paintLegArmor(grid, layout, frame, values, palette, rendering) {
  if (!values.legArmor || values.legArmor === "none") return;
  const metal = palette.tones(materialColor(values.topColor, "metal"));
  const accent = palette.tones(values.accentColor);
  const T = layout.leg[frame.side].thickness;
  const shaded = !rendering.flat && !rendering.lightNone;
  const front = values.view === "front";
  const right = rendering.lx > 0;
  const plate = (from, to, extra, { trim = false, ridge = false } = {}) => {
    const layer = limbLayer(grid, frame, rendering, { ramp: metal, kind: "metal" });
    const half = (s) => frame.half(s) + T * extra + 0.5;
    const first = limbRow(frame, from);
    limbSweep(grid, frame, { from, to, half }, (nx, s, x, y, i, width) => {
      // A plate is bent along its middle: one plane faces the light. On a thin
      // leg the reflection along the far edge would only be a speck.
      const plane = ridge && T >= 5 ? nx * 0.6 + Math.sign(nx) * 0.3 : T < 9 ? nx * 0.85 : nx;
      layer.paint(x, y, plane, 0, 0, width / 2);
      if (trim && y === first) layer.paintOver(x, y, accent);
      else if (trim && y === first + 1 && T >= 6) layer.step(x, y, -1);
    });
    if (ridge && front && T >= 6)
      for (let y = Math.max(frame.top, first + 2); y < Math.min(frame.top + frame.length, limbRow(frame, to)); y++) layer.step(frame.cx - (right ? 1 : 0), y, -2);
    return { layer, half };
  };
  if (values.legArmor === "plates") {
    // On a leg of two columns the gilt edges would only be specks.
    const trim = T >= 2.5;
    plate(0.06, 0.2, 0.2, { trim });
    plate(0.22, 0.38, 0.16, { trim });
  }
  const shin = plate(0.56, 0.95, 0.12, { trim: true, ridge: true });
  if (T >= 6) {
    chase(shin.layer, rendering, ring(shin.layer, frame, limbRow(frame, 0.91), shin.half(0.91), 2), T);
    if (rendering.level("gearFittings") > 1)
      for (const s of [0.64, 0.84]) for (let k = 0; k < 2; k++) shin.layer.paintOver(limbX(frame, 1, shin.half(s) * 0.62) + k * -frame.sign, limbRow(frame, s), accent, 1);
  }
  // The knee cop: a round plate, lit from above, that overlaps the shin.
  const cop = plate(0.45, 0.56, 0.24);
  const y = limbRow(frame, 0.555);
  ring(cop.layer, frame, y, cop.half(0.55), 2);
  if (shaded && T >= 6) ring(cop.layer, frame, limbRow(frame, 0.5), cop.half(0.5), -1, 0.14, 0.5);
}

function paintBootShaft(grid, layout, frame, values, palette, rendering) {
  const from = SHAFT_TOP[values.footwear];
  if (!from) return;
  const metal = values.footwear === "greaves";
  const accent = palette.tones(values.accentColor);
  const T = layout.leg[frame.side].thickness;
  const layer = limbLayer(grid, frame, rendering, { ramp: palette.tones(metal ? materialColor(values.shoeColor, "metal") : values.shoeColor), kind: metal ? "metal" : "leather" });
  const flap = Math.max(1, Math.round(0.07 * frame.total));
  const first = Math.round(from * frame.total);
  const top = frame.top - frame.start;
  const edge = top + first;
  const shaft = (s) => Math.max(legHalf(layout, frame.side, s) + 0.6 + Math.min(T * 0.08, 0.8), T * 0.36);
  const flare = Math.max(0.5, T * 0.09) * (rendering.level("contourBreaks") ? 1 : 0.6);
  const half = (s) => shaft(s) + (s * frame.total < first + flap ? flare : 0);
  const shaded = !rendering.flat && !rendering.lightNone;
  const ankle = 0.9;
  limbSweep(grid, frame, { from: first / frame.total, to: 1, half }, (nx, s, x, y, i, width) => {
    const row = y - edge;
    const form = T >= 6 && !metal ? 0.12 * bump(s, 0.78, 0.05) - 0.2 * bump(s, ankle, 0.03) : 0;
    // The cuff is one flat band of leather, lighter than the shaft it lies on.
    if (row < flap && !metal) layer.paint(x, y, nx * 0.6, 0, 0.24, T < 9 ? 0 : width / 2);
    else layer.paint(x, y, metal && T >= 5 ? nx * 0.6 + Math.sign(nx) * 0.3 : nx, 0, form, width / 2);
    if (metal && row < Math.max(1, Math.round(flap * 0.5))) layer.paintOver(x, y, accent);
    // Wide leg armour goes into the boot instead of standing out beside it.
    if (i === 0) for (let k = x - 1; grid.get(k, y) >= 0; k--) grid.set(k, y, -1);
    if (i === width - 1) for (let k = x + 1; grid.get(k, y) >= 0; k++) grid.set(k, y, -1);
  });
  // The mouth of the boot throws a line of shade over whatever goes into it.
  if (onSegment(frame, edge - 1) && T >= 5 && !rendering.lightNone)
    for (let k = 1; k <= Math.min(2, rendering.contact(1)); k++) for (let x = 0; x < grid.width; x++) shift(grid, palette, x, edge - k, -1);
  if (T < 4) {
    for (let x = 0; x < grid.width; x++) layer.step(x, edge + flap, -1);
    return;
  }
  // The turned-down cuff lies on the shaft and shades it.
  ring(layer, frame, edge + flap, half((first + flap) / frame.total), 2, 0.08);
  if (onSegment(frame, edge + flap)) stitch(layer, rendering, trace([[frame.cx - Math.ceil(half(from)), edge + flap - 1], [frame.cx + Math.ceil(half(from)), edge + flap - 1]]), 0, T >= 11 ? -1 : 0, true);
  if (metal) {
    for (const s of [0.8, 0.9]) {
      chase(layer, rendering, ring(layer, frame, limbRow(frame, s), shaft(s), 2), frame.total * 0.1);
      if (shaded && T >= 6) ring(layer, frame, limbRow(frame, s) + 1, shaft(s), -1, 0.14, 0.6);
    }
    if (T >= 6) engrave(layer, frame, rendering, shaft, from + 0.1, 0.76, accent);
    return;
  }
  if (T >= 8 && rendering.level("seams")) {
    // A seam runs down the outside, in the middle of a boot seen from the side.
    const cells = [];
    for (let y = Math.max(frame.top, edge + flap + 1); y < Math.min(frame.top + frame.length, limbRow(frame, 0.98)); y++)
      cells.push([limbX(frame, 1, shaft((y - top + 0.5) / frame.total) * (values.view === "side" ? 0.04 : values.view === "back" ? 0 : 0.7)), y]);
    seam(layer, cells);
    stitch(layer, rendering, cells, -frame.sign, 0);
  }
  if (rendering.level("folds") && T >= 5) {
    const thick = Math.max(1, Math.round(T / 8));
    limbFold(layer, rendering, frame, ankle, -1, shaft, 0.3, 0.6, thick, T >= 11);
    if (rendering.level("folds") > 1 && T >= 10) limbFold(layer, rendering, frame, ankle - 0.045, 1, shaft, 0.25, 0.45, thick, false);
    if (rendering.level("drape") && T >= 6) limbFold(layer, rendering, frame, ankle - 0.1, -1, shaft, 0.4, 0.34, 1, false);
  }
  if (rendering.level("stitching") > 1 && T >= 10 && values.view === "front") {
    // Laces hold the shaft together over a dark tongue, down to the instep.
    const first = edge + flap + Math.round(T * 0.62);
    for (let y = first; y < limbRow(frame, 0.97); y++) {
      if (!onSegment(frame, y)) continue;
      const lace = patternMod(y - first, 3) === 1;
      for (let k = lace ? -3 : -2; k < (lace ? 3 : 2); k++) layer.fill(frame.cx + k, y, lace ? RAMP.light : RAMP.deep);
    }
  }
  if (rendering.level("gearFittings") > 1 && T >= 7) {
    // A strap with a buckle below the cuff.
    const y = edge + flap + Math.max(2, Math.round(T * 0.22));
    const tall = Math.max(1, Math.round(T * 0.16));
    const reach = Math.ceil(shaft(0.76)) + 1;
    for (let row = 0; row <= tall; row++) for (let x = frame.cx - reach; x < frame.cx + reach; x++) layer.step(x, y + row, row === tall ? -2 : -1);
    const gold = palette.fixedRamp("gold");
    const x = limbX(frame, 1, shaft(0.76) * 0.3);
    for (let row = 0; row < Math.max(1, tall); row++) for (let k = 0; k < Math.max(2, tall); k++) onto(grid, x - frame.sign * k, y + row, gold[row ? RAMP.base : RAMP.light]);
  }
}

function hemReach(layout, values) {
  const legs = layout.leg.thighLen + layout.leg.shinLen;
  return skirtPanels(layout, values).reduce((max, panel) => Math.max(max, panel.open ? 0 : panel.length), 0) / Math.max(1, legs);
}

// Thighs that hardly move against the skirt. In any other pose its shadow would
// travel with the leg and end up in the light.
const CALM_POSES = new Set(["standing", "relaxed", "heroic", "hand-on-hip", "arms-crossed", "guard", "shy", "waving", "casting", "victory"]);

function paintHemShadow(grid, layout, frame, values, palette, rendering) {
  if (rendering.lightNone || rendering.figure < 34) return;
  if (!CALM_POSES.has(values.pose || "standing") || !["none", "idle", undefined].includes(values.animation)) return;
  const reach = hemReach(layout, values);
  const depth = reach ? rendering.contact(Math.max(1, frame.total * 0.04)) : 0;
  const from = Math.round(reach * frame.total) - frame.start;
  for (let row = Math.max(0, from); row < Math.min(frame.length, from + depth); row++)
    for (let x = 0; x < grid.width; x++) shift(grid, palette, x, frame.top + row, -1);
}

export function paintFootClothing(grid, layout, frame, side, values, palette, rendering) {
  const kind = values.footwear;
  const sock = values.socks !== "none" ? palette.tones(values.sockColor) : null;
  const accent = palette.tones(values.accentColor);
  if (kind === "none") {
    if (sock) paintShoe(grid, layout, frame, side, values, rendering, sock, { extra: 0.2, material: "knit" });
    return;
  }
  const metal = kind === "greaves";
  const ramp = palette.tones(metal ? materialColor(values.shoeColor, "metal") : values.shoeColor);
  const rows = layout.leg.footH;
  const bottom = frame.top + rows - 1;
  if (kind === "sandals") {
    if (sock) paintShoe(grid, layout, frame, side, values, rendering, sock, { extra: 0.1, material: "knit" });
    const shape = footShape(layout, side, values, 0);
    const toe = frame.cx + Math.round(shape.shift(rows - 1));
    const reach = Math.round(shape.half(rows - 1)) + 1;
    grid.rect(toe - reach, bottom, reach * 2, 1, ramp[RAMP.deep]);
    // Bands across the instep, with skin between them.
    const strap = rows >= 7 ? 2 : 1;
    for (let y = frame.top; y < bottom; y += strap + (rows >= 7 ? 2 : 1))
      for (let row = 0; row < strap && y + row < bottom; row++) for (let x = 0; x < grid.width; x++) onto(grid, x, y + row, ramp[row ? RAMP.shadow : tone(rendering, (x + 0.5 - toe) / reach)]);
    if (rows >= 6 && values.view !== "back") for (let y = frame.top + 1; y < bottom; y++) for (let k = 0; k < 2; k++) onto(grid, toe - 1 + k, y, ramp[RAMP.base]);
    return;
  }
  paintShoe(grid, layout, frame, side, values, rendering, ramp, {
    extra: kind === "boots" ? 0.6 : metal ? 0.7 : 0.3,
    material: metal ? "metal" : "leather",
    sole: kind === "shoes" ? palette.fixedRamp("shirt") : ramp,
    kind,
    accent,
  });
}

function paintShoe(grid, layout, frame, side, values, rendering, ramp, { extra, material, sole = null, kind = "", accent = null }) {
  const shape = footShape(layout, side, values, extra);
  const { rows, direction } = shape;
  const heel = kind === "heels";
  const layer = clothLayer(grid, rendering, { ramp, kind: material, cx: frame.cx, top: frame.top });
  const front = values.view !== "back";
  const profile = values.view === "side";
  const last = [];
  sweep(
    grid,
    { cx: frame.cx, y: frame.top - 1, rows: rows + 1, side: SIDE_SIGN[side], half: (row) => shape.half(row) * (heel && row > 0 ? 0.8 : 1), shift: shape.shift },
    (nx, row, x, y, i, width) => {
      if (row === rows) last.push(x);
      // Pumps are cut low, so the instep shows between their sides.
      if (heel && front && !profile && rows >= 4 && row <= rows * 0.34 && Math.abs(nx) < 0.62) return;
      layer.paint(x, y, nx, (row / rows) * 1.4 - 0.8, 0, width / 2);
    },
  );
  hug(grid, layer);
  const bottom = frame.top + rows - 1;
  const from = last[0];
  const to = last[last.length - 1];
  if (sole && rows > 1) {
    // The sole is one dark line, on larger shoes with a welt above it.
    const thick = kind === "shoes" && rows >= 6 ? 2 : 1;
    for (let x = from; x <= to; x++) for (let k = 0; k < thick; k++) grid.set(x, bottom - k, sole[kind === "shoes" ? (k === thick - 1 && thick > 1 ? RAMP.base : RAMP.shadow) : RAMP.outline]);
    if (rows >= 6) {
      const welt = trace([[from, bottom - thick], [to, bottom - thick]]);
      seam(layer, welt, 2);
      stitch(layer, rendering, welt, 0, -1, true);
    } else if (rows >= 4 && kind !== "heels") stitch(layer, rendering, trace([[from, bottom - thick], [to, bottom - thick]]));
  }
  if (heel && rows > 1) {
    // A raised arch: the heel post sits under the ankle, away from the toe.
    const post = Math.max(1, Math.round(rows * 0.2));
    if (profile && rows >= 4) {
      // The arch is open: only a thin post and the ball of the foot stand on
      // the ground.
      const long = to - from + 1;
      for (let x = from; x <= to; x++) {
        const along = direction > 0 ? x - from : to - x;
        if (along < post) continue;
        const open = Math.round(rows * 0.62 * (1 - smooth((along - post) / Math.max(1, long * 0.5 - post))));
        for (let k = 0; k < open; k++) grid.set(x, bottom - k, -1);
        if (open) grid.set(x, bottom - open, ramp[RAMP.outline]);
      }
    } else if (!front && rows >= 4) {
      const middle = Math.round((from + to + 1) / 2);
      for (let row = 0; row < Math.round(rows * 0.45); row++)
        for (let x = from; x <= to; x++) if (x < middle - Math.ceil(post / 2) || x >= middle + Math.ceil(post / 2)) grid.set(x, bottom - row, -1);
    }
    return;
  }
  if (rows < 3 || !kind) return;
  const toe = frame.cx + Math.round(shape.shift(rows - 1));
  const reach = shape.half(rows - 1);
  if (kind === "greaves") {
    // Overlapping plates down to the toe.
    for (const share of rows >= 6 ? [0.3, 0.56] : [0.45]) {
      const y = frame.top + Math.round(rows * share);
      for (let x = from - 1; x <= to + 1; x++) {
        layer.step(x, y, -2);
        if (rows >= 6 && !rendering.flat && !rendering.lightNone && Math.abs(x - toe) < reach * 0.6) layer.step(x, y + 1, 1);
      }
    }
    return;
  }
  if (rows >= 5 && rendering.level("seams")) {
    // Toe cap and heel counter.
    const cap = toe + (profile ? Math.round(direction * reach * 0.42) : 0);
    if (profile) seam(layer, trace([[cap, frame.top + Math.round(rows * 0.5)], [cap - direction, bottom - 2]]));
    else if (front) for (let x = from; x <= to; x++) layer.step(x, frame.top + Math.round(rows * 0.56 - (1 - ((x + 0.5 - toe) / reach) ** 2) * 1.4), -1);
    else seam(layer, trace([[frame.cx - 1, frame.top], [frame.cx - 1, bottom - 2]]));
  }
  if (!front || kind !== "shoes") return;
  // Laces: short bars across the tongue.
  const x = toe - 1 + (profile ? -Math.round(direction * reach * 0.2) : 0);
  const bars = rendering.level("fasteners") > 1 ? (rows >= 7 ? 2 : 1) : 0;
  for (let k = 0; k < bars; k++) for (let i = 0; i < (rows >= 7 ? 4 : 2); i++) onto(grid, x - (rows >= 7 ? 1 : 0) + i, frame.top + 1 + k * 2, accent[RAMP.light]);
}
