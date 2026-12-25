// Everything worn on the trunk, painted in one order: form and material, folds,
// seams and fasteners, contact shadows, decoration last.
import { materialColor, RAMP } from "../../character-engine/palette.js";
import { tone } from "../../character-engine/shading.js";
import { Grid } from "../core/pixels.js";
import { trunkHalf, trunkNormal } from "./body.js";
import {
  across,
  addLayer,
  band,
  border,
  button,
  castShadow,
  chase,
  columnAt,
  crease,
  darken,
  dashes,
  fold,
  furEdge,
  furSlot,
  lean,
  motif,
  ORIGIN,
  patternMod,
  piece,
  ribs,
  seam,
  stitch,
  trace,
} from "./cloth.js";
import { bump, clamp, lerp, onto, ontoRect, smooth, sweep } from "./draw.js";
import { BACK_VISIBLE, flanks, FRONT, girdle, OVER_COLLAR, sideX } from "./garment-details.js";
import {
  BOTTOM_SKIRTS,
  easeOf,
  FIT,
  FIT_HEM,
  garmentHalf,
  innerRamp,
  OUTER_COATS,
  resolvedBelt,
  resolvedCollar,
  topMaterial,
  topRecipe,
  TROUSERS,
} from "./garment-recipes.js";
import { legCover } from "./leg-clothing.js";
import { torsoHalf } from "./proportions.js";
import { gathers } from "./skirts.js";

function necklineDepth(collar, layout) {
  const H = layout.torsoH;
  switch (collar) {
    case "crew":
      return { a: layout.neckW * 0.6, c: H * 0.1, round: true };
    case "scoop":
      return { a: layout.neckW * 0.92, c: H * 0.24, round: true };
    case "v-neck":
      return { a: layout.neckW * 0.72, c: H * 0.36 };
    case "open":
      return { a: layout.neckW * 0.86, c: H * 0.42 };
    case "shirt":
      return { a: layout.neckW * 0.56, c: H * 0.17 };
    case "lapel":
      return { a: layout.neckW * 0.86, c: H * 0.5, showsInner: true };
    case "sailor":
      return { a: layout.neckW * 0.66, c: H * 0.32 };
    case "cross":
      return { a: layout.neckW * 0.66, c: H * 0.3 };
    case "none":
      return { a: layout.shoulderW * 0.42, c: H * 0.17, boat: true };
    default:
      return null;
  }
}

function insideNeckline(neck, dx, dy) {
  if (!neck || dy < 0) return false;
  if (neck.boat) return Math.abs(dx) < neck.a && dy < neck.c - Math.abs(dx) * 0.06;
  if (neck.round) return (dx / neck.a) ** 2 + (dy / neck.c) ** 2 < 1;
  return Math.abs(dx) < neck.a * (1 - dy / neck.c);
}

function torsoContext(grid, layout, frame, values, palette, rendering) {
  const recipe = topRecipe(values);
  const material = topMaterial(values, palette);
  const ease = easeOf(values, recipe);
  const profile = values.view === "side" ? layout.facing : 0;
  const narrow = profile ? 0.62 : 1;
  const armEdge = Math.abs(layout.arm.left.x - layout.centerX) - layout.arm.left.thickness * 0.6;
  return {
    grid, layout, frame, values, palette, rendering, recipe, material, ease, profile,
    ramp: material.ramp,
    accent: palette.tones(values.accentColor),
    shirt: palette.fixedRamp("shirt"),
    cx: frame.cx,
    top: frame.top,
    H: layout.torsoH,
    u: rendering.unit,
    back: values.view === "back",
    // Seen from the side, the front of a garment lies near the edge the figure
    // faces and is foreshortened. Everything on the front is placed from here.
    fx: frame.cx + Math.round(profile * layout.chestW * 0.27),
    W: layout.chestW * narrow,
    neckW: layout.neckW * narrow,
    // Columns between the middle and the arm. Folds and seams start there,
    // because the arm covers the rest of the shoulder.
    arm: profile ? torsoHalf(layout, 0.3) : Math.max(2, armEdge),
    y: (t) => frame.top + Math.round(t * layout.torsoH),
    half: (t) => garmentHalf(layout, t, ease),
    px: (n) => Math.max(1, Math.round((n * layout.torsoH) / 34)),
    at: (id) => rendering.level(id),
    small: layout.torsoH < 13,
    layers: [],
    shaded: new Int16Array(grid.width * grid.height).fill(-1),
    // Pieces on the front may not leave the trunk in profile.
    put: profile ? (x, y, color) => onto(grid, x, y, color) : (x, y, color) => color >= 0 && grid.set(x, y, color),
  };
}

function paintBottomsOnTorso(c) {
  const { values, layout, frame, palette, rendering, H } = c;
  const style = values.bottomStyle;
  const bare = style === "none";
  const ramp = bare
    ? palette.tones(values.topStyle === "none" ? values.bottomColor : values.topColor)
    : palette.tones(style === "greaves" ? materialColor(values.bottomColor, "metal") : values.bottomColor);
  const from = Math.round(H * 0.76);
  const slack = style === "harem-pants" ? 0.1 : style === "pants" ? 0.04 : 0;
  const hips = (t) => torsoHalf(layout, Math.min(1, t)) * (1 + slack) + 0.2;
  const thigh = (side) => legCover(layout, values, side, 0);
  const half = trunkHalf(layout, frame, hips, thigh);
  const normal = trunkNormal(layout, hips, thigh);
  const layer = addLayer(c, { ramp, kind: style === "greaves" ? "metal" : "fabric", pattern: bare ? "none" : values.bottomPattern });
  c.bottoms = layer;
  sweep(c.grid, { cx: c.cx, y: c.top + from, rows: H + frame.crotch - from, half: (row) => half(from + row) }, (nx, row, x, y, i, width) => {
    layer.paint(x, y, normal(x + 0.5 - c.cx, from + row), 0.05, 0, width / 4);
  });
  const legs = Boolean(TROUSERS[style]) && !bare;
  if (!legs || H < 14) return;
  const waist = c.y(0.76);
  const crotch = c.top + H + frame.crotch - 1;
  const seams = c.at("seams");
  const rise = c.px(2.4);
  // Rows of trousers that the top leaves free. A waistband right below its hem
  // would only thicken the shadow there.
  const hem = c.top + (values.topStyle === "none" ? 0 : Math.round(H * Math.min(1, c.recipe.hem)));
  if (seams) {
    // Waistband, fly or centre-back seam.
    if (waist + rise > hem + 1) {
      const line = trace([[0, waist + rise], [c.grid.width - 1, waist + rise]]);
      seam(layer, line);
      stitch(layer, rendering, line, 0, -1, true);
      stitch(layer, rendering, line, 0, 1, true);
    }
    if (!c.profile) seam(layer, trace([[c.cx - 1, waist + rise], [c.cx - 1, crotch]]), 2);
    if (c.at("stitching") && !c.back && !c.profile) stitch(layer, rendering, trace([[c.cx + c.px(3), waist + rise + 1], [c.cx + c.px(3), c.y(0.96)], [c.cx, crotch - 1]]));
  }
  if (c.at("folds") > 1 && H >= 30 && !c.profile)
    // Whiskers: the cloth is pulled from the crotch towards the hips.
    for (const side of [-1, 1])
      fold(layer, rendering, c.cx + (side < 0 ? -2 : 1), crotch - c.px(1), side, -0.42, hips(1) * 0.62, c.px(1.4), H >= 44);
  if (c.at("pockets") > 1 && !c.profile)
    for (const side of [-1, 1]) {
      const a = hips(0.84);
      if (c.back) band(c, Math.round(c.cx + side * a * 0.52 - c.px(3)), c.y(0.88), c.px(6), 1, layer.ramp[RAMP.deep], 0);
      else seam(layer, trace([[columnAt(c.cx, side * (a * 0.5 + 1)), waist + rise + 1], [columnAt(c.cx, side * (a * 0.86 + 1)), c.y(0.96)]]), 2);
    }
}

// Broad planes of a dressed trunk: the chest meets the light, the cloth falls
// back below it and pulls in at the waist. Roomy cuts hide most of it.
function trunkRelief(c) {
  if (c.H < 14 || c.rendering.lightNone) return () => 0;
  const tight = clamp(1.1 - c.ease * 1.1, 0.3, 1);
  if (c.back)
    return (nx, t) => tight * (0.14 * bump(t, 0.24, 0.1) * Math.abs(nx) - 0.16 * bump(t, 0.62, 0.1) * (1 - Math.abs(nx)));
  return (nx, t) =>
    tight * (0.18 * bump(t, 0.27, 0.09) * (1 - nx * nx * 0.5) - 0.24 * bump(t, 0.45, 0.055) * (1 - nx * nx * 0.4) - 0.14 * bump(t, 0.63, 0.08) * Math.abs(nx) + 0.08 * bump(t, 0.86, 0.09));
}

function paintBodice(c) {
  const { values, layout, recipe, rendering, material, H, back } = c;
  if (values.topStyle === "none") {
    // Bare chests stay an adult masculine option; everyone else keeps a
    // simple wrap under the outfit.
    const bareChest =
      values.genderPresentation === "masculine" && !["child", "teen"].includes(values.ageCategory);
    if (bareChest) return;
    const wrap = addLayer(c, { ramp: c.palette.fixedRamp("shirt") });
    const from = Math.round(H * 0.2);
    const rows = Math.round(H * 0.3);
    sweep(c.grid, { cx: c.cx, y: c.top + from, rows, half: (row) => torsoHalf(layout, (from + row) / H) + 0.2 }, (nx, row, x, y, i, width) => {
      wrap.paint(x, y, nx, 0, 0, width / 2);
    });
    // Turns of the bandage overlap at a slight angle.
    const reach = Math.round(torsoHalf(layout, 0.35)) + 1;
    if (c.at("folds"))
      for (let y = c.top + from + c.px(3); y < c.top + from + rows; y += c.px(3) + 1) seam(wrap, trace([[c.cx - reach, y + 1], [c.cx + reach, y - 1]]));
    castShadow(c, trace([[c.cx - reach, c.top + from + rows - 1], [c.cx + reach, c.top + from + rows - 1]]), 1);
    return;
  }
  const collar = resolvedCollar(values);
  const neck = back ? null : necklineDepth(collar, layout);
  const shirtNeck = necklineDepth("shirt", layout);
  const innerLayer = recipe.inner ? addLayer(c, { ramp: innerRamp(values, c.palette, recipe.inner) }) : null;
  const body = addLayer(c, { ramp: c.ramp, kind: material.kind, pattern: values.topPattern });
  c.inner = innerLayer;
  c.body = body;
  const rows = Math.round(H * Math.min(1, recipe.hem)) + (recipe.hem >= 1 ? Math.min(2, c.frame.crotch) : 0);
  c.hemRow = rows;
  const neckX = c.cx + Math.round(c.profile * layout.neckW * 0.32);
  const isStrap = recipe.straps || recipe.bust;
  const opening = recipe.open && !back ? recipe.open * c.W * 0.5 : 0;
  const relief = trunkRelief(c);
  // A shirt is cut longer in front than at the sides.
  const tail = recipe.tail && c.at("cuffs") > 1 && H >= 16 ? c.px(2) : 0;
  sweep(
    c.grid,
    { cx: c.cx, y: c.top, rows, half: (row) => c.half((row + 0.5) / H) },
    (nx, row, x, y, i, width) => {
      const t = (row + 0.5) / H;
      const dx = x + 0.5 - neckX;
      const vertical = t * 1.1 - 0.45;
      if (tail && row >= rows - Math.round(tail * nx * nx * nx * nx)) return null;
      if (isStrap && t < (recipe.bust ? 0.24 : 0.2)) {
        if (recipe.bust && values.collarStyle === "auto") return null;
        const from = x + 0.5 - c.cx;
        const strap = Math.abs(Math.abs(from) - layout.shoulderW * 0.27) < Math.max(0.9, layout.shoulderW * 0.06);
        if (!strap && (Math.abs(from) > layout.shoulderW * 0.32 || !back)) return null;
      }
      const bias = relief(nx, t);
      if (opening && Math.abs(x + 0.5 - c.fx) < opening) {
        if (insideNeckline(shirtNeck, dx, row)) return null;
        innerLayer.paint(x, y, nx, vertical, -0.12, width / 2);
        return null;
      }
      if (insideNeckline(neck, dx, row)) {
        if ((neck.showsInner || recipe.sleeveFrom) && innerLayer && !insideNeckline(shirtNeck, dx, row))
          innerLayer.paint(x, y, nx, vertical, -0.12, width / 2);
        return null;
      }
      body.paint(x, y, nx, vertical, bias, width / 2);
      return null;
    },
  );
  if (recipe.open && innerLayer && rows < H * 0.8)
    // Below a cropped jacket the shirt goes on into the trousers.
    sweep(c.grid, { cx: c.cx, y: c.top + rows, rows: Math.round(H * 0.8) - rows, half: (row) => torsoHalf(layout, (rows + row + 0.5) / H) + 0.3 }, (nx, row, x, y, i, width) => {
      if (!c.bottoms?.has(x, y)) innerLayer.paint(x, y, nx, 0.05, -0.12, width / 2);
    });
  paintNeckEdge(c, neck, collar, neckX, rows);
  if (recipe.rib && c.at("cuffs")) {
    c.ribRows = Math.max(1, Math.round(H * 0.09));
    ribs(body, rendering, 0, c.grid.width, c.top + rows - c.ribRows, c.ribRows, c.cx);
  }
  paintFolds(c, rows);
  paintSeams(c, rows);
  // The hem lies on the trousers and shades them.
  if (c.bottoms && H >= 10 && (c.bottoms.unlined || !rendering.lightNone)) {
    const depth = rendering.lightNone ? 0 : rendering.contact(1);
    for (let x = 0; x < c.grid.width; x++) {
      let y = c.top + rows - 1;
      while (y > c.top && !body.has(x, y) && c.grid.get(x, y) >= 0) y--;
      if (!body.has(x, y)) continue;
      if (c.bottoms.unlined) c.bottoms.step(x, y + 1, -2);
      for (let k = 1; k <= depth; k++) if (c.bottoms.has(x, y + k) || innerLayer?.has(x, y + k)) darken(c, x, y + k);
    }
  }
}

// One dark step around the opening separates cloth from skin. Knitted and
// jersey necks get a bound edge once there is room for its own line.
function paintNeckEdge(c, neck, collar, neckX, rows) {
  if (c.back || !neck || neck.boat) return;
  const { body } = c;
  const soft = collar === "crew" || collar === "scoop";
  const bound = soft && c.at("collar") > 1 && c.H >= 24 ? c.px(1.8) : 0;
  const wider = bound ? { ...neck, a: neck.a + bound, c: neck.c + bound } : null;
  const reach = Math.ceil(neck.a) + bound + 1;
  for (let row = 0; row < Math.min(rows, Math.ceil(neck.c) + bound + 2); row++)
    for (let x = neckX - reach - 1; x <= neckX + reach; x++) {
      const dx = x + 0.5 - neckX;
      if (insideNeckline(neck, dx, row)) continue;
      const toward = Math.sign(dx);
      if (wider && !insideNeckline(wider, dx, row)) {
        if (insideNeckline(wider, dx - toward, row) || insideNeckline(wider, dx, row - 1)) body.step(x, c.top + row, -1);
      } else if (insideNeckline(neck, dx - toward, row) || insideNeckline(neck, dx, row - 1)) body.step(x, c.top + row, soft ? (bound ? 1 : -1) : -2);
    }
}

// Tension folds: they start at the armpit, at the waist and at a belt or
// waistband, because that is where the cloth is held.
function paintFolds(c, rows) {
  const { body, rendering, H } = c;
  // Knitwear is soft and already has its rows; a small one only keeps the fold
  // at the waist.
  const level = Math.min(c.at("folds"), body.kind === "knit" && H < 44 ? 1 : 2);
  if (!level || body.rigid || rendering.lightNone || H < 11) return;
  const drape = c.at("drape");
  const thick = Math.max(1, Math.round(H / 19));
  const crest = level > 1 && H >= 30;
  const bottom = c.top + rows - 1;
  // A shaped seam runs through the armpit and the waist. A small trunk has no
  // room for the folds beside it.
  const roomy = H >= 30 || !["princess", "panel"].includes(c.recipe.cut) || !c.at("seams");
  const waistT = c.recipe.tucked ? 0.66 : c.ease > 0.5 ? 0.74 : 0.62;
  const waist = c.y(waistT);
  const reach = c.half(waistT);
  const sides = c.profile ? [-c.profile] : [-1, 1];
  for (const side of sides) {
    const at = (distance) => columnAt(c.cx, side * distance);
    const inward = -side;
    fold(body, rendering, at(reach - 0.5), waist, inward, 0.34, reach * 0.5, thick, crest);
    if (level > 1) {
      if (H >= 30) fold(body, rendering, at(reach - 0.5), waist - c.px(3), inward, -0.3, reach * 0.36, thick, false);
      if (H >= 16 && roomy) fold(body, rendering, at(c.arm), c.y(0.24), inward, 0.46, c.arm * 0.5, thick, crest);
    }
    if (drape < 2) {
      if (drape) fold(body, rendering, at(reach * 0.62), bottom - (c.recipe.rib ? c.px(4) : 0), inward * 0.3, -1, c.px(4), thick, false);
      continue;
    }
    // Secondary folds hang between the points of tension: from the armpit to
    // the front of the waist, below the shoulder, and from the waist to the hem.
    const path = (points) => trace(points.map(([share, t]) => [at(share), c.y(t)]));
    const hem = (rows - 1 - (c.recipe.rib ? c.px(4) : c.px(2))) / H;
    crease(body, rendering, path([[c.arm * 0.96, 0.33], [c.arm * 0.74, 0.42], [c.arm * 0.6, waistT - 0.06]]), thick);
    if (H >= 44) crease(body, rendering, path([[c.arm * 0.5, 0.2], [c.arm * 0.62, 0.28], [c.arm * 0.66, 0.36]]), 1);
    if (hem > waistT + 0.16) crease(body, rendering, path([[reach * 0.86, waistT + 0.1], [reach * 0.66, waistT + 0.16], [reach * 0.56, hem]]), thick);
  }
  if ((c.recipe.tucked || c.recipe.hem < 0.8) && level > 1 && !c.recipe.fitted) {
    // Tucked cloth gathers above the waistband.
    const step = c.px(4);
    for (let x = Math.round(c.cx - reach + step * 0.6), i = 0; x < c.cx + reach - 1; x += step, i++)
      fold(body, rendering, x, bottom, (x - c.cx) / Math.max(1, reach) / 3, -1, c.px(i % 2 ? 3 : 5), 1, false);
  }
  if (["gather", "petal", "tier"].includes(c.recipe.skirt?.kind) && H >= 20) {
    // A full skirt is gathered at the waist. The skirt takes these folds up
    // where the trunk ends.
    for (const [k, nx] of gathers(c.layout, c.recipe.skirt.kind, rendering)) {
      const from = c.half(0.76) * nx;
      fold(body, rendering, columnAt(c.cx, from), c.y(0.77), (nx * (c.half(1) - c.half(0.76))) / (0.24 * H), 1, H * (k % 2 ? 0.16 : 0.5), 1, false);
    }
  }
  if (resolvedBelt(c.values) !== "none" && H >= 20) {
    const belt = c.y(0.74);
    for (const [share, up] of [[-0.55, 1], [0.18, 1], [0.62, 1], [-0.3, 0], [0.4, 0]]) {
      const x = c.cx + Math.round(share * reach);
      if (up) fold(body, rendering, x, belt - 1, -share * 0.3, -1, c.px(4), 1, false);
      else if (level > 1) fold(body, rendering, x, belt + c.px(3), share * 0.3, 1, c.px(5), thick, false);
    }
  }
}

// Construction lines, by the cut of the garment.
function paintSeams(c, rows) {
  const { body, rendering, H, recipe } = c;
  const level = c.at("seams");
  if (!level || body.rigid) return;
  const bottom = c.top + rows - 1;
  const neck = c.layout.neckW / 2;
  const edge = (side, distance) => columnAt(c.cx, side * distance);
  const run = (cells, side = 1, steps = 1) => {
    seam(body, cells, steps);
    stitch(body, rendering, cells, side, 0);
  };
  const sides = c.profile ? [-c.profile] : [-1, 1];
  if (recipe.cut === "yoke") {
    if (c.back) {
      const cells = trace([[c.cx - c.arm - 1, c.y(0.24)], [c.cx, c.y(0.21)], [c.cx + c.arm, c.y(0.24)]]);
      seam(body, cells);
      stitch(body, rendering, cells, 0, 1);
      if (level > 1) for (const dx of [-c.px(1.5) - 1, c.px(1.5)]) seam(body, trace([[c.cx + dx, c.y(0.23)], [c.cx + dx, c.y(0.4)]]));
    } else
      for (const side of sides) {
        const cells = trace([[edge(side, neck * 1.5), c.y(0.13)], [edge(side, c.arm + 1), c.y(0.18)]]);
        seam(body, cells);
        stitch(body, rendering, cells, 0, 1);
      }
  }
  if (recipe.open && !c.back && H >= 24)
    // The facing behind the front edges is held by a row of thread.
    for (const side of [-1, 1]) {
      const x = columnAt(c.fx, side * (recipe.open * c.W * 0.5 + 3));
      stitch(body, rendering, trace([[x, c.y(0.3)], [x, bottom]]), 0, 0, true);
    }
  if (recipe.cut === "raglan") for (const side of sides) run(trace([[edge(side, neck * 1.15), c.top + 1], [edge(side, c.arm * 0.92), c.y(0.16)], [edge(side, c.arm + 1), c.y(0.27)]]), -side);
  if (recipe.cut === "princess")
    for (const side of c.profile ? [-c.profile] : [-1, 1])
      run(trace([[edge(side, c.arm + 0.5), c.y(0.24)], [edge(side, c.half(0.45) * 0.56), c.y(0.42)], [edge(side, c.half(0.64) * 0.5), c.y(0.64)], [edge(side, c.half(0.9) * 0.6), bottom]]), -side);
  if (recipe.cut === "panel" && !recipe.mail && !recipe.front.includes("boning")) for (const side of sides) run(trace([[edge(side, c.half(0.3) * 0.62), c.y(0.26)], [edge(side, c.half(0.64) * 0.58), c.y(0.64)], [edge(side, c.half(0.9) * 0.62), bottom]]), -side);
  if (recipe.cut === "drop" || recipe.cut === "raglan" || recipe.cut === "yoke")
    // Side seams, where the arms leave them visible.
    for (const side of sides) run(trace([[edge(side, c.half(0.56) * 0.86), c.y(0.56)], [edge(side, c.half(0.9) * 0.88), bottom]]), -side);
  if (c.back && ["princess", "drop"].includes(recipe.cut)) run(trace([[c.cx - 1, c.y(0.12)], [c.cx - 1, bottom]]), 1);
  if (!recipe.rib && !recipe.skirt && H >= 24) {
    // A turned hem shows one line above the edge.
    const line = [];
    for (let x = 0; x < c.grid.width; x++) {
      let y = bottom;
      while (y > bottom - c.px(4) && !body.has(x, y)) y--;
      if (body.has(x, y)) line.push([x, y - c.px(1.6)]);
    }
    seam(body, line);
    stitch(body, rendering, line, 0, -1);
  }
}

// ---------------------------------------------------------------------------
// Collars
// ---------------------------------------------------------------------------

function paintCollar(c) {
  const { grid, values, layout, cx, top, H, rendering, accent, shirt, back } = c;
  if (values.topStyle === "none" || !c.at("collar")) return;
  const collar = resolvedCollar(values);
  const neckHalf = layout.neckW / 2;
  // Collars that open at the front sit where the neckline is, which is the edge
  // the figure faces when it is seen from the side.
  const mid = cx + Math.round(c.profile * layout.neckW * 0.32);
  const near = c.neckW / 2;
  const narrow = c.profile ? 0.62 : 1;
  const sides = [-1, 1];
  const rise = layout.neckH * 0.7 + layout.headH * 0.05;
  const cloth = () => addLayer(c, { ramp: c.ramp, kind: c.material.kind });
  // A band that stands around the neck. Its lower edge follows the shoulders and
  // dips in front, and the garment below it lies in its shadow.
  const stand = (height, extra, layer) => {
    const up = Math.max(1, Math.round(height));
    const dip = back ? 0 : Math.round(H * 0.045);
    const base = up + Math.max(1, Math.round(layout.slopeRows * 0.4));
    const edge = [];
    const rim = [];
    sweep(grid, { cx, y: top - up, rows: base + dip, half: () => neckHalf + extra }, (nx, row, x, y, i, width) => {
      const last = base + Math.round(dip * (1 - nx * nx)) - 1;
      if (row > last) return;
      if (row === 0) rim.push([x, y]);
      if (row === last) edge.push([x, y]);
      layer.paint(x, y, nx, -0.1, 0, width / 2);
    });
    castShadow(c, edge, 1);
    return { up, rows: base + dip, edge, rim };
  };
  // Dark construction line on whatever is there.
  const line = (cells, ramp) => {
    for (const [x, y] of cells) if (grid.get(x, y) >= 0) c.put(x, y, ramp[RAMP.deep]);
  };
  // Thread along the inside of that line.
  const sewn = (cells, ramp, side) => {
    if (H >= 24 && c.material.kind !== "knit") for (const [x, y] of dashes(rendering, cells)) if (ramp.includes(grid.get(x, y))) c.put(x, y, ramp[Math.min(RAMP.highlight, lean(rendering, side) + 1)]);
  };
  // Two points of a turned-down collar. It wraps around the neck, so it starts a
  // little above the shoulders at both sides.
  const wings = (length, width, ramp) => {
    const up = H >= 20 ? Math.max(1, Math.round(rise * 0.34)) : 1;
    for (const side of sides) {
      const tip = [mid + side * (near * 0.75 + width * 0.7), top + length * 0.78];
      const fold = [mid + side * Math.max(0.5, near * 0.12), top + length * 0.72];
      piece(c, [[mid + side * near * 0.62, top - up], [mid + side * (near + 1), top - up], [mid + side * (near + width), top + length * 0.18], tip, fold], ramp[lean(rendering, side)]);
      const inner = side > 0 ? 1 : 0;
      if (c.small) continue;
      line(trace([[mid + side * (near + width) - inner, top + length * 0.18], [tip[0] - inner, tip[1]], [mid + (side > 0 ? 0 : -1), fold[1]]]), ramp);
      sewn(trace([[mid + side * (near + width - 2) - inner, top + length * 0.18 + 1], [tip[0] - side * 2 - inner, tip[1] - 2], [mid + side * 2 - inner, fold[1] - 2]]), ramp, side);
    }
  };
  switch (collar) {
    case "turtleneck": {
      const layer = cloth();
      const { up, rows, edge } = stand(rise + rendering.unit, 1.2, layer);
      if (rows >= 3) ribs(layer, rendering, cx - Math.ceil(neckHalf) - 2, cx + Math.ceil(neckHalf) + 2, top - up, rows, cx);
      seam(layer, edge);
      break;
    }
    case "high": {
      const layer = cloth();
      const { up, edge, rim } = stand(rise, 1.4, layer);
      if (H >= 20) seam(layer, edge);
      for (const [x, y] of rim) {
        if (c.at("trim")) grid.set(x, y, accent[Math.min(RAMP.base, layer.slot(x, y))]);
        else layer.step(x, y, 1);
      }
      // The band opens in front.
      if (!back && !c.profile && !c.small)
        for (let y = top - up; y < top + Math.round(H * 0.05); y++) {
          grid.set(cx - 1, y, c.ramp[RAMP.deep]);
          if (y < top - up * 0.4) grid.set(cx, y, c.ramp[RAMP.deep]);
        }
      break;
    }
    case "gorget": {
      const layer = addLayer(c, { ramp: c.palette.tones(materialColor(values.topColor, "metal")), kind: "metal" });
      const { up, rows, edge, rim } = stand(rise, 1.8, layer);
      for (const [x, y] of rim) layer.step(x, y, 1);
      if (rows >= 4) for (let x = cx - Math.ceil(neckHalf) - 2; x < cx + neckHalf + 2; x++) layer.step(x, top - up + Math.round(rows * 0.45), -2);
      seam(layer, edge, 2);
      break;
    }
    case "cowl": {
      const layer = addLayer(c, { ramp: accent });
      const up = Math.round(rise * 0.7);
      const down = Math.round(up + H * 0.2);
      const sag = back ? 0 : c.px(3);
      const pitch = Math.max(3, c.px(3.6));
      const edge = [];
      const lit = pitch > 3 && !rendering.flat && !rendering.lightNone;
      sweep(grid, { cx, y: top - up, rows: down + sag, half: (row) => neckHalf + 1.5 + Math.min(row, down) * 0.85 }, (nx, row, x, y, i, width) => {
        // The cloth hangs from shoulder to shoulder, so its folds are arcs.
        const drop = Math.round(row - sag * (1 - nx * nx));
        if (drop > down) return;
        if (drop > down - 1) edge.push([x, y]);
        layer.paint(x, y, nx, -0.15, 0, width / 2);
        if (H < 11 || drop < 1) return;
        const at = patternMod(drop, pitch);
        if (at === 0) layer.step(x, y, -1);
        else if (lit && at === 1 && Math.abs(nx) < 0.8 && layer.slot(x, y) >= RAMP.base) layer.step(x, y, 1);
      });
      castShadow(c, edge, 1);
      break;
    }
    case "hood": {
      // A lowered hood reads as a thick roll behind and beside the neck.
      const layer = cloth();
      const up = Math.round(rise * 0.8);
      const edge = [];
      if (back) {
        // From behind the hood hangs down between the shoulder blades.
        const rows = up + Math.round(H * 0.36);
        const wide = neckHalf + layout.shoulderW * 0.2;
        sweep(grid, { cx, y: top - up, rows, half: (row) => wide * Math.sqrt(clamp(1 - (row / rows) ** 3, 0.04, 1)) }, (nx, row, x, y, i, width) => {
          layer.paint(x, y, nx, (row / rows) * 1.5 - 0.6, 0, width / 2);
          if (row > rows * 0.6 || i === 0 || i === width - 1) edge.push([x, y]);
        });
        castShadow(c, edge, 1);
        if (H < 13) break;
        // The opening is rolled outward at the top; a seam runs down the middle.
        for (let x = cx - Math.round(wide * 0.86); x < cx + wide * 0.86; x++)
          layer.step(x, top - up + Math.round(rows * (0.16 + 0.16 * (1 - ((x + 0.5 - cx) / wide) ** 2))), -2);
        if (c.at("seams")) seam(layer, trace([[cx - 1, top - up + Math.round(rows * 0.36)], [cx - 1, top - up + rows - 2]]));
        if (c.at("folds"))
          for (const side of sides) fold(layer, rendering, cx + side * Math.round(wide * 0.8) - (side > 0 ? 1 : 0), top - up + rows * 0.42, -side, 0.7, wide * 0.6, c.px(1), H >= 24);
        break;
      }
      // Worn down, it frames the neck as a thick roll that meets in a V.
      const rows = up + Math.round(H * 0.17);
      const opening = (row) => near * 0.98 * (1 - smooth((row - up * 0.5) / Math.max(1, rows - up * 0.5)));
      const roll = (row) => neckHalf + layout.shoulderW * 0.13 * Math.sqrt(clamp(1 - ((row / rows - 0.35) / 0.66) ** 2, 0.02, 1));
      sweep(grid, { cx, y: top - up, rows, half: roll }, (nx, row, x, y, i, width) => {
        const dx = Math.abs(x + 0.5 - mid);
        if (dx < opening(row)) {
          if (y >= top) c.body?.step(x, y, -2);
          return;
        }
        layer.paint(x, y, nx, row / rows - 0.6, 0.06, width / 2);
        if (dx < opening(row) + 1) layer.step(x, y, -1);
        if (row === rows - 1 || i === 0 || i === width - 1) edge.push([x, y]);
      });
      castShadow(c, edge, 1);
      if (c.at("folds") > 1 && H >= 20)
        for (const side of sides) fold(layer, rendering, mid + side * (near + layout.shoulderW * 0.07), top - up + rows * 0.42, -side * 0.6, 1, rows * 0.45, 1);
      break;
    }
    case "fur": {
      const layer = addLayer(c, { ramp: shirt });
      const up = Math.round(rise * 0.7);
      const rows = up + Math.round(H * 0.2);
      const edge = [];
      sweep(grid, { cx, y: top - up, rows, half: (row) => neckHalf + layout.shoulderW * 0.13 + c.px(1.6) * furEdge(rendering, row) }, (nx, row, x, y, i, width) => {
        if (!back && row > 0 && Math.abs(x + 0.5 - mid) < near * 0.72 * smooth((row + 1) / Math.max(1, up))) return;
        if (row > rows - 1 - Math.round(c.px(1.4) * (1 - furEdge(rendering, x - cx)))) return;
        layer.paint(x, y, nx, row / rows - 0.6, 0.05, width / 2);
        const slot = layer.slot(x, y);
        layer.step(x, y, furSlot(rendering, slot, x - cx + ORIGIN, row) - slot);
        if (row > rows - 3) edge.push([x, y]);
      });
      castShadow(c, edge, 1);
      break;
    }
    case "shirt": {
      if (!back) {
        wings(Math.max(3, H * 0.21), Math.max(1.2, near * 0.42) * narrow, c.ramp);
        break;
      }
      const layer = cloth();
      seam(layer, stand(rise * 0.4, 0.8, layer).edge);
      break;
    }
    case "open":
      if (!back) wings(Math.max(4, H * 0.38), Math.max(2, near * 0.78) * narrow, c.ramp);
      break;
    case "lapel": {
      if (back) {
        const layer = cloth();
        seam(layer, stand(rise * 0.4, 0.8, layer).edge);
        break;
      }
      wings(Math.max(3, H * 0.19), Math.max(1, near * 0.32) * narrow, shirt);
      const outer = near + Math.max(2, layout.shoulderW * 0.13) * narrow;
      // Lapels run down to the button. On a garment that hangs open they end at
      // its edges instead of crossing the shirt.
      const close = Math.max(0.5, (c.recipe.open || 0) * c.W * 0.5 - 1);
      for (const side of sides) {
        const at = (dx, t) => [mid + side * dx, top + H * t];
        piece(c, [at(near * 0.95, 0.01), at(outer, 0.17), at(outer - 0.5, 0.26), at(close, 0.54), at(Math.max(close, near * 0.6), 0.2)], c.ramp[lean(rendering, side)]);
        if (c.small) continue;
        const inner = side > 0 ? 1 : 0;
        const x = mid + side * outer - inner;
        line(trace([[x, top + H * 0.18], [x, top + H * 0.25], [columnAt(mid, side * (close + 1)), top + H * 0.53]]), c.ramp);
        sewn(trace([[x - side * 2, top + H * 0.23], [columnAt(mid, side * (close + 1)) + (close > 2 ? 0 : side), top + H * 0.5]]), c.ramp, side);
        // The notch between collar and lapel.
        if (H >= 18) line(trace([[x, top + H * 0.17], [x - side * Math.max(2, outer * 0.24), top + H * 0.2]]), c.ramp);
      }
      break;
    }
    case "sailor": {
      const own = values.topStyle === "sailor-uniform";
      const flap = own ? c.palette.tones(values.bottomColor) : accent;
      const stripe = own ? shirt : c.ramp;
      const outer = layout.shoulderW * 0.41;
      const depth = Math.round(H * (back ? 0.38 : 0.26));
      // Larger collars carry two thin stripes instead of a thicker one.
      const lines = H >= 44 && c.at("trim") > 1 ? [1, 3] : [1];
      if (back) {
        const edge = [];
        sweep(grid, { cx, y: top, rows: depth, half: (row) => Math.min(outer, c.half((row + 0.5) / H)) }, (nx, row, x, y, i, width) => {
          if (row === depth - 1 || i === 0 || i === width - 1) edge.push([x, y]);
          const inset = Math.min(depth - 1 - row, i, width - 1 - i);
          const slot = tone(rendering, nx, 0.1, x, y);
          return H >= 11 && lines.includes(inset) && row > layout.slopeRows * 0.6 ? stripe[Math.min(RAMP.base, slot)] : flap[slot];
        });
        castShadow(c, edge, 1);
        break;
      }
      const wide = near + (outer - neckHalf) * narrow;
      for (const side of sides) {
        piece(c, [
          [mid + side * near * 0.9, top - 1],
          [mid + side * wide, top + layout.slopeRows * 0.5],
          [mid + side * wide, top + depth],
          [mid + side * near * 0.9, top + depth * 1.05],
          [mid + side * 0.5, top + H * 0.42],
        ], flap[lean(rendering, side)]);
        if (c.small) continue;
        for (const inset of lines) {
          const x = columnAt(mid, side * (wide - inset));
          // The outer edge usually lies under the arm, which would leave a dot of it.
          const start = c.profile || wide - inset < c.arm ? top + layout.slopeRows * 0.5 + 1 : top + depth - 1 - inset;
          for (const [px, py] of trace([[x, start], [x, top + depth - 1 - inset], [columnAt(mid, side * near * 0.85), top + depth - inset], [columnAt(mid, side * Math.max(1, near * 0.2 - inset)), top + H * 0.36 - inset]]))
            if (flap.includes(grid.get(px, py))) c.put(px, py, stripe[RAMP.base]);
        }
      }
      break;
    }
    case "cross": {
      if (back) {
        stand(rise * 0.5, 1, addLayer(c, { ramp: accent }));
        break;
      }
      const width = Math.max(1, Math.round(layout.shoulderW * 0.075 * (c.profile ? 0.8 : 1)));
      const steps = Math.round(H * 0.52);
      const under = H >= 20 && c.at("seams");
      // Right side first, so the left panel wraps over it.
      for (const side of [1, -1]) {
        const slot = lean(rendering, side);
        for (let i = -1; i <= steps; i++) {
          const x = mid + Math.round(side * lerp(near * 1.05, -near * 0.7, i / steps)) - (side > 0 ? 0 : width);
          for (let k = 0; k < width; k++) c.put(x + k, top + i, accent[slot]);
          const outside = side > 0 ? x + width : x - 1;
          c.body?.step(outside, top + i, -2);
          if (H >= 16 && rendering.contact(1) && !rendering.lightNone) darken(c, outside + side, top + i);
          // The edge of a light under-robe shows along the inside.
          if (under) onto(grid, side > 0 ? x - 1 : x + width, top + i, shirt[Math.min(RAMP.base, slot)]);
        }
      }
      break;
    }
    default:
      break;
  }
}

function paintBelt(c) {
  const style = resolvedBelt(c.values);
  if (style === "none") return;
  // On the smallest figures a thin belt would only be a broken line.
  if (c.H < 6 && style !== "sash") return;
  const leather = c.palette.fixedRamp("leather");
  const strap = (t, rows, ramp, kind) => {
    const layer = addLayer(c, { ramp, kind });
    const cells = girdle(c, t, rows, c.small ? 0 : 1);
    castShadow(c, cells);
    for (const [x, y, nx] of cells) {
      layer.paint(x, y, nx, 0, 0, c.W / 2);
      if (rows > 2 && y === c.y(t) + rows - 1) layer.step(x, y, -1);
    }
    if (kind === "leather" && rows > 4) for (const row of [1, rows - 2]) stitch(layer, c.rendering, cells.filter(([, y]) => y === c.y(t) + row));
    return layer;
  };
  const h = Math.max(1, Math.round(c.H * 0.085));
  const y = c.y(0.74);
  if (style === "sash") {
    const tall = c.H < 6 ? 1 : Math.max(2, h * 2);
    const top = c.y(0.7);
    const layer = strap(0.7, tall, c.accent, "silk");
    const reach = c.half(0.74);
    if (tall >= 4 && c.at("folds")) seam(layer, trace([[c.cx - reach, top + Math.round(tall * 0.4)], [c.cx + reach, top + Math.round(tall * 0.6)]]));
    if (c.back || c.H < 9) return;
    // The knot sits on one side and lets two ends hang.
    const x = c.fx + Math.round(c.W * (c.profile ? -0.24 : 0.24));
    for (const [dx, long] of [[h, 0.16], [0, 0.24]])
      band(c, x + dx, top + tall - 1, h, Math.round(c.H * long), (nx, row, px) => c.accent[dx ? RAMP.shadow : across(c.rendering, px - x, h)]);
    c.grid.rect(x - 1, top, h + 2, tall, c.accent[RAMP.base]);
    if (tall > 2) c.grid.rect(x - 1, top + tall - 1, h + 2, 1, c.accent[RAMP.deep]);
    return;
  }
  if (style === "chain") {
    // Long links alternate with upright ones, and the chain hangs in a curve.
    const reach = Math.round(c.half(0.78));
    const link = c.H >= 48 ? 5 : 3;
    const heavy = link > 3;
    for (let i = -reach; i < reach; i++) {
      const at = patternMod(i, link + 1);
      const row = y + Math.round((1 - (i / reach) ** 2) * c.H * 0.08);
      if (c.H >= 16 && c.rendering.contact(1) && !c.rendering.lightNone) darken(c, c.cx + i, row + (heavy ? 2 : 1));
      c.grid.set(c.cx + i, row, c.accent[at === link ? RAMP.shadow : RAMP.light]);
      if (heavy && at !== link) c.grid.set(c.cx + i, row + 1, c.accent[at === 0 || at === link - 1 ? RAMP.base : RAMP.deep]);
    }
    return;
  }
  const belts = style === "double" ? [0.74, 0.88] : [0.74];
  for (const t of belts) strap(t, h, leather, "leather");
  if (c.back) {
    // Loops hold it, on the trousers or on the longer garment it is worn over.
    const under = c.bottoms && !c.body?.covers(c.cx, y + h) ? c.bottoms : c.body || c.bottoms;
    if (c.H >= 24 && c.at("seams")) for (const share of [-0.3, 0, 0.3]) c.grid.rect(c.cx + Math.round(share * c.W) - 1, y - 1, c.px(1.6), h + 2, under.ramp[RAMP.shadow]);
    return;
  }
  if (c.H < 9) return;
  if (h < 2) {
    // One row of belt has room for the glint of a buckle, not for its frame.
    c.grid.rect(c.fx - 1, y, 2, 1, c.accent[RAMP.light]);
    return;
  }
  const wide = Math.max(2, Math.round(h * 1.2));
  const rim = h > 3 ? 1 : 0;
  for (const t of belts) {
    const top = c.y(t);
    c.grid.rect(c.fx - wide, top - rim, wide * 2, h + rim * 2, c.accent[RAMP.light]);
    if (h > 2) c.grid.rect(c.fx - wide + 1, top + 1 - rim, wide * 2 - 2, h - 2 + rim * 2, leather[RAMP.deep]);
    if (rim) c.grid.rect(c.fx, top + Math.floor(h / 2), wide, 1, c.accent[RAMP.base]);
  }
  // Holes towards the loose end.
  if (c.at("stitching") && h > 3) for (let i = 1; i <= 3; i++) onto(c.grid, c.fx + wide + i * 5, y + Math.floor(h / 2), leather[RAMP.outline]), onto(c.grid, c.fx + wide + i * 5 + 1, y + Math.floor(h / 2), leather[RAMP.outline]);
}

function paintChestArmor(c) {
  const kind = c.values.chestArmor;
  if (!kind || kind === "none") return;
  const metal = c.palette.tones(materialColor(c.values.topColor, "metal"));
  if (kind === "robe-trim") {
    // Two borders that run from the neck to the hem.
    if (c.back) return;
    const wide = c.px(1.6);
    for (const side of [-1, 1]) {
      const cells = [];
      for (let y = c.y(0.02); y < c.y(1) + 1; y++) {
        const x = Math.round(lerp(c.neckW * 0.6, c.W * 0.15, smooth(((y - c.top) / c.H) * 1.6)));
        for (let k = 0; k < wide; k++) cells.push([side < 0 ? c.fx - x - wide + k : c.fx + x + k, y, k]);
      }
      castShadow(c, cells);
      for (const [x, y, k] of cells) onto(c.grid, x, y, c.accent[wide < 2 ? Math.max(RAMP.base, lean(c.rendering, side)) : across(c.rendering, k, wide)]);
    }
    return;
  }
  const scale = kind === "scale";
  const y0 = c.y(0.12);
  const rows = c.y(0.6) - y0;
  const half = (row) => {
    const t = row / c.H;
    return torsoHalf(c.layout, Math.max(0.12 + t, 0.2)) * 0.86 * (t > 0.36 ? 1 - (t - 0.36) * 1.4 : 1);
  };
  const layer = addLayer(c, { ramp: metal, kind: scale ? "fabric" : "metal" });
  const cells = [];
  sweep(c.grid, { cx: c.cx, y: y0, rows, half }, (nx, row, x, y, i, width) => {
    cells.push([x, y, nx, row, i, width]);
  });
  castShadow(c, cells, 1.5);
  const shaded = !c.rendering.flat && !c.rendering.lightNone;
  // Scales are rounded plates in staggered rows, each lit along its upper edge.
  const w = c.H >= 48 ? 7 : c.H >= 28 ? 5 : 4;
  const h = c.H >= 48 ? 6 : c.H >= 28 ? 4 : 3;
  for (const [x, y, nx, row, i, width] of cells) {
    if (row === 0 || i === 0 || i === width - 1) {
      c.grid.set(x, y, c.accent[row === 0 ? RAMP.base : Math.min(RAMP.base, lean(c.rendering, i ? 1 : -1))]);
      continue;
    }
    layer.paint(x, y, nx, scale ? 0 : (row / rows) * 1.2 - 0.5, 0, width / 2);
    if (!scale) continue;
    const line = Math.floor((row - 1) / h);
    const v = patternMod(row - 1, h);
    const u = patternMod(x - c.cx + (line & 1 ? w >> 1 : 0), w);
    const rim = u === 0 ? v < h - 1 : v === h - 1 || (w > 4 && v === h - 2 && (u === 1 || u === w - 1));
    if (rim) layer.step(x, y, -2);
    else if (shaded && v === 0 && c.H >= 16 && layer.slot(x, y) >= RAMP.base) layer.step(x, y, 1);
  }
  if (scale) return;
  if (!c.back) {
    // The middle ridge, lit on the side that faces the light.
    const right = c.rendering.lx > 0;
    for (let y = y0 + 1; y < y0 + rows - 1; y++) {
      layer.step(c.fx - (right ? 1 : 0), y, -2);
      if (shaded && c.H >= 14) layer.step(c.fx - (right ? 0 : 1), y, 1);
    }
  }
  if (c.H < 14) return;
  const chest = Math.round(half(rows * 0.72) * 0.86);
  if (c.at("gearRelief")) {
    // An engraved line follows the rim.
    const inset = 1 + 2 * c.u;
    seam(layer, cells.filter(([, , , row, i, width]) => Math.min(row, i, width - 1 - i) === inset && row < rows - 1));
  }
  for (const side of [-1, 1]) {
    const under = Array.from({ length: chest + 1 }, (_, i) => [side < 0 ? c.cx - 1 - i : c.cx + i, y0 + Math.round(rows * (0.7 + 0.1 * bump(i / chest, 0.55, 0.4)))]);
    seam(layer, under, 2);
    chase(layer, c.rendering, under, 0);
  }
  if (!c.profile) motif(layer, c.rendering, c.grid, c.recipe.motif, c.back ? c.cx : c.fx, c.y(0.38), c.accent);
  if (c.at("gearFittings") > 1 && !c.profile)
    for (const side of [-1, 1]) for (const t of [0.14, 0.5]) button(c, c.cx + side * Math.round(half(rows * t) * 0.8), y0 + Math.round(rows * t));
}

function paintOuterTorso(c) {
  const coat = OUTER_COATS[c.values.outerwear];
  if (!coat) return;
  const { rendering, H, back } = c;
  const ease = coat.ease + (FIT[c.values.fit] ?? 0.12) * 0.5;
  const opening = coat.open * c.W;
  const rows = Math.round(H * coat.hem) + (coat.hem >= 1 ? 2 : 0);
  const layer = addLayer(c, { ramp: c.palette.tones(c.values.outerColor), kind: coat.material });
  c.outer = layer;
  const half = (t) => garmentHalf(c.layout, t, ease) + 0.8;
  const facing = coat.collar === "band" ? c.px(1.8) : 0;
  const edges = [];
  const cells = [];
  sweep(c.grid, { cx: c.cx, y: c.top, rows, half: (row) => half((row + 0.5) / H) }, (nx, row, x, y, i, width) => {
    const from = x + 0.5 - c.fx;
    const t = row / H;
    const gap = Math.min(opening, c.neckW * 0.5 + t * opening);
    if (!back && Math.abs(from) < gap) return;
    const inset = back ? 99 : Math.floor(Math.abs(from) - gap);
    cells.push([x, y, nx, t, width, inset]);
    if (!inset) edges.push([x, y, from < 0 ? 1 : -1]);
  });
  // The open front stands away from the body and shades what it covers.
  const depth = H < 14 || rendering.lightNone ? 0 : rendering.contact(1);
  for (const [x, y, inward] of edges) for (let k = 1; k <= (inward * rendering.lx < 0 ? depth + 1 : depth); k++) darken(c, x + inward * k, y);
  for (const [x, y, nx, t, width, inset] of cells) {
    if (inset < facing) c.grid.set(x, y, c.accent[tone(rendering, nx, 0, x, y)]);
    else {
      layer.paint(x, y, nx, t - 0.4, 0, width / 2);
      if (inset === facing) layer.step(x, y, facing ? -1 : -2);
    }
  }
  if (!facing && H >= 24) {
    // Thread along the front edges and the hem.
    for (const side of back ? [] : [-1, 1]) stitch(layer, rendering, edges.filter(([, , inward]) => inward === -side), side * 2, 0, true);
    const hem = [];
    for (let x = 0; x < c.grid.width; x++) if (layer.has(x, c.top + rows - 1)) hem.push([x, c.top + rows - 1]);
    if (!coat.skirt) stitch(layer, rendering, hem, 0, -c.px(1.6), true);
  }
  if (c.at("folds") && H >= 14) {
    const thick = Math.max(1, Math.round(H / 19));
    const reach = half(0.6);
    for (const side of flanks(c)) {
      fold(layer, rendering, sideX(c, side, c.arm), c.y(0.24), -side * 0.5, 1, H * 0.3, thick, H >= 22);
      if (c.at("folds") > 1) fold(layer, rendering, sideX(c, side, reach - 0.5), c.y(0.62), -side, 0.4, reach * 0.42, thick, H >= 22);
      if (c.at("drape")) fold(layer, rendering, sideX(c, side, reach * 0.7), c.top + rows - 1, -side * 0.2, -1, H * 0.26, thick, true);
    }
  }
  if (c.at("seams")) {
    if (back) seam(layer, trace([[c.cx - 1, c.y(0.08)], [c.cx - 1, c.top + rows - 1]]));
    for (const side of flanks(c)) {
      if (coat.collar === "wing" || back) {
        const yoke = trace([[sideX(c, side, c.neckW * 0.7), c.y(0.17)], [sideX(c, side, c.arm + 1), c.y(0.21)]]);
        seam(layer, yoke);
        stitch(layer, rendering, yoke, 0, 1);
      }
      if (c.at("pockets") > 1 && !back && !facing) seam(layer, trace([[sideX(c, side, half(0.66) * 0.62), c.y(0.64)], [sideX(c, side, half(0.8) * 0.8), c.y(0.76)]]), 2);
    }
  }
  if (back || facing || H < 9) return;
  const lapel = coat.collar === "lapel";
  const base = c.neckW * 0.5;
  const reach = base + c.layout.shoulderW * (lapel ? 0.2 : 0.15) * (c.profile ? 0.62 : 1);
  const long = H * (lapel ? 0.44 : 0.28);
  for (const side of [-1, 1]) {
    piece(c, [[c.fx + side * base * 0.8, c.top - 1], [c.fx + side * reach, c.top + long * 0.36], [c.fx + side * (base + 1), c.top + long]], layer.ramp[Math.min(RAMP.highlight, lean(rendering, side) + 1)]);
    if (H < 14) continue;
    const inner = side > 0 ? 1 : 0;
    for (const [x, y] of trace([[c.fx + side * reach - inner, c.top + long * 0.36], [c.fx + side * (base + 1) - inner, c.top + long]])) onto(c.grid, x, y, layer.ramp[RAMP.deep]);
  }
}

function paintNeckwear(c) {
  if (c.values.scarf !== "neckerchief" || c.back) return;
  const ramp = c.palette.tones(c.values.scarfColor);
  const w = Math.max(2, Math.round(c.neckW * 0.62));
  const sailor = resolvedCollar(c.values) === "sailor";
  const y = c.y(sailor ? 0.32 : 0.1);
  const x = c.cx + Math.round(c.profile * c.layout.neckW * 0.4);
  if (!sailor) piece(c, [[x - w * 1.25, c.top - 1], [x + w * 1.25, c.top - 1], [x + 0.5, y + w * 0.9]], (nx) => ramp[lean(c.rendering, nx < 0 ? -1 : 1)]);
  const knot = Math.max(1, Math.round(w * 0.3));
  for (const side of [-1, 1])
    piece(c, [[x, y + knot], [x + side * w * 0.95, y + w * 1.5], [x + side * w * 0.2, y + w * 1.75]], ramp[Math.min(RAMP.base, lean(c.rendering, side, 0.1))]);
  c.grid.rect(x - knot, y, knot * 2, knot + 1, ramp[RAMP.light]);
  if (!c.small) c.grid.rect(x - knot, y + knot, knot * 2, 1, ramp[RAMP.deep]);
}

// Emblems and embroidered edges only recolour cloth that is still visible, so
// they never cover a seam, a fold line or a button.
const CHEST_BADGE = { blazer: 0.36, jacket: 0.36, tracksuit: 0.5, vest: 0.36, coat: 0.36, tunic: 0.5 };

const CHEST_EMBLEM = { tabard: 0.36, armor: 0.39, hoodie: 0.45, robe: 0.62 };

function paintTorsoDecoration(c) {
  const { body, rendering, recipe, H } = c;
  if (!body || H < 16) return;
  if (!c.profile && !["plate", "scale"].includes(c.values.chestArmor)) {
    const middle = CHEST_EMBLEM[c.values.topStyle];
    const badge = CHEST_BADGE[c.values.topStyle];
    if (c.back) motif(body, rendering, c.grid, recipe.motif, c.cx, c.y(0.4), c.accent);
    else if (middle) motif(body, rendering, c.grid, recipe.motif, c.fx, c.y(middle), c.accent);
    else if (badge) {
      // Between the opening of the front and the arm there is less room.
      const gap = (recipe.open || 0) * c.W * 0.5;
      motif(body, rendering, c.grid, recipe.motif, c.cx - Math.round(gap ? (gap + c.arm) / 2 : c.arm * 0.62), c.y(badge), c.accent, c.at("motifs") - (c.u > 1 ? 0 : 1) - (gap ? 2 : 0));
    }
    else if (c.values.topStyle === "military" && c.at("motifs")) {
      // Two rows of service ribbons.
      const w = 3 * c.u;
      const inks = [c.accent, c.shirt, c.palette.tones(c.values.bottomColor)];
      for (let row = 0; row < 2; row++) for (let i = 0; i < 3 - row; i++) ontoRect(c.grid, c.fx + Math.round(c.arm * 0.3) + i * w, c.y(0.24) + row * (c.u + 1), w, c.u, inks[(i + row) % 3][RAMP.base]);
    }
  }
  // Garments with a skirt carry the border on its hem, those with a ribbed
  // band above it.
  if (!recipe.border || recipe.skirt || body.rigid) return;
  const bottom = c.top + c.hemRow - 1 - (c.ribRows ? c.ribRows + 1 : 0);
  const last = [];
  for (let x = 0; x < c.grid.width; x++) {
    let y = bottom;
    while (y > bottom - H * 0.2 && !body.has(x, y)) y--;
    last[x] = y;
  }
  // Where the trunk draws in towards the hem, its outer columns end higher up.
  // Thread would climb the side there and fall apart.
  let from = 0;
  let to = c.grid.width;
  const steep = (x, inner) => Math.abs(last[x] - last[inner]) > 1;
  for (let x = 0, left = c.grid.width; x < Math.min(left + 8, c.cx); x++) {
    if (left > x && body.has(x, last[x])) left = x;
    if (steep(x, x + 1)) from = x + 1;
  }
  for (let x = to - 1, right = 0; x > Math.max(right - 8, c.cx); x--) {
    if (right < x && body.has(x, last[x])) right = x;
    if (steep(x, x - 1)) to = x;
  }
  // The same holds for a single column beside an open front.
  const alone = (x) => [x - 1, x + 1].every((n) => !body.has(n, last[n]) || steep(x, n));
  border(body, rendering, c.grid, recipe.border, { from, to, edge: (x) => (alone(x) ? -99 : last[x]), ramp: c.accent, shirt: c.shirt, center: c.cx });
}

// Tells the skirt which of its cells lie under a longer top, a coat, a belt or a
// pouch. `dx` counts from the middle of the figure, `dy` from the hip line.
function wornOverSkirt(c, added) {
  const recipe = c.recipe;
  const hangs = recipe.hem >= 0.86 && Boolean(recipe.over || recipe.skirt || FIT_HEM[c.values.fit]);
  const layers = [hangs && c.body, hangs && !recipe.open && c.inner, c.outer].filter(Boolean);
  return (dx, dy) => {
    const x = c.cx + dx;
    const y = c.top + c.H + dy;
    return c.grid.inside(x, y) && (added[y * c.grid.width + x] > 0 || layers.some((layer) => layer.covers(x, y)));
  };
}

export function paintTorsoClothing(grid, layout, frame, values, palette, rendering) {
  const c = torsoContext(grid, layout, frame, values, palette, rendering);
  const skirted = Boolean(BOTTOM_SKIRTS[values.bottomStyle]);
  const added = skirted ? new Uint8Array(grid.pixels.length) : null;
  // Runs a painter and notes the cells it takes. It draws once more on an empty
  // grid for that, because on the garment a belt may have the colour of the cloth.
  const noted = (paint) => {
    paint(c);
    if (!skirted) return;
    const empty = new Grid(grid.width, grid.height, -1);
    const put = (x, y, color) => (!c.profile || grid.get(x, y) >= 0) && color >= 0 && empty.set(x, y, color);
    paint({ ...c, grid: empty, put, layers: [], shaded: new Int16Array(empty.pixels) });
    empty.pixels.forEach((color, cell) => {
      if (color >= 0) added[cell] = 1;
    });
  };
  paintBottomsOnTorso(c);
  if (c.recipe.bust) {
    // The corset sits over a soft off-shoulder blouse.
    const blouse = addLayer(c, { ramp: c.shirt });
    const y = c.y(0.17);
    sweep(grid, { cx: c.cx, y, rows: Math.round(c.H * 0.24), half: (row) => garmentHalf(layout, 0.2 + row / c.H, 0.1) }, (nx, row, x, py, i, width) => {
      blouse.paint(x, py, nx, row ? 0 : -0.8, 0, width / 2);
    });
    // Gathers run down from the elastic edge.
    if (c.at("folds") && c.H >= 16)
      for (let i = -3; i <= 3; i++) fold(blouse, rendering, c.cx + Math.round((i + 0.5) * c.half(0.2) * 0.26), y + 1, 0, 1, c.px(i % 2 ? 4 : 2.6));
  }
  paintBodice(c);
  const paintFront = (over) => {
    for (const detail of c.recipe.front)
      if (OVER_COLLAR.has(detail) === over && (!c.back || BACK_VISIBLE.has(detail))) detail === "pouches" ? noted(FRONT.pouches) : FRONT[detail]?.(c);
  };
  paintFront(false);
  if (c.recipe.sleeveFrom === "shirt" && !c.recipe.bust)
    for (const side of c.profile ? [] : [-1, 1]) {
      // Armholes: the shirt shows outside the vest at the shoulder.
      const reach = Math.round(c.half(0.16));
      for (let y = c.y(0.04); y < c.y(0.4); y++) onto(grid, side < 0 ? c.cx - reach : c.cx + reach - 1, y, c.shirt[Math.min(RAMP.base, lean(rendering, side))]);
    }
  paintCollar(c);
  paintFront(true);
  paintTorsoDecoration(c);
  paintChestArmor(c);
  noted(paintBelt);
  paintOuterTorso(c);
  paintNeckwear(c);
  return skirted ? wornOverSkirt(c, added) : null;
}
