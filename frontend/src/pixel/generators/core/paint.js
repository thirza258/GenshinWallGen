// A palette-aware painter used by environment and object builders.
import { bayer, mix, nearestIndex } from "./color.js";

export class Paint {
  constructor(grid, paletteContext, { tint = null, tintAmount = 0, rng = null } = {}) {
    this.grid = grid;
    this.palette = paletteContext;
    this.tint = tint;
    this.tintAmount = tintAmount;
    this.rng = rng;
  }

  color(hex) {
    const value = this.tint ? mix(hex, this.tint, this.tintAmount) : hex;
    return this.palette.nearest(value);
  }

  shade(hex, amount = 0.5, steps = 4) {
    return this.palette.rampAt(
      this.tint ? mix(hex, this.tint, this.tintAmount) : hex,
      amount,
      steps,
    );
  }

  ramp(hex, steps = 4) {
    return this.palette.ramp(
      this.tint ? mix(hex, this.tint, this.tintAmount) : hex,
      steps,
    );
  }

  set(x, y, hex) {
    this.grid.set(x, y, typeof hex === "number" ? hex : this.color(hex));
    return this;
  }

  rect(x, y, width, height, hex) {
    this.grid.rect(x, y, width, height, typeof hex === "number" ? hex : this.color(hex));
    return this;
  }

  outlineRect(x, y, width, height, hex) {
    this.grid.outlineRect(
      x,
      y,
      width,
      height,
      typeof hex === "number" ? hex : this.color(hex),
    );
    return this;
  }

  line(x0, y0, x1, y1, hex, thickness = 1) {
    this.grid.line(
      x0,
      y0,
      x1,
      y1,
      typeof hex === "number" ? hex : this.color(hex),
      thickness,
    );
    return this;
  }

  ellipse(cx, cy, rx, ry, hex) {
    this.grid.ellipse(cx, cy, rx, ry, typeof hex === "number" ? hex : this.color(hex));
    return this;
  }

  triangle(x0, y0, x1, y1, x2, y2, hex) {
    this.grid.triangle(
      x0,
      y0,
      x1,
      y1,
      x2,
      y2,
      typeof hex === "number" ? hex : this.color(hex),
    );
    return this;
  }

  polygon(points, hex) {
    this.grid.polygon(points, typeof hex === "number" ? hex : this.color(hex));
    return this;
  }

  // Fill a rectangle with deterministic checker/ordered dithering.
  ditherRect(x, y, width, height, colorA, colorB, amount = 0.5) {
    const a = this.color(colorA);
    const b = this.color(colorB);
    for (let py = Math.floor(y); py < Math.ceil(y + height); py++)
      for (let px = Math.floor(x); px < Math.ceil(x + width); px++) {
        const threshold = bayer(px, py, 8) + 0.5;
        this.grid.set(px, py, threshold < amount ? b : a);
      }
    return this;
  }

  grain(x, y, width, height, amount = 0.15, colors = null) {
    if (!this.rng) return this;
    const palette = colors ? colors.map((hex) => this.color(hex)) : null;
    const count = Math.round(width * height * amount);
    for (let i = 0; i < count; i++) {
      const px = this.rng.int(x, x + width - 1);
      const py = this.rng.int(y, y + height - 1);
      const existing = this.grid.get(px, py);
      if (existing < 0) continue;
      if (palette) this.grid.set(px, py, this.rng.pick(palette));
      else {
        const ramp = this.palette.ramp(this.palette.color(existing), 3);
        this.grid.set(px, py, this.rng.pick(ramp));
      }
    }
    return this;
  }

  scatter(x, y, width, height, count, options = {}) {
    const {
      colors = ["#fffaf0"],
      size = 1,
      shape = "dot",
      probability,
      jitter = 0,
    } = options;
    if (!this.rng) return this;
    for (let i = 0; i < count; i++) {
      const px = this.rng.float(x, x + width);
      const py = this.rng.float(y, y + height);
      if (probability && !this.rng.chance(probability)) continue;
      const cx = px + (jitter ? this.rng.float(-jitter, jitter) : 0);
      const cy = py + (jitter ? this.rng.float(-jitter, jitter) : 0);
      const color = this.rng.pick(colors);
      if (shape === "ellipse") this.ellipse(cx, cy, size, size * 0.6, color);
      else if (shape === "star") {
        this.set(cx, cy, color);
        this.set(cx - 1, cy, color);
        this.set(cx + 1, cy, color);
        this.set(cx, cy - 1, color);
        this.set(cx, cy + 1, color);
      } else this.rect(cx, cy, Math.max(1, size), Math.max(1, size), color);
    }
    return this;
  }

  verticalRamp(x, y, width, height, stops, { dither = true, steps = 8 } = {}) {
    const sorted = [...stops].sort((a, b) => a.position - b.position);
    for (let py = 0; py < height; py++) {
      const t = height > 1 ? py / (height - 1) : 0;
      const color = sampleStops(sorted, t);
      const offset = dither ? bayer(0, py, 8) * 0.08 : 0;
      const adjusted = sampleStops(sorted, Math.max(0, Math.min(1, t + offset)));
      const index = py % 2 && dither
        ? this.palette.rampAt(color, 0.52, steps)
        : this.palette.nearest(adjusted);
      this.grid.rect(x, y + py, width, 1, index);
    }
    return this;
  }
}

export function sampleStops(stops, t) {
  if (!stops.length) return "#000000";
  if (t <= stops[0].position) return stops[0].color;
  const last = stops.at(-1);
  if (t >= last.position) return last.color;
  for (let i = 1; i < stops.length; i++) {
    const right = stops[i];
    const left = stops[i - 1];
    if (t <= right.position) {
      const span = right.position - left.position || 1;
      return mix(left.color, right.color, (t - left.position) / span);
    }
  }
  return last.color;
}

export function colorToIndex(paletteContext, color, tint = null, tintAmount = 0) {
  return paletteContext.nearest(
    tint ? mix(color, tint, tintAmount) : color,
  );
}

export function nearestFromRgb(paletteContext, rgb) {
  return nearestIndex(rgb, paletteContext.rgb);
}