// Cloth as a surface: prints, materials, layers with their light, folds, seams,
// borders and the contour of a finished part.
import { RAMP } from "../../character-engine/palette.js";
import { finishOutline, hash2, materialTone, shift, tone } from "../../character-engine/shading.js";
import { luminance } from "../core/color.js";
import { clamp, gem, polygon } from "./draw.js";

// ---------------------------------------------------------------------------
// Prints
// ---------------------------------------------------------------------------

export const patternMod = (value, size) => ((value % size) + size) % size;

// Small motifs, drawn as pixel maps: L light, A plain, S shaded, d a dent in the
// cloth. The larger set belongs to canvases where one design pixel is two wide.
const PRINTS = {
  dots: [["AA", "AA"], [".AA.", "ALAA", "AAAA", ".SS."]],
  stars: [["..A..", "AAAAA", ".AAA.", ".A.A."], ["..A..", "..A..", "ALLAA", ".AAA.", ".A.S."]],
  floral: [[".A..", "A.A.", ".A.d", "..d."], ["..A...", ".AAA..", "AALAA.", ".AAA.d", "..Add.", "...d.."]],
};

const PRINT_CELLS = { dots: [[6, 5], [10, 8]], stars: [[9, 7], [12, 9]], floral: [[8, 7], [13, 11]] };

const PRINT_TONES = { L: "accent-light", A: "accent", S: "accent-dark", d: "shade" };

// Prints scale with the artwork, so they stay legible instead of turning to noise.
export function patternAt(pattern, x, y, unit = 1) {
  const mod = patternMod;
  const large = unit > 1;
  switch (pattern) {
    case "stripes": {
      const row = mod(y, large ? 10 : 5);
      if (large && row === 6) return "accent-dark";
      return row < (large ? 3 : 2) ? "accent" : null;
    }
    case "plaid": {
      const period = large ? 14 : 7;
      const a = mod(x, period);
      const b = mod(y, period);
      const wide = large ? 2 : 1;
      if (a < wide && b < wide) return large ? "accent-dark" : "accent";
      if (a < wide || b < wide) return "accent";
      const middle = Math.floor(period / 2);
      if (large && (a === middle + 3 || b === middle + 3)) return "accent-dark";
      return a === middle || b === middle ? "shade" : null;
    }
    case "checks": {
      const size = large ? 5 : 3;
      const a = mod(Math.floor(x / size), 2);
      const b = mod(Math.floor(y / size), 2);
      if (!large) return a === b ? "accent" : null;
      // Woven checks have a third tone where only one of the threads is dyed.
      return a && b ? "accent" : a || b ? "shade" : null;
    }
    case "dots":
    case "stars":
    case "floral": {
      const map = PRINTS[pattern][large ? 1 : 0];
      const [w, h] = PRINT_CELLS[pattern][large ? 1 : 0];
      const row = Math.floor(y / h);
      const mark = map[mod(y, h)]?.[mod(x + (row & 1 ? w >> 1 : 0) + (map[0].length >> 1), w)];
      return PRINT_TONES[mark] || null;
    }
    default:
      return null;
  }
}

// Marks of a few pixels. They take the shade of the form and not the texture or
// a crease in it, which would leave them in pieces.
const FINE_PRINTS = new Set(["plaid", "dots", "stars", "floral"]);

function printed(print, slot, fine, ramp, accent, pattern) {
  if (print === "shade") return ramp[Math.max(RAMP.deep, slot - 1)];
  const offset = print === "accent-light" ? 1 : print === "accent-dark" ? -1 : 0;
  return accent[clamp((FINE_PRINTS.has(pattern) ? fine : slot) + offset, RAMP.deep, RAMP.highlight)];
}

// ---------------------------------------------------------------------------
// Cloth layers
// ---------------------------------------------------------------------------

// Textures are looked up in coordinates that start far above zero, because some
// of them use a plain remainder. The offset is a multiple of every period.
export const ORIGIN = 960;

// These keep their shape. They get plates and edges instead of folds.
const RIGID = new Set(["metal", "iron", "gold", "ice", "glass", "wood", "stone"]);

// Weave, grain and sheen of the soft materials; the shading module draws the
// others. The marks sit where the light turns, as dashes that grow out of the
// neighbouring shade, so they describe the surface without dotting it.
function surface(kind, r, slot, nx, ny, u, v, bias, reach) {
  if (!r.texture || r.flat || r.lightNone) return slot;
  const push = Math.abs(r.lx) / Math.max(3, reach);
  // The finest drawings add the light that is thrown back at the far edge,
  // where the shadow is wide enough to stay one.
  const rimmed = (shade) => {
    const soft = shade(0);
    if (!r.weave || soft > RAMP.shadow || !r.lx) return soft;
    const rim = (1 + nx * Math.sign(r.lx)) * reach < 1.2 * r.unit;
    return rim && shade(2 * r.unit) <= RAMP.shadow ? soft + 1 : soft;
  };
  switch (kind) {
    case "fabric": {
      // Soft cloth has no straight edge between light and shade: the line
      // wanders with the drape.
      if (reach < 4) return slot;
      const period = Math.max(9, r.figure / 6.5);
      const drift = Math.sin((v / period) * Math.PI * 2) + 0.6 * Math.sin((v / period) * Math.PI * 3.4 + 1);
      return rimmed((offset) => tone(r, nx, ny, 0, 0, bias + push * (drift * (r.texture > 1 ? 0.9 : 0.5) + offset)));
    }
    case "leather": {
      // Grain breaks the edges of light and shadow in chunks, and a few short
      // creases cross the plain areas.
      const chunk = hash2(v >> 1, 3) - 0.5;
      const worn = r.texture > 1 ? materialTone("leather", r, nx, ny, 0, 0, bias + push * chunk * 3) : slot;
      const size = Math.max(6, Math.round(r.figure / 15));
      const a = u % size;
      const b = v % size;
      const crease = r.texture > 1 && reach >= 6 && a < 4 && b === (a >> 1) + 1 && hash2(Math.floor(u / size), Math.floor(v / size), 5) > (r.weave ? 0.42 : 0.6);
      return crease && worn === RAMP.base ? RAMP.shadow : worn;
    }
    case "silk": {
      const wave = Math.sin(((v + u * 0.7) * 12) / Math.max(30, r.figure)) * (r.weave ? 0.2 : 0.13);
      return rimmed((offset) => materialTone("silk", r, nx, ny, 0, 0, bias + wave + push * offset));
    }
    default:
      return materialTone(kind, r, nx, ny, u, v, bias);
  }
}

// One garment on one part. It remembers the plain shade of every pixel, without
// print or texture. Folds and seams step from that shade, so a stitch is never
// mistaken for a crease, and contact shadows step from what is visible. Pixels
// that something else has painted over since are left alone.
export function clothLayer(grid, rendering, { ramp, kind = "fabric", accent = null, pattern = "none", cx = 0, top = 0 }) {
  const size = grid.width * grid.height;
  const form = new Int8Array(size).fill(-1);
  const seen = new Int8Array(size);
  const last = new Int16Array(size).fill(-1);
  const inked = Boolean(accent && pattern && pattern !== "none");
  const ink = inked ? new Uint8Array(size) : null;
  let trim = null;
  let first = size;
  let final = -1;
  const plain = rendering.texture || rendering.weave ? { ...rendering, texture: 0, weave: 0 } : rendering;
  // A strict palette may offer no shade below the base. The main seams then
  // take the outline colour, or the garment would have no lines at all.
  const unlined = ramp[RAMP.deep] === ramp[RAMP.base];
  const print = inked ? (x, y) => patternAt(pattern, x - cx, y - top, rendering.unit) : () => null;
  const cellOf = (x, y) => (x < 0 || y < 0 || x >= grid.width || y >= grid.height ? -1 : y * grid.width + x);
  const dye = (cell, x, y, slot, fine = slot) => {
    const mark = print(x, y);
    const color = mark ? printed(mark, slot, fine, ramp, accent, pattern) : ramp[slot];
    if (inked) ink[cell] = mark && mark !== "shade" ? 1 : 0;
    seen[cell] = slot;
    last[cell] = color;
    grid.pixels[cell] = color;
    if (cell < first) first = cell;
    if (cell > final) final = cell;
  };
  const own = (cell) => cell >= 0 && last[cell] >= 0 && grid.pixels[cell] === last[cell];
  // Small palettes merge neighbouring shades, so this goes on to the next one
  // that can be seen.
  const darker = (slot, steps) => {
    let next = Math.max(Math.min(slot, RAMP.deep), slot - steps);
    while (next > RAMP.deep && ramp[next] === ramp[slot]) next--;
    return next;
  };
  const layer = {
    ramp,
    kind,
    unlined,
    rigid: RIGID.has(kind),
    // Shade from the surface normal, then print and texture.
    paint(x, y, nx, ny, bias = 0, reach = 8) {
      const cell = cellOf(x, y);
      if (cell < 0) return;
      const u = x - cx + ORIGIN;
      const v = y - top + ORIGIN;
      const slot = materialTone(kind, plain, nx, ny, u, v, bias);
      form[cell] = slot;
      dye(cell, x, y, surface(kind, rendering, slot, nx, ny, u, v, bias, reach), slot);
    },
    // A fixed shade that still belongs to the garment.
    fill(x, y, slot) {
      const cell = cellOf(x, y);
      if (cell < 0) return;
      form[cell] = slot;
      dye(cell, x, y, slot);
    },
    has: (x, y) => own(cellOf(Math.floor(x), Math.floor(y))),
    owns: own,
    // Also true below buttons, pockets and whatever else was put on it since.
    covers(x, y) {
      const cell = cellOf(x, y);
      return cell >= 0 && form[cell] >= 0;
    },
    slot(x, y) {
      const cell = cellOf(Math.floor(x), Math.floor(y));
      return own(cell) ? form[cell] : -1;
    },
    step(x, y, steps) {
      x = Math.floor(x);
      y = Math.floor(y);
      const cell = cellOf(x, y);
      if (!own(cell)) return;
      if (unlined && steps < -1) dye(cell, x, y, RAMP.outline);
      else dye(cell, x, y, clamp(form[cell] + steps, RAMP.deep, RAMP.highlight), Math.abs(steps) > 1 ? undefined : form[cell]);
    },
    // Another colour in the light of this garment, for trims along an edge.
    paintOver(x, y, other, steps = 0) {
      const cell = cellOf(Math.floor(x), Math.floor(y));
      if (!own(cell)) return;
      trim ||= new Int16Array(size).fill(-1);
      grid.pixels[cell] = trim[cell] = other[clamp(form[cell] + steps, RAMP.deep, RAMP.highlight)];
    },
    shade(x, y, steps = 1) {
      const cell = cellOf(x, y);
      if (!own(cell)) return false;
      dye(cell, x, y, darker(seen[cell], steps), darker(form[cell], steps));
      return true;
    },
    // Folds, prints, trims and texture cut by an edge or by something on top
    // leave single pixels behind. Those return to the shade around them.
    tidy() {
      const { width, height, pixels, accents } = grid;
      const sewn = (cell) => trim !== null && trim[cell] >= 0 && pixels[cell] === trim[cell];
      for (let cell = first; cell <= final; cell++) {
        const color = pixels[cell];
        if (color < 0 || color === pixels[cell + 1] || color === pixels[cell - 1] || color === pixels[cell + width] || color === pixels[cell - width]) continue;
        const edging = sewn(cell);
        if (!(edging || own(cell)) || accents?.has(cell)) continue;
        const x = cell % width;
        const y = (cell - x) / width;
        const plain = ramp[form[cell]];
        let lone = true;
        let near = -1;
        let other = -1;
        let thread = -1;
        let same = false;
        for (let dy = -1; dy <= 1 && lone; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if ((!dx && !dy) || x + dx < 0 || y + dy < 0 || x + dx >= width || y + dy >= height) continue;
            const next = cell + dy * width + dx;
            if (pixels[next] === color) {
              lone = false;
              break;
            }
            const beside = !dx || !dy;
            if (edging && sewn(next) && (thread < 0 || beside)) thread = next;
            if (pixels[next] >= 0 && (other < 0 || beside)) other = next;
            if (!own(next)) continue;
            // The light heart of a printed star belongs to the star.
            if (inked && ink[cell] && ink[next]) {
              lone = false;
              break;
            }
            if (pixels[next] === plain) same = true;
            if (near < 0 || beside) near = next;
          }
        if (!lone) continue;
        if (thread >= 0) pixels[cell] = trim[cell] = trim[thread];
        else if (same || near >= 0) {
          seen[cell] = same ? form[cell] : seen[near];
          pixels[cell] = last[cell] = same ? plain : last[near];
        } else if (other >= 0) pixels[cell] = pixels[other];
      }
    },
  };
  (grid.cloth ||= []).push(layer);
  return layer;
}

// The contour takes the colour of what it borders. Where a narrow trim or cuff
// meets the edge that leaves single specks in the line; they take the colour of
// the line beside them. `soft` cells use the deep shade of their neighbour.
function refineLine(grid, before, palette, soft) {
  const { width, height, pixels } = grid;
  const source = pixels.slice();
  for (let cell = 0; cell < source.length; cell++) {
    const own = source[cell];
    if (own < 0 || before[cell] >= 0) continue;
    const x = cell % width;
    const y = (cell - x) / width;
    let alone = own !== source[cell + 1] && own !== source[cell - 1] && own !== source[cell + width] && own !== source[cell - width];
    if (alone) {
      const votes = new Map();
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const next = cell + dy * width + dx;
          if ((!dx && !dy) || x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height || source[next] < 0) continue;
          if (source[next] === own) alone = false;
          if (before[next] < 0) votes.set(source[next], (votes.get(source[next]) || 0) + 1);
        }
      if (alone && votes.size) {
        let best = own;
        for (const [color, count] of votes) if (count > (votes.get(best) || 0)) best = color;
        source[cell] = pixels[cell] = best;
      }
    }
    if (soft?.(x, y)) {
      const inner = [cell - 1, cell + 1, cell - width, cell + width].find((next) => before[next] >= 0);
      if (inner !== undefined) pixels[cell] = palette.outlineOf(before[inner], true);
    }
  }
}

// Fills the cells where two edges only touch at a corner. Between two parts of a
// small figure the background would shine through there.
function closeCorners(grid, near, rounds) {
  const { width, height, pixels } = grid;
  for (let round = 0; round < rounds; round++) {
    const filled = [];
    for (let y = 1; y < height - 1; y++)
      for (let x = 1; x < width - 1; x++) {
        const cell = y * width + x;
        if (pixels[cell] >= 0) continue;
        const beside = Math.max(pixels[cell - 1], pixels[cell + 1]);
        if (beside >= 0 && (pixels[cell - width] >= 0 || pixels[cell + width] >= 0) && near(x, y)) filled.push([cell, beside]);
      }
    for (const [cell, color] of filled) pixels[cell] = color;
  }
}

// Tidies a finished part and gives it one outline. `open` marks the cells that
// stay without a line, `soft` those whose line only separates two parts of the
// same body, `near` those that lie against another part.
export function outlinePart(grid, palette, values, style, rendering, open, soft = null, near = null, rounds = 1) {
  const layers = grid.cloth || [];
  for (const layer of layers) layer.tidy();
  const before = grid.pixels.slice();
  finishOutline(grid, palette, values, style, { skip: open, rendering });
  // Strict palettes without a darker shade of the cloth keep the full line.
  if (rendering.outline) refineLine(grid, before, palette, layers.some((layer) => layer.unlined) ? null : soft);
  if (near) closeCorners(grid, near, rounds);
}

// Shade of a flat piece that leans to one side: lapels, flaps, halves of a bow.
export const lean = (rendering, side, bias = 0.2) => tone(rendering, side * 0.8, -0.3, 0, 0, bias);

// Shade for an edge of a narrow raised piece, such as a strap, seen across it.
export const across = (rendering, k, width) => (width < 2 ? RAMP.base : tone(rendering, ((k + 0.5) / width) * 2 - 1, 0));

// The column at a distance from an axis that runs between two columns. Both
// sides round alike, so pairs of folds, seams and buttons are mirror images.
export const columnAt = (axis, distance) => (distance < 0 ? Math.floor(axis + distance) : Math.ceil(axis + distance) - 1);

const slide = (from, to, share) => from + Math.round((to - from) * share * 0.999);

// The cells of a polyline, in order and without gaps.
export function trace(points) {
  const cells = [];
  for (let i = 1; i < points.length; i++) {
    let [x, y] = points[i - 1].map(Math.floor);
    const [ex, ey] = points[i].map(Math.floor);
    const steps = Math.max(Math.abs(ex - x), Math.abs(ey - y));
    for (let k = i > 1 ? 1 : 0; k <= steps; k++) cells.push([slide(x, ex, steps ? k / steps : 0), slide(y, ey, steps ? k / steps : 0)]);
  }
  return cells;
}

// Seams are one pixel wide at every size and stay when there is no shading.
export function seam(layer, cells, steps = 1) {
  for (const [x, y] of cells) layer.step(x, y, -steps);
}

// Thread along a seam: short dashes of three, so they stay clusters.
export const dashes = (rendering, cells) => (rendering.level("stitching") ? cells.filter((_, i) => i % (rendering.unit > 1 ? 6 : 5) < 3) : []);

// Topstitching beside a seam. Large canvases have room for the second row of a
// twin needle; `single` leaves it out where the piece is narrow.
export function stitch(layer, rendering, cells, dx = 0, dy = 0, single = false) {
  if (layer.rigid || layer.kind === "knit") return;
  const twin = !single && rendering.unit > 1 && (dx || dy);
  for (const [x, y] of dashes(rendering, cells)) {
    layer.step(x + dx, y + dy, 1);
    if (twin) layer.step(x + dx * 3, y + dy * 3, 1);
  }
}

// A fold starts where the cloth is pulled, full width, and runs out to a point.
// The ridge next to it catches the light, on the side the light comes from. In
// drawings with drape the folds are fuller and have a dark core.
export function fold(layer, rendering, x, y, dx, dy, length, width = 1, crest = false) {
  if (rendering.lightNone || layer.rigid) return;
  let rows = Math.max(2, Math.round(length));
  const full = rows >= 4 && !rendering.flat && rendering.level("drape") > 1;
  if (full) {
    width += 0.7 * rendering.unit;
    crest = true;
  }
  const flat = Math.abs(dx) >= Math.abs(dy);
  const scale = Math.max(Math.abs(dx), Math.abs(dy)) || 1;
  const away = rendering.lx > 0 ? -1 : 1;
  // A slanted line is made of short runs. A last run of one pixel would look
  // like a speck beside the fold, so the fold ends before it.
  const slope = (flat ? dy : dx) / scale;
  const last = (i) => slide(0, slope, i);
  if (rows > 2 && Math.abs(slope) < 0.7 && last(rows - 1) !== last(rows - 2)) rows--;
  for (let i = 0; i < rows; i++) {
    const px = Math.floor(x) + slide(0, dx / scale, i);
    const py = Math.floor(y) + slide(0, dy / scale, i);
    const wide = Math.max(1, Math.round(width * (1 - i / rows)));
    for (let k = 0; k < wide; k++) layer.step(flat ? px : px + k * away, flat ? py + k : py, full && !k && wide > 1 && i < rows * 0.6 ? -2 : -1);
    if (!crest || rendering.flat || i > rows * 0.8) continue;
    const lit = flat ? [px, py - 1] : [px - away, py];
    if ((flat ? rendering.ly <= 0 : rendering.lx !== 0) && layer.slot(...lit) === RAMP.base) layer.step(...lit, 1);
  }
}

// A long fold along a path of cells, widest at the first one. Cloth that hangs
// or is pulled between two points shows these next to the short folds.
export function crease(layer, rendering, cells, width = 1) {
  if (rendering.lightNone || layer.rigid || cells.length < 4) return;
  const [[fx, fy], [ex, ey]] = [cells[0], cells[cells.length - 1]];
  const flat = Math.abs(ex - fx) > Math.abs(ey - fy);
  const away = rendering.lx > 0 ? -1 : 1;
  cells.forEach(([x, y], i) => {
    const t = i / cells.length;
    const wide = Math.max(1, Math.round(width * (1 - t)));
    for (let k = 0; k < wide; k++) layer.step(flat ? x : x + k * away, flat ? y + k : y, !k && wide > 2 ? -2 : -1);
    if (rendering.flat || t < 0.12 || t > 0.88) return;
    const lit = flat ? [x, y - 1] : [x - away, y];
    if ((flat ? rendering.ly <= 0 : rendering.lx !== 0) && layer.slot(...lit) === RAMP.base) layer.step(...lit, 1);
  });
}

// ---------------------------------------------------------------------------
// Decoration
// ---------------------------------------------------------------------------

// Embroidered edges. Every row map tiles sideways into one connected thread.
const BORDERS = {
  band: ["A"],
  double: ["A", ".", "A"],
  zigzag: ["..A.", ".A.A", "A..."],
  meander: ["AAAA..", "A..A..", "A..AAA"],
  scallop: ["A.....", ".A...A", "..AAA."],
  lace: ["LLL", "LL.", ".L."],
  vine: ["..AA.LL.", ".A..A..A", "A.LL.AA."],
  braid: [".AAA.", "A...A", ".AAA."],
  wave: ["..AA..", ".A..A.", "A....A"],
  circuit: ["...AAA..", "...A.A..", "AAAA.AAA"],
};

// Emblems for chest, back and hem: three drawings of each, because a larger
// canvas should show a better emblem and not a bigger pixel.
const MOTIFS = {
  star: ["..A.. AALAA .AAA. .A.A.", "...A... ...A... AAALAAA .AALAA. ..AAA.. .AA.AA. .A...A.", ".....A..... .....A..... ....AAA.... ....ALA.... AAAAALAAAAA .AAALLLAAA. ..AAALAAA.. ...AAAAA... ...AAAAA... ..AAA.AAA.. ..AA...AA.."],
  sun: ["..A.. .ALA. ALLAA .AAA. ..A..", "...A... .A.A.A. ..LLA.. AALAAAA ..AAA.. .A.A.A. ...A...", ".....A..... .A...A...A. ..A.....A.. ....LLA.... ...LLAAA... AA.LAAAA.AA ...AAAAA... ....AAA.... ..A.....A.. .A...A...A. .....A....."],
  moon: [".AA.. LA... LA..A .AAA.", "..AAA.. .AA.... LA..... LA..... LAA...A .AAAAA. ..AAA..", "....AAAA... ..AAAA..... .LAAA...... .LAA....L.. LAAA...LLL. LAAA....L.. LAAA....... .AAAA.....A .AAAAA..AAA ..AAAAAAAA. ....AAAA..."],
  sprig: ["..L.. L.LL. .AA.L ..AA. ..A..", "...L... ..LL.L. .A.ALL. .AAA... ..A.AA. ..AA... ..A....", ".....LL.... ....LLL.LL. .....A.LLL. .AA..A.AL.. .AAA.AA.... ..AAAA..LL. .....A.LLL. ..AA.AAA... ..AAAA..... .....A..... .....AA...."],
  crest: ["AAAAA ALALA AALAA .AAA. ..A..", "SSSSSSS SLASAAS SAASAAS SSSSSSS SAASAAS .SASAS. ..SSS..", "AAAAAAAAAAA AALLLALLLAA ALLLLALLLLA ALLLLALLLLA AAAAAAAAAAA ALLLLALLLLA ALLLLALLLLA .ALLLALLLA. .AALLALLAA. ..AAAAAAA.. ....AAA...."],
  bolt: ["..AA. .AA.. AALA. .AA.. .A...", "...AAA. ..AAA.. .AAA... AALLAA. ...AA.. ..AA... .AA....", ".....AAAAA. ....AAAA... ...AAAA.... ..AAAA..... .AAAALLAA.. AAALLAAA... ....AAA.... ...AAA..... ..AAA...... .AAA....... .AA........"],
  rune: ["..A.. .A.A. A.L.A .A.A. ..A..", "...A... ..A.A.. .A.A.A. A.AAA.A .A.A.A. ..A.A.. ...A...", ".....A..... ....A.A.... ...A.A.A... ..A..A..A.. .A.AAAAA.A. A....L....A .A.AAAAA.A. ..A..A..A.. ...A.A.A... ....A.A.... .....A....."],
  compass: ["..A.. ..A.. AALLL ..L.. ..L..", "...A... ...A... ..AAL.. AAA.LLL ..SAL.. ...L... ...L...", ".....A..... .....A..... ....AAL.... .AA.AAL.LL. ..A.AAL.L.. AAAAA.LLLLL ..A.SLL.L.. .AA.SLL.LL. ....SLL.... .....L..... .....L....."],
};

// On a small canvas a strewn emblem is just a spark.
const SPARK = ".A. ALA .A.";

const MOTIF_OF = { monogram: "crest", anchor: "compass", flake: "rune", wing: "bolt", gear: "sun", node: "rune", wave: "moon" };

const THREADS = { L: RAMP.light, A: RAMP.base, S: RAMP.shadow };

// Threads take the light of the cloth they are sewn to.
const threadSlot = (layer, x, y, mark) => clamp(THREADS[mark] + clamp(layer.slot(x, y) - RAMP.base, -1, 0), RAMP.shadow, RAMP.light);

// White thread does not show on pale cloth, which gets another colour.
export const threadOn = (palette, cloth, shirt, other) => (luminance(palette.hexes[cloth[RAMP.base]]) > 0.74 ? other : shirt);

// An embroidered edge along `edge(x)`, the row just inside a hem.
export function border(layer, rendering, grid, kind, { from, to, edge, ramp, shirt, center = 0, rise = 1 }) {
  const level = rendering.level("embroidery");
  if (!level) return;
  const map = level > 1 ? BORDERS[kind] || BORDERS.band : ["A"];
  const threads = kind === "lace" && shirt ? shirt : ramp;
  const lines = level > 1 && rendering.unit > 1 && !["band", "double"].includes(kind);
  for (let x = from; x < to; x++) {
    const base = edge(x) - rise - (lines ? 2 : 0);
    map.forEach((row, i) => {
      const y = base - (map.length - 1 - i);
      const mark = row[patternMod(x - center, row.length)];
      if (mark !== "." && layer.has(x, y)) grid.set(x, y, threads[threadSlot(layer, x, y, mark)]);
    });
    if (!lines) continue;
    for (const y of [base + 2, base - map.length - 1]) if (layer.has(x, y)) grid.set(x, y, threads[threadSlot(layer, x, y, "A")]);
  }
}

export function motif(layer, rendering, grid, name, cx, cy, ramp, size = rendering.level("motifs") - (rendering.unit > 1 ? 0 : 1)) {
  const drawing = MOTIFS[MOTIF_OF[name] || name];
  if (!rendering.level("motifs") || !drawing) return;
  const rows = (drawing[size] || SPARK).split(" ");
  const left = Math.round(cx - rows[0].length / 2);
  const top = Math.round(cy - rows.length / 2);
  const marks = rows.flatMap((row, j) => [...row].map((mark, i) => [left + i, top + j, mark])).filter(([, , mark]) => mark !== ".");
  const sewn = marks.filter(([x, y]) => layer.has(x, y));
  // Half an emblem at the edge of an opening is only a stain.
  if (sewn.length < marks.length * 0.85) return;
  for (const [x, y, mark] of sewn) grid.set(x, y, ramp[threadSlot(layer, x, y, mark)]);
}

// Columns counted from an axis, alike on both sides of it.
export const outward = (x, center) => (x < center ? center - 1 - x : x - center);

// Knitted ribs: raised lines with a gap that stays readable. A band of one or
// two rows has no room for them and only gets the line where it starts.
export function ribs(layer, rendering, from, to, top, rows, center) {
  if (rows < 3) {
    for (let x = from; x < to; x++) layer.step(x, top, -1);
    return;
  }
  const period = rendering.unit > 1 ? 4 : 3;
  for (let x = from; x < to; x++) {
    const groove = patternMod(outward(x, center), period) === 1;
    for (let y = top; y < top + rows; y++) layer.step(x, y, groove || y === top ? -1 : 0);
  }
}

// A knitted cable down the column `x`.
export function cable(layer, x, from, to, origin, large) {
  const period = 12;
  const swing = 2.4;
  const thick = 2;
  const reach = Math.ceil(swing) + thick;
  for (let y = from; y < to; y++) {
    if (!large) {
      // Too narrow for crossing strands: a rope of slanted stitches, two
      // pixels thick, between two sunken columns.
      for (let k = 0; k < 4; k++) layer.step(x - 2 + k, y, patternMod(k - (y - origin), 4) < 2 ? 1 : 0);
      for (const edge of [x - 3, x + 2]) layer.step(edge, y, -1);
      continue;
    }
    // Two strands cross over a sunken ground, the way a cable is knitted.
    const phase = ((y - origin) / period) * Math.PI * 2;
    for (let k = -reach; k < reach; k++) layer.step(x + k, y, -1);
    const front = Math.cos(phase) > 0 ? 1 : -1;
    for (const strand of [-front, front]) for (let k = 0; k < thick; k++) layer.step(x + Math.round(strand * swing * Math.sin(phase) - 0.5) + k, y, strand === front ? 1 : 0);
  }
}

// The ribbed band along the front of a cardigan. `inset` counts from its edge.
export const bandWidth = (px) => px(2.6);

export function buttonBand(layer, rendering, x, y, inset, wide) {
  const ridge = rendering.level("embroidery") && wide > 2 && patternMod(y, rendering.unit > 1 ? 4 : 3) === 0;
  if (inset < wide) layer.step(x, y, ridge ? -1 : 0);
  else if (inset === wide) layer.step(x, y, -1);
}

// The finish of a plate whose lower edge runs along `cells`: an engraved line
// above it and, in the richest drawings, bright worn metal along the rim.
export function chase(layer, rendering, cells, rows) {
  const u = rendering.unit;
  if (rendering.level("gearRelief") && rows >= 7 * u) seam(layer, cells.map(([x, y]) => [x, y - 1 - u]));
  if (!rendering.level("gearInlay") || rendering.flat || rendering.lightNone) return;
  // Wear comes in stretches of different length.
  cells.forEach(([x, y], i) => {
    if (hash2(Math.floor(i / 4), y, 7) > 0.42 && layer.slot(x, y - 1) >= RAMP.base) layer.step(x, y - 1, 2);
  });
}

// Rings of mail in staggered rows: a dark net with a glint in every ring.
// Small figures only show the rows.
export function mailSlot(rendering, slot, u, v) {
  if (rendering.figure < 44) return slot;
  const large = rendering.unit > 1;
  const w = large ? 5 : 4;
  const h = large ? 4 : 3;
  const row = Math.floor(v / h);
  const y = patternMod(v, h);
  if (rendering.figure < 76) return patternMod(v, 3) === 0 ? Math.max(RAMP.deep, slot - 1) : slot;
  const x = patternMod(u + (row & 1 ? w >> 1 : 0), w);
  if (y === h - 1) return x === 0 ? slot : Math.max(RAMP.deep, slot - 1);
  if (x === 0) return Math.max(RAMP.deep, slot - 1);
  return y === 0 && x < w - 1 && slot >= RAMP.base ? Math.min(RAMP.highlight, slot + 1) : slot;
}

// Fur lies in staggered tufts. Each one throws a small wedge of shade, and the
// edge of the piece is jagged.
const tuftSize = (rendering) => (rendering.unit > 1 ? 6 : 4);

export function furSlot(rendering, slot, u, v) {
  if (rendering.figure < 76 || rendering.flat) return slot;
  const wedge = rendering.unit > 1 ? 3 : 2;
  const w = wedge * 2 + 2;
  const h = wedge + 2;
  const row = Math.floor(v / h);
  const x = patternMod(u + (row & 1 ? w >> 1 : 0), w);
  const y = patternMod(v, h) - (h - wedge);
  return y >= 0 && x > y && x <= wedge ? Math.max(RAMP.shadow, slot - 1) : slot;
}

export const furEdge = (rendering, u) => {
  const size = tuftSize(rendering);
  return rendering.level("contourBreaks") ? Math.abs(patternMod(u, size) - size / 2) / (size / 2) : 0.4;
};

export const addLayer = (c, options) => {
  const layer = clothLayer(c.grid, c.rendering, { accent: c.accent, cx: c.cx, top: c.top, ...options });
  c.layers.push(layer);
  return layer;
};

// One step of contact shadow on whatever is visible at a pixel, once.
export function darken(c, x, y) {
  x = Math.floor(x);
  y = Math.floor(y);
  if (!c.grid.inside(x, y)) return;
  const cell = y * c.grid.width + x;
  if (c.grid.pixels[cell] < 0 || c.shaded[cell] === c.grid.pixels[cell]) return;
  if (!c.layers.some((_, i) => c.layers[c.layers.length - 1 - i].shade(x, y))) shift(c.grid, c.palette, x, y, -1);
  c.shaded[cell] = c.grid.pixels[cell];
}

// Shadow under a piece: straight down for the first row, then away from the light.
export function castShadow(c, cells, px = 1) {
  const rows = c.rendering.lightNone || c.H < 14 ? 0 : c.rendering.contact(px);
  if (!rows || !cells.length) return;
  const covered = new Set(cells.map(([x, y]) => y * c.grid.width + x));
  const drift = Math.abs(c.rendering.lx) < 0.3 ? 0 : c.rendering.lx < 0 ? 1 : -1;
  for (const [x, y] of cells) {
    if (covered.has((y + 1) * c.grid.width + x)) continue;
    for (let k = 1; k <= rows; k++) {
      const sx = x + (k > 1 ? drift : 0);
      if (!covered.has((y + k) * c.grid.width + sx)) darken(c, sx, y + k);
    }
  }
}

export const cellsIn = (grid, points) => {
  const cells = [];
  polygon(grid, points, (nx, ny, x, y) => {
    cells.push([x, y, nx, ny]);
    return -1;
  });
  return cells;
};

// A flat piece laid on the garment. It shades the cloth below it first.
export function piece(c, points, paint, shadow = 1) {
  const cells = cellsIn(c.grid, points);
  castShadow(c, cells, shadow);
  for (const [x, y, nx, ny] of cells) c.put(x, y, typeof paint === "function" ? paint(nx, ny, x, y) : paint);
  return cells;
}

export function band(c, x, y, width, height, paint, shadow = 1) {
  const cells = [];
  for (let row = 0; row < height; row++) for (let i = 0; i < width; i++) cells.push([x + i, y + row, ((i + 0.5) / width) * 2 - 1, row]);
  if (shadow) castShadow(c, cells, shadow);
  for (const [px, py, nx, row] of cells) c.put(px, py, typeof paint === "function" ? paint(nx, row, px, py) : paint);
}

// Buttons are at least two pixels, so they are never mistaken for noise. Large
// ones show a rim and their own shadow.
export function button(c, x, y, ramp = c.accent) {
  const large = c.u > 1;
  if (large) {
    for (const dx of [-1, 0]) darken(c, x + dx, y + 2);
    c.put(x - 1, y + 1, ramp[RAMP.shadow]);
    c.put(x, y + 1, ramp[RAMP.shadow]);
  }
  c.put(x - 1, y, ramp[RAMP.light]);
  c.put(x, y, ramp[RAMP.light]);
}

// A cut stone. Up to three pixels it is the small gem of the drawing helpers; a
// larger one shows its table between edges that face the light or turn away.
export function stone(grid, x, y, size, ramp, rendering) {
  if (size < 4 || rendering.lightNone) return gem(grid, x, y, size, ramp, rendering);
  const bevel = Math.max(1, Math.round(size / 6));
  const edge = (i) => (i < bevel ? -1 : i >= size - bevel ? 1 : 0);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      if (size > 4 && i % (size - 1) === 0 && j % (size - 1) === 0) continue;
      const facing = edge(i) * Math.sign(rendering.lx) + edge(j) * Math.sign(rendering.ly);
      grid.set(x + i, y + j, ramp[facing < 0 ? RAMP.shadow : facing && !rendering.flat ? RAMP.light : RAMP.base]);
    }
  if (rendering.flat) return;
  // The glint lies on the table, in the corner next to the light.
  const from = x + (rendering.lx > 0 ? size - bevel - 2 : bevel);
  for (let k = 0; k < 2; k++) grid.set(from + k, y + (rendering.ly > 0 ? size - bevel - 1 : bevel), ramp[RAMP.specular]);
}

// Frills are rows of scallops: a lit lobe, then the gap in its shadow.
export const scallop = (at, period) => (patternMod(outward(at, 0) + (period >> 1), period) === period - 1 ? 0 : 1);
