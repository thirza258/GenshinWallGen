// Indexed pixel grids and the small raster primitives shared by all engines.
// Everything here is pure JavaScript so generators can run in a worker or in tests.
export class Grid {
  constructor(width, height, fill = -1) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.pixels = new Int16Array(this.width * this.height);
    this.fill(fill);
  }

  static from(width, height, pixels) {
    const grid = new Grid(width, height, -1);
    grid.pixels = pixels instanceof Int16Array ? pixels : Int16Array.from(pixels);
    return grid;
  }

  fill(color) {
    this.pixels.fill(color);
    return this;
  }

  clone() {
    return Grid.from(this.width, this.height, this.pixels.slice());
  }

  inside(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  get(x, y) {
    x = Math.floor(x);
    y = Math.floor(y);
    return this.inside(x, y) ? this.pixels[y * this.width + x] : -1;
  }

  set(x, y, color) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (this.inside(x, y)) this.pixels[y * this.width + x] = color;
    return this;
  }

  rect(x, y, width, height, color) {
    const left = Math.max(0, Math.floor(x));
    const top = Math.max(0, Math.floor(y));
    const right = Math.min(this.width, Math.ceil(x + width));
    const bottom = Math.min(this.height, Math.ceil(y + height));
    for (let py = top; py < bottom; py++)
      for (let px = left; px < right; px++)
        this.pixels[py * this.width + px] = color;
    return this;
  }

  outlineRect(x, y, width, height, color) {
    this.rect(x, y, width, 1, color);
    this.rect(x, y + height - 1, width, 1, color);
    this.rect(x, y, 1, height, color);
    this.rect(x + width - 1, y, 1, height, color);
    return this;
  }

  dot(x, y, color) {
    return this.set(x, y, color);
  }

  line(x0, y0, x1, y1, color, thickness = 1) {
    let x = Math.floor(x0);
    let y = Math.floor(y0);
    const ex = Math.floor(x1);
    const ey = Math.floor(y1);
    const dx = Math.abs(ex - x);
    const dy = -Math.abs(ey - y);
    const sx = x < ex ? 1 : -1;
    const sy = y < ey ? 1 : -1;
    let error = dx + dy;
    const offset = Math.floor((Math.max(1, thickness) - 1) / 2);
    for (;;) {
      if (thickness <= 1) this.set(x, y, color);
      else this.rect(x - offset, y - offset, thickness, thickness, color);
      if (x === ex && y === ey) break;
      const doubled = 2 * error;
      if (doubled >= dy) {
        error += dy;
        x += sx;
      }
      if (doubled <= dx) {
        error += dx;
        y += sy;
      }
    }
    return this;
  }

  ellipse(cx, cy, rx, ry, color) {
    if (rx <= 0 || ry <= 0) return this;
    const left = Math.floor(cx - rx);
    const right = Math.ceil(cx + rx);
    const top = Math.floor(cy - ry);
    const bottom = Math.ceil(cy + ry);
    for (let y = top; y <= bottom; y++)
      for (let x = left; x <= right; x++) {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny <= 1) this.set(x, y, color);
      }
    return this;
  }

  ellipseOutline(cx, cy, rx, ry, color) {
    const inner = new Grid(this.width, this.height, 0);
    const outer = new Grid(this.width, this.height, 0);
    outer.ellipse(cx, cy, rx, ry, 1);
    inner.ellipse(cx, cy, Math.max(0, rx - 1), Math.max(0, ry - 1), 1);
    for (let i = 0; i < outer.pixels.length; i++)
      if (outer.pixels[i] && !inner.pixels[i]) this.pixels[i] = color;
    return this;
  }

  polygon(points, color) {
    if (points.length < 3) return this;
    const minY = Math.max(
      0,
      Math.floor(Math.min(...points.map((point) => point[1]))),
    );
    const maxY = Math.min(
      this.height - 1,
      Math.ceil(Math.max(...points.map((point) => point[1]))),
    );
    for (let y = minY; y <= maxY; y++) {
      const scan = y + 0.5;
      const crossings = [];
      for (let i = 0; i < points.length; i++) {
        const [ax, ay] = points[i];
        const [bx, by] = points[(i + 1) % points.length];
        if ((ay <= scan && by > scan) || (by <= scan && ay > scan)) {
          const t = (scan - ay) / (by - ay);
          crossings.push(ax + (bx - ax) * t);
        }
      }
      crossings.sort((a, b) => a - b);
      for (let i = 0; i + 1 < crossings.length; i += 2) {
        const start = Math.max(0, Math.ceil(crossings[i] - 0.5));
        const end = Math.min(this.width - 1, Math.floor(crossings[i + 1] - 0.5));
        for (let x = start; x <= end; x++) this.pixels[y * this.width + x] = color;
      }
    }
    return this;
  }

  triangle(x0, y0, x1, y1, x2, y2, color) {
    return this.polygon(
      [
        [x0, y0],
        [x1, y1],
        [x2, y2],
      ],
      color,
    );
  }

  roundedRect(x, y, width, height, radius, color) {
    const r = Math.max(0, Math.min(radius, Math.floor(Math.min(width, height) / 2)));
    this.rect(x + r, y, width - r * 2, height, color);
    this.rect(x, y + r, width, height - r * 2, color);
    for (let i = 0; i < r; i++) {
      const span = Math.floor(Math.sqrt(r * r - (r - i - 0.5) ** 2));
      this.rect(x + r - span, y + i, span * 2 + (width - r * 2), 1, color);
      this.rect(x + r - span, y + height - i - 1, span * 2 + (width - r * 2), 1, color);
    }
    return this;
  }

  blit(source, dx = 0, dy = 0, { mask = null, onlyOpaque = true, flipX = false } = {}) {
    for (let y = 0; y < source.height; y++)
      for (let x = 0; x < source.width; x++) {
        const index = y * source.width + (flipX ? source.width - 1 - x : x);
        const color = source.pixels[index];
        if (onlyOpaque && color < 0) continue;
        if (mask && !mask[index]) continue;
        this.set(dx + x, dy + y, color);
      }
    return this;
  }

  composite(source, dx = 0, dy = 0) {
    return this.blit(source, dx, dy, { onlyOpaque: true });
  }

  mask(predicate = (color) => color >= 0) {
    const result = new Uint8Array(this.width * this.height);
    for (let i = 0; i < result.length; i++) result[i] = predicate(this.pixels[i]) ? 1 : 0;
    return result;
  }

  applyMask(mask, mode = "intersect", fill = -1) {
    for (let i = 0; i < this.pixels.length; i++) {
      const inside = !!mask[i];
      if (mode === "intersect" && !inside) this.pixels[i] = fill;
      if (mode === "subtract" && inside) this.pixels[i] = fill;
      if (mode === "union" && inside && this.pixels[i] < 0) this.pixels[i] = fill;
    }
    return this;
  }

  replace(from, to) {
    for (let i = 0; i < this.pixels.length; i++)
      if (this.pixels[i] === from) this.pixels[i] = to;
    return this;
  }

  flipX() {
    for (let y = 0; y < this.height; y++)
      for (let x = 0; x < Math.floor(this.width / 2); x++) {
        const a = y * this.width + x;
        const b = y * this.width + (this.width - 1 - x);
        [this.pixels[a], this.pixels[b]] = [this.pixels[b], this.pixels[a]];
      }
    return this;
  }

  flipY() {
    for (let y = 0; y < Math.floor(this.height / 2); y++)
      for (let x = 0; x < this.width; x++) {
        const a = y * this.width + x;
        const b = (this.height - 1 - y) * this.width + x;
        [this.pixels[a], this.pixels[b]] = [this.pixels[b], this.pixels[a]];
      }
    return this;
  }

  // Nearest-neighbour rotation keeps every pixel crisp.
  rotate(degrees, { pivotX = this.width / 2, pivotY = this.height / 2, fill = -1 } = {}) {
    const radians = (degrees * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);
    const source = this.pixels;
    const width = this.width;
    const height = this.height;
    const result = new Int16Array(source.length).fill(fill);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const dx = x + 0.5 - pivotX;
        const dy = y + 0.5 - pivotY;
        const sx = Math.floor(dx * cos + dy * sin + pivotX);
        const sy = Math.floor(-dx * sin + dy * cos + pivotY);
        if (sx >= 0 && sy >= 0 && sx < width && sy < height)
          result[y * width + x] = source[sy * width + sx];
      }
    return Grid.from(width, height, result);
  }

  scale(width, height, { pixelPreservation = true } = {}) {
    const next = new Grid(width, height, -1);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const sx = pixelPreservation
          ? Math.min(this.width - 1, Math.floor((x * this.width) / width))
          : Math.min(this.width - 1, Math.floor(((x + 0.5) * this.width) / width));
        const sy = pixelPreservation
          ? Math.min(this.height - 1, Math.floor((y * this.height) / height))
          : Math.min(this.height - 1, Math.floor(((y + 0.5) * this.height) / height));
        next.pixels[y * width + x] = this.pixels[sy * this.width + sx];
      }
    return next;
  }

  crop(x, y, width, height) {
    const result = new Grid(width, height, -1);
    for (let py = 0; py < height; py++)
      for (let px = 0; px < width; px++)
        result.pixels[py * width + px] = this.get(x + px, y + py);
    return result;
  }

  bounds(predicate = (color) => color >= 0) {
    let left = this.width;
    let top = this.height;
    let right = -1;
    let bottom = -1;
    for (let y = 0; y < this.height; y++)
      for (let x = 0; x < this.width; x++)
        if (predicate(this.pixels[y * this.width + x])) {
          left = Math.min(left, x);
          top = Math.min(top, y);
          right = Math.max(right, x);
          bottom = Math.max(bottom, y);
        }
    return right < 0
      ? { x: 0, y: 0, width: 0, height: 0, empty: true }
      : {
          x: left,
          y: top,
          width: right - left + 1,
          height: bottom - top + 1,
          empty: false,
        };
  }

  trim(padding = 0) {
    const box = this.bounds();
    if (box.empty) return { grid: new Grid(1, 1, -1), x: 0, y: 0 };
    const x = Math.max(0, box.x - padding);
    const y = Math.max(0, box.y - padding);
    const width = Math.min(this.width - x, box.width + padding * 2);
    const height = Math.min(this.height - y, box.height + padding * 2);
    return { grid: this.crop(x, y, width, height), x, y };
  }

  outline(color, { diagonal = false, onlyTransparent = true } = {}) {
    const source = this.pixels.slice();
    const width = this.width;
    const height = this.height;
    const neighbors = diagonal
      ? [
          [-1, -1],
          [0, -1],
          [1, -1],
          [-1, 0],
          [1, 0],
          [-1, 1],
          [0, 1],
          [1, 1],
        ]
      : [
          [0, -1],
          [-1, 0],
          [1, 0],
          [0, 1],
        ];
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        if (source[y * width + x] >= 0) continue;
        if (onlyTransparent && this.pixels[y * width + x] >= 0) continue;
        for (const [dx, dy] of neighbors) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < width && ny < height && source[ny * width + nx] >= 0) {
            this.pixels[y * width + x] = color;
            break;
          }
        }
      }
    return this;
  }

  toArray() {
    return Array.from(this.pixels);
  }

  // A compact, deterministic signature useful in tests and preview dedupe.
  signature() {
    let hash = 0x811c9dc5;
    for (let i = 0; i < this.pixels.length; i++) {
      hash ^= this.pixels[i] + 7;
      hash = Math.imul(hash, 0x01000193);
    }
    return `${this.width}x${this.height}:${hash >>> 0}`;
  }
}

export function maskUnion(...masks) {
  const result = new Uint8Array(masks[0]?.length || 0);
  for (let i = 0; i < result.length; i++)
    result[i] = masks.some((mask) => mask[i]) ? 1 : 0;
  return result;
}

export function maskIntersect(...masks) {
  const result = new Uint8Array(masks[0]?.length || 0);
  for (let i = 0; i < result.length; i++)
    result[i] = masks.every((mask) => mask[i]) ? 1 : 0;
  return result;
}

export function maskSubtract(base, ...subtract) {
  const result = new Uint8Array(base.length);
  for (let i = 0; i < result.length; i++)
    result[i] = base[i] && !subtract.some((mask) => mask[i]) ? 1 : 0;
  return result;
}

export function maskFromShape(width, height, draw) {
  const grid = new Grid(width, height, -1);
  draw(grid, 1);
  return grid.mask();
}

export function outlineMask(mask, width, height, thickness = 1) {
  let current = mask;
  for (let step = 0; step < thickness; step++) {
    const next = new Uint8Array(current.length);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const index = y * width + x;
        if (current[index]) {
          next[index] = 1;
          continue;
        }
        if (
          (x > 0 && current[index - 1]) ||
          (x < width - 1 && current[index + 1]) ||
          (y > 0 && current[index - width]) ||
          (y < height - 1 && current[index + width])
        )
          next[index] = 1;
      }
    current = next;
  }
  return current;
}

export function shiftMask(mask, width, height, dx, dy) {
  const result = new Uint8Array(mask.length);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const sx = x - dx;
      const sy = y - dy;
      if (sx >= 0 && sy >= 0 && sx < width && sy < height)
        result[y * width + x] = mask[sy * width + sx];
    }
  return result;
}

export function maskBounds(mask, width, height) {
  const grid = new Grid(width, height, -1);
  for (let i = 0; i < mask.length; i++) if (mask[i]) grid.pixels[i] = 0;
  return grid.bounds((color) => color >= 0);
}

export function rgbaToPixels(rgba, width, height, quantize, { alphaThreshold = 0 } = {}) {
  const pixels = new Int16Array(width * height).fill(-1);
  for (let i = 0; i < width * height; i++) {
    if (rgba[i * 4 + 3] <= alphaThreshold) continue;
    pixels[i] = quantize([
      rgba[i * 4],
      rgba[i * 4 + 1],
      rgba[i * 4 + 2],
    ]);
  }
  return pixels;
}