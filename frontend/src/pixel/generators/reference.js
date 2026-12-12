// Reference-image to pixel-art conversion with palette extraction, background
// removal, region detection, outlines and editable tone layers.
import { Grid } from "./core/pixels.js";
import { quantizeWithDither } from "./core/dither.js";
import { extractPalette } from "./core/paletteExtraction.js";
import {
  hexToRgb,
  luminance,
  nearestIndex,
} from "./core/color.js";

function boxDownsample(rgba, width, height, outWidth, outHeight) {
  const rgb = new Float32Array(outWidth * outHeight * 3);
  const alpha = new Float32Array(outWidth * outHeight);
  for (let oy = 0; oy < outHeight; oy++)
    for (let ox = 0; ox < outWidth; ox++) {
      const x0 = Math.floor((ox * width) / outWidth);
      const x1 = Math.max(x0 + 1, Math.floor(((ox + 1) * width) / outWidth));
      const y0 = Math.floor((oy * height) / outHeight);
      const y1 = Math.max(y0 + 1, Math.floor(((oy + 1) * height) / outHeight));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let count = 0;
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const index = (y * width + x) * 4;
          const pixelAlpha = rgba[index + 3] / 255;
          r += rgba[index] * pixelAlpha;
          g += rgba[index + 1] * pixelAlpha;
          b += rgba[index + 2] * pixelAlpha;
          a += pixelAlpha;
          count++;
        }
      const target = oy * outWidth + ox;
      const weight = a || 0.0001;
      rgb[target * 3] = r / weight;
      rgb[target * 3 + 1] = g / weight;
      rgb[target * 3 + 2] = b / weight;
      alpha[target] = count ? a / count : 0;
    }
  return { rgb, alpha };
}

function cornerColor(rgba, width, height) {
  const samples = [];
  const step = Math.max(1, Math.floor(Math.min(width, height) / 24));
  for (let y = 0; y < height; y += step) {
    samples.push([rgba[(y * width) * 4], rgba[(y * width) * 4 + 1], rgba[(y * width) * 4 + 2]]);
    samples.push([rgba[(y * width + width - 1) * 4], rgba[(y * width + width - 1) * 4 + 1], rgba[(y * width + width - 1) * 4 + 2]]);
  }
  const sums = samples.reduce(
    (acc, color) => [acc[0] + color[0], acc[1] + color[1], acc[2] + color[2]],
    [0, 0, 0],
  );
  return sums.map((value) => value / Math.max(1, samples.length));
}

function removeBackground(rgba, width, height, tolerance) {
  const background = cornerColor(rgba, width, height);
  const mask = new Uint8Array(width * height);
  const similar = (x, y) => {
    const index = (y * width + x) * 4;
    if (rgba[index + 3] < 16) return true;
    return (
      Math.hypot(
        rgba[index] - background[0],
        rgba[index + 1] - background[1],
        rgba[index + 2] - background[2],
      ) <= tolerance
    );
  };
  const visited = new Uint8Array(width * height);
  const queue = [];
  for (let x = 0; x < width; x++) {
    queue.push([x, 0], [x, height - 1]);
  }
  for (let y = 0; y < height; y++) {
    queue.push([0, y], [width - 1, y]);
  }
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    if (x < 0 || y < 0 || x >= width || y >= height) continue;
    const index = y * width + x;
    if (visited[index]) continue;
    visited[index] = 1;
    if (!similar(x, y)) continue;
    mask[index] = 1;
    queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return mask;
}

function connectedRegions(mask, width, height, minArea = 4) {
  const seen = new Uint8Array(mask.length);
  const regions = [];
  for (let index = 0; index < mask.length; index++) {
    if (!mask[index] || seen[index]) continue;
    const queue = [index];
    const cells = [];
    seen[index] = 1;
    for (let head = 0; head < queue.length; head++) {
      const current = queue[head];
      const x = current % width;
      const y = Math.floor(current / width);
      cells.push(current);
      const neighbors = [
        x > 0 ? current - 1 : -1,
        x < width - 1 ? current + 1 : -1,
        y > 0 ? current - width : -1,
        y < height - 1 ? current + width : -1,
      ];
      for (const neighbor of neighbors)
        if (neighbor >= 0 && mask[neighbor] && !seen[neighbor]) {
          seen[neighbor] = 1;
          queue.push(neighbor);
        }
    }
    if (cells.length < minArea) continue;
    let left = width;
    let top = height;
    let right = 0;
    let bottom = 0;
    for (const cell of cells) {
      const x = cell % width;
      const y = Math.floor(cell / width);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
    regions.push({
      cells: cells.length,
      bounds: { x: left, y: top, width: right - left + 1, height: bottom - top + 1 },
      center: { x: Math.round((left + right) / 2), y: Math.round((top + bottom) / 2) },
    });
  }
  return regions.sort((a, b) => b.cells - a.cells);
}

function toneLayers(pixels, width, height, palette) {
  const values = palette.map((hex) => luminance(hex));
  const bands = [
    { key: "shadows", name: "Shadows", min: 0, max: 0.34 },
    { key: "midtones", name: "Midtones", min: 0.34, max: 0.68 },
    { key: "highlights", name: "Highlights", min: 0.68, max: 1.01 },
  ];
  return bands.map((band) => {
    const layer = new Array(pixels.length).fill(-1);
    for (let i = 0; i < pixels.length; i++) {
      if (pixels[i] < 0) continue;
      const value = values[pixels[i]] ?? 0.5;
      if (value >= band.min && value < band.max) layer[i] = pixels[i];
    }
    return {
      key: band.key,
      name: band.name,
      pixels: layer,
      opacity: 1,
      blend: "source-over",
    };
  });
}

export function pixelizeReference(options) {
  const {
    rgba,
    width,
    height,
    outWidth = 64,
    outHeight = 64,
    paletteSize = 24,
    palette = null,
    paletteMethod = "median-cut",
    dither = "floyd-steinberg",
    ditherStrength = 1,
    alphaThreshold = 0.1,
    backgroundRemoval = false,
    backgroundTolerance = 46,
    outline = false,
    outlineColor = "#151222",
    layers = true,
    minRegionArea = 4,
  } = options;
  if (!rgba || !width || !height) throw new Error("Reference image data is missing.");
  const targetWidth = Math.max(1, Math.min(512, Math.round(outWidth)));
  const targetHeight = Math.max(1, Math.min(512, Math.round(outHeight)));
  const { rgb, alpha } = boxDownsample(
    rgba,
    width,
    height,
    targetWidth,
    targetHeight,
  );
  const removed = backgroundRemoval
    ? removeBackground(rgba, width, height, backgroundTolerance)
    : null;
  // Downsample the removal mask as well.
  const alphaMask = new Uint8Array(targetWidth * targetHeight);
  for (let oy = 0; oy < targetHeight; oy++)
    for (let ox = 0; ox < targetWidth; ox++) {
      const sx = Math.min(width - 1, Math.floor(((ox + 0.5) * width) / targetWidth));
      const sy = Math.min(height - 1, Math.floor(((oy + 0.5) * height) / targetHeight));
      const target = oy * targetWidth + ox;
      const visible =
        alpha[target] > alphaThreshold &&
        !(removed && removed[sy * width + sx]);
      alphaMask[target] = visible ? 1 : 0;
      if (!visible) alpha[target] = 0;
    }
  const colors =
    palette?.length
      ? palette.slice(0, 256)
      : null;
  let resolved = colors;
  if (!resolved) {
    const rgbaDown = new Uint8ClampedArray(targetWidth * targetHeight * 4);
    for (let i = 0; i < targetWidth * targetHeight; i++) {
      rgbaDown[i * 4] = rgb[i * 3];
      rgbaDown[i * 4 + 1] = rgb[i * 3 + 1];
      rgbaDown[i * 4 + 2] = rgb[i * 3 + 2];
      rgbaDown[i * 4 + 3] = alphaMask[i] ? 255 : 0;
    }
    resolved = extractPalette(rgbaDown, targetWidth, targetHeight, {
      method: paletteMethod,
      count: paletteSize,
    });
  }
  const pixels = quantizeWithDither(
    rgb,
    targetWidth,
    targetHeight,
    resolved,
    {
      algorithm: dither,
      strength: ditherStrength,
      alpha: alphaMask,
      alphaThreshold: 0.5,
    },
  );
  let grid = Grid.from(targetWidth, targetHeight, pixels);
  if (outline) {
    const outlineIndex = nearestIndex(hexToRgb(outlineColor), resolved.map(hexToRgb));
    grid.outline(outlineIndex, { diagonal: false });
  }
  const finalPixels = grid.toArray();
  const silhouette = grid.mask();
  const regions = connectedRegions(silhouette, targetWidth, targetHeight, minRegionArea);
  return {
    kind: "reference",
    width: targetWidth,
    height: targetHeight,
    palette: resolved,
    pixels: finalPixels,
    silhouette,
    regions,
    layers: layers
      ? toneLayers(finalPixels, targetWidth, targetHeight, resolved)
      : [{ key: "artwork", name: "Artwork", pixels: finalPixels, opacity: 1 }],
    bounds: grid.bounds(),
    source: { width, height },
    settings: {
      paletteSize: resolved.length,
      paletteMethod,
      dither,
      outline,
      backgroundRemoval,
    },
  };
}

export function imageDataToPixelArt(imageData, options = {}) {
  return pixelizeReference({
    rgba: imageData.data,
    width: imageData.width,
    height: imageData.height,
    ...options,
  });
}