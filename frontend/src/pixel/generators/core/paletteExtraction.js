// Palette extraction from reference images: frequency, median cut, k-means and ramps.
import { hexToRgb, rgbToHex, luminance } from "./color.js";

const samplePixels = (rgba, width, height, alphaThreshold, maxSamples = 60_000) => {
  const total = width * height;
  const step = Math.max(1, Math.floor(total / maxSamples));
  const pixels = [];
  for (let index = 0; index < total; index += step) {
    const alpha = rgba[index * 4 + 3];
    if (alpha <= alphaThreshold) continue;
    pixels.push([
      rgba[index * 4],
      rgba[index * 4 + 1],
      rgba[index * 4 + 2],
      alpha,
    ]);
  }
  return pixels;
};

function frequencyPalette(pixels, count) {
  const buckets = new Map();
  for (const [r, g, b] of pixels) {
    const key = `${r >> 3},${g >> 3},${b >> 3}`;
    const entry = buckets.get(key) || { r: 0, g: 0, b: 0, n: 0 };
    entry.r += r;
    entry.g += g;
    entry.b += b;
    entry.n++;
    buckets.set(key, entry);
  }
  return [...buckets.values()]
    .sort((a, b) => b.n - a.n)
    .slice(0, count * 2)
    .map((entry) => rgbToHex([entry.r / entry.n, entry.g / entry.n, entry.b / entry.n]));
}

function medianCut(pixels, count) {
  const boxes = [pixels];
  while (boxes.length < count) {
    const index = boxes.findIndex((box) => box.length > 1);
    if (index < 0) break;
    const box = boxes[index];
    let widest = 0;
    let channel = 0;
    for (let c = 0; c < 3; c++) {
      const values = box.map((pixel) => pixel[c]);
      const range = Math.max(...values) - Math.min(...values);
      if (range > widest) {
        widest = range;
        channel = c;
      }
    }
    const sorted = [...box].sort((a, b) => a[channel] - b[channel]);
    const middle = Math.floor(sorted.length / 2);
    boxes.splice(index, 1, sorted.slice(0, middle), sorted.slice(middle));
  }
  return boxes
    .filter((box) => box.length)
    .map((box) => {
      const sums = [0, 0, 0];
      for (const pixel of box) for (let c = 0; c < 3; c++) sums[c] += pixel[c];
      return rgbToHex(sums.map((sum) => sum / box.length));
    });
}

function kmeans(pixels, count) {
  if (!pixels.length) return [];
  const samples = pixels.slice(0, 12_000);
  // Deterministic farthest-first initialisation.
  const centers = [samples[0].slice(0, 3)];
  while (centers.length < count) {
    let best = null;
    let bestDistance = -1;
    for (const pixel of samples) {
      const distance = Math.min(
        ...centers.map(
          (center) =>
            (pixel[0] - center[0]) ** 2 +
            (pixel[1] - center[1]) ** 2 +
            (pixel[2] - center[2]) ** 2,
        ),
      );
      if (distance > bestDistance) {
        bestDistance = distance;
        best = pixel;
      }
    }
    if (!best || bestDistance <= 0) break;
    centers.push(best.slice(0, 3));
  }
  const clusters = centers.map(() => ({ r: 0, g: 0, b: 0, n: 0 }));
  for (let iteration = 0; iteration < 8; iteration++) {
    for (const cluster of clusters) {
      cluster.r = 0;
      cluster.g = 0;
      cluster.b = 0;
      cluster.n = 0;
    }
    for (const pixel of samples) {
      let nearest = 0;
      let distance = Infinity;
      centers.forEach((center, index) => {
        const delta =
          (pixel[0] - center[0]) ** 2 +
          (pixel[1] - center[1]) ** 2 +
          (pixel[2] - center[2]) ** 2;
        if (delta < distance) {
          distance = delta;
          nearest = index;
        }
      });
      const cluster = clusters[nearest];
      cluster.r += pixel[0];
      cluster.g += pixel[1];
      cluster.b += pixel[2];
      cluster.n++;
    }
    clusters.forEach((cluster, index) => {
      if (!cluster.n) return;
      centers[index] = [cluster.r / cluster.n, cluster.g / cluster.n, cluster.b / cluster.n];
    });
  }
  return centers.map((center) => rgbToHex(center));
}

function rampPalette(pixels, count) {
  const sorted = [...pixels].sort(
    (a, b) =>
      luminance(rgbToHex(a.slice(0, 3))) - luminance(rgbToHex(b.slice(0, 3))),
  );
  return Array.from({ length: count }, (_, index) => {
    const pixel = sorted[Math.min(sorted.length - 1, Math.floor((index / Math.max(1, count - 1)) * (sorted.length - 1)))];
    return rgbToHex(pixel.slice(0, 3));
  });
}

export function extractPalette(rgba, width, height, options = {}) {
  const {
    count = 16,
    method = "median-cut",
    alphaThreshold = 0,
    maxSamples = 60_000,
  } = options;
  const target = Math.max(2, Math.min(256, Math.round(count)));
  const pixels = samplePixels(rgba, width, height, alphaThreshold, maxSamples);
  if (!pixels.length) return ["#000000", "#ffffff"];
  let colors;
  if (method === "frequency") colors = frequencyPalette(pixels, target);
  else if (method === "kmeans") colors = kmeans(pixels, target);
  else if (method === "ramp") colors = rampPalette(pixels, target);
  else colors = medianCut(pixels, target);
  const unique = [];
  for (const color of colors)
    if (!unique.some((entry) => entry.toLowerCase() === color.toLowerCase()))
      unique.push(color.toLowerCase());
  return unique.slice(0, target);
}

export function paletteFromImageData(imageData, options = {}) {
  return extractPalette(
    imageData.data,
    imageData.width,
    imageData.height,
    options,
  );
}

export function paletteRampFromImage(rgba, width, height, count = 8) {
  return extractPalette(rgba, width, height, { method: "ramp", count });
}

export function paletteDistance(a, b) {
  const left = hexToRgb(a);
  const right = hexToRgb(b);
  return Math.hypot(
    left[0] - right[0],
    left[1] - right[1],
    left[2] - right[2],
  );
}

export function dedupePalette(palette, threshold = 8) {
  const result = [];
  for (const color of palette) {
    if (!result.some((entry) => paletteDistance(entry, color) < threshold))
      result.push(color);
  }
  return result;
}