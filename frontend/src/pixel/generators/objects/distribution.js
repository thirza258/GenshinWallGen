// Deterministic placement: uniform, random, clustered, Poisson-disk and curves.
export function distributePoints(count, options = {}) {
  const {
    width = 100,
    height = 100,
    method = "random",
    rng,
    minDistance = 3,
    spread = 0.3,
    curve = null,
  } = options;
  if (!rng) return [];
  const total = Math.max(0, Math.round(count));
  if (method === "curve") return onCurve(curve || [[0, height], [width, 0]], total);
  if (method === "poisson") return poissonDisk(total, width, height, minDistance, rng);
  if (method === "clustered") {
    const clusters = Math.max(1, Math.round(total / 5));
    const centers = Array.from({ length: clusters }, () => [
      rng.float(0, width),
      rng.float(0, height),
    ]);
    return Array.from({ length: total }, () => {
      const [cx, cy] = rng.pick(centers);
      return {
        x: cx + rng.normal(0, width * spread * 0.25),
        y: cy + rng.normal(0, height * spread * 0.25),
      };
    });
  }
  if (method === "uniform") {
    const columns = Math.max(1, Math.ceil(Math.sqrt(total)));
    const rows = Math.max(1, Math.ceil(total / columns));
    return Array.from({ length: total }, (_, i) => ({
      x: ((i % columns) + 0.5) * (width / columns),
      y: (Math.floor(i / columns) + 0.5) * (height / rows),
    }));
  }
  return Array.from({ length: total }, () => ({
    x: rng.float(0, width),
    y: rng.float(0, height),
  }));
}

export function poissonDisk(count, width, height, minDistance, rng) {
  const points = [];
  const attempts = Math.max(1, count) * 30;
  for (let attempt = 0; attempt < attempts && points.length < count; attempt++) {
    const candidate = {
      x: rng.float(0, width),
      y: rng.float(0, height),
    };
    if (
      points.every(
        (point) =>
          Math.hypot(point.x - candidate.x, point.y - candidate.y) >= minDistance,
      )
    )
      points.push(candidate);
  }
  return points;
}

export function onCurve(points, count) {
  if (!points.length) return [];
  if (points.length === 1)
    return Array.from({ length: count }, () => ({ ...points[0] }));
  const segments = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const length = Math.hypot(
      points[i][0] - points[i - 1][0],
      points[i][1] - points[i - 1][1],
    );
    segments.push({ a: points[i - 1], b: points[i], length });
    total += length;
  }
  return Array.from({ length: count }, (_, index) => {
    let distance = total * (count === 1 ? 0.5 : index / (count - 1));
    for (const segment of segments) {
      if (distance <= segment.length || segment === segments.at(-1)) {
        const t = segment.length ? Math.min(1, distance / segment.length) : 0;
        return {
          x: segment.a[0] + (segment.b[0] - segment.a[0]) * t,
          y: segment.a[1] + (segment.b[1] - segment.a[1]) * t,
        };
      }
      distance -= segment.length;
    }
    return { x: points[0][0], y: points[0][1] };
  });
}

export function bezier(points, samples = 8) {
  // Quadratic/cubic interpolation for a friendly curve input.
  if (points.length < 3) return points;
  const result = [];
  for (let step = 0; step <= samples; step++) {
    const t = step / samples;
    if (points.length === 3) {
      const [a, b, c] = points;
      result.push([
        (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * b[0] + t ** 2 * c[0],
        (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * b[1] + t ** 2 * c[1],
      ]);
    } else {
      const [a, b, c, d] = points;
      result.push([
        (1 - t) ** 3 * a[0] +
          3 * (1 - t) ** 2 * t * b[0] +
          3 * (1 - t) * t * t * c[0] +
          t ** 3 * d[0],
        (1 - t) ** 3 * a[1] +
          3 * (1 - t) ** 2 * t * b[1] +
          3 * (1 - t) * t * t * c[1] +
          t ** 3 * d[1],
      ]);
    }
  }
  return result;
}

export function distributeWithinMask(mask, width, count, rng) {
  const candidates = [];
  for (let i = 0; i < mask.length; i++) if (mask[i]) candidates.push(i);
  if (!candidates.length) return [];
  return Array.from({ length: count }, () => {
    const index = rng.pick(candidates);
    return { x: index % width, y: Math.floor(index / width) };
  });
}