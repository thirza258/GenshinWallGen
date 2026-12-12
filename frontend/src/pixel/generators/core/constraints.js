// Configurable constraint engine shared by object, character and map generators.
export const CONSTRAINT_TYPES = [
  "attachment",
  "collision",
  "containment",
  "alignment",
  "symmetry",
  "proportion",
  "compatibility",
  "palette",
  "pixel-grid",
  "reachability",
];

export const DEFAULT_CONSTRAINTS = [
  { type: "pixel-grid", enabled: true, severity: "error" },
  { type: "palette", enabled: true, severity: "error" },
  { type: "attachment", enabled: true, severity: "warning", tolerance: 2 },
  { type: "collision", enabled: true, severity: "warning", maxOverlap: 0.55 },
  { type: "containment", enabled: true, severity: "warning" },
  { type: "symmetry", enabled: false, severity: "warning" },
  { type: "proportion", enabled: true, severity: "warning", min: 0.05, max: 0.95 },
  { type: "compatibility", enabled: true, severity: "error" },
];

export function normalizeConstraints(constraints) {
  if (!Array.isArray(constraints)) return DEFAULT_CONSTRAINTS.map((entry) => ({ ...entry }));
  return constraints
    .filter((entry) => entry && CONSTRAINT_TYPES.includes(entry.type))
    .slice(0, 32)
    .map((entry) => ({
      type: entry.type,
      enabled: entry.enabled !== false,
      severity: entry.severity === "error" ? "error" : "warning",
      tolerance: Number.isFinite(Number(entry.tolerance)) ? Number(entry.tolerance) : 2,
      maxOverlap: Number.isFinite(Number(entry.maxOverlap)) ? Number(entry.maxOverlap) : 0.55,
      min: Number.isFinite(Number(entry.min)) ? Number(entry.min) : 0.05,
      max: Number.isFinite(Number(entry.max)) ? Number(entry.max) : 0.95,
    }));
}

function boundsGap(a, b) {
  const dx = Math.max(a.x - (b.x + b.width), b.x - (a.x + a.width), 0);
  const dy = Math.max(a.y - (b.y + b.height), b.y - (a.y + a.height), 0);
  return Math.hypot(dx, dy);
}

function intersectionArea(a, b) {
  const left = Math.max(a.x, b.x);
  const top = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  return Math.max(0, right - left) * Math.max(0, bottom - top);
}

function mirrorMask(mask, width, height) {
  const result = new Uint8Array(mask.length);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      result[y * width + x] = mask[y * width + (width - 1 - x)];
  return result;
}

function sameMask(a, b, tolerance) {
  let differing = 0;
  for (let i = 0; i < a.length; i++) if (!!a[i] !== !!b[i]) differing++;
  return differing / Math.max(1, a.length) <= tolerance;
}

function reachable(start, isOpen, neighbors) {
  const seen = new Set();
  const stack = [start];
  while (stack.length) {
    const key = stack.pop();
    if (seen.has(key)) continue;
    seen.add(key);
    for (const next of neighbors(key)) if (isOpen(next) && !seen.has(next)) stack.push(next);
  }
  return seen;
}

// The target is intentionally generic so the same constraints run on object
// assemblies, rigs, and tile maps.
export function evaluateConstraints(target = {}, constraints = DEFAULT_CONSTRAINTS, context = {}) {
  const normalized = normalizeConstraints(constraints);
  const issues = [];
  const components = target.components || [];
  const width = target.width || context.width || 0;
  const height = target.height || context.height || 0;
  const paletteSize = (target.palette || context.palette || []).length || context.paletteSize || 0;

  for (const constraint of normalized) {
    if (!constraint.enabled) continue;
    const report = (message, detail = {}, severity = constraint.severity) => {
      issues.push({
        constraint: constraint.type,
        severity,
        message,
        ...detail,
      });
    };
    if (constraint.type === "pixel-grid") {
      for (const component of components)
        for (const key of ["x", "y", "width", "height", "pivotX", "pivotY"])
          if (component[key] !== undefined && !Number.isInteger(component[key]))
            report(`"${component.name}" is not aligned to the pixel grid.`, {
              component: component.name,
              key,
            });
      if (target.pixels && target.pixels.some((value) => !Number.isInteger(value)))
        report("The generated pixel buffer contains non-integer indices.");
    } else if (constraint.type === "palette") {
      if (paletteSize > 0) {
        const invalid =
          target.pixels?.filter((value) => value >= paletteSize || value < -1) || [];
        if (invalid.length)
          report(`${invalid.length} pixels fall outside the selected palette.`, {
            count: invalid.length,
          });
      }
    } else if (constraint.type === "attachment") {
      for (const component of components) {
        if (!component.parent) continue;
        const parent = components.find((entry) => entry.key === component.key || entry.key === component.parent);
        if (!parent) {
          report(
            `"${component.name}" is attached to a missing component.`,
            { component: component.name },
            "error",
          );
          continue;
        }
        if (!component.anchor && component.bounds && parent.bounds) {
          const gap = boundsGap(component.bounds, parent.bounds);
          if (gap > constraint.tolerance)
            report(`"${component.name}" is detached from "${parent.name}".`, {
              component: component.name,
              parent: parent.name,
              gap,
            });
        }
      }
      for (const part of target.rig || []) {
        if (!part.parent) continue;
        if (!(target.rig || []).some((entry) => entry.id === part.parent))
          report(
            `Rig part "${part.name}" has a missing parent.`,
            { component: part.name },
            "error",
          );
      }
    } else if (constraint.type === "collision") {
      for (let i = 0; i < components.length; i++)
        for (let j = i + 1; j < components.length; j++) {
          const a = components[i];
          const b = components[j];
          if (!a.bounds || !b.bounds) continue;
          if (a.allowOverlap || b.allowOverlap) continue;
          if (a.parent === b.key || b.parent === a.key) continue;
          const area = intersectionArea(a.bounds, b.bounds);
          const minimum = Math.min(a.bounds.width * a.bounds.height, b.bounds.width * b.bounds.height);
          if (minimum > 0 && area / minimum > constraint.maxOverlap)
            report(`"${a.name}" and "${b.name}" overlap too much.`, {
              a: a.name,
              b: b.name,
              ratio: area / minimum,
            });
        }
    } else if (constraint.type === "containment") {
      for (const component of components) {
        if (!component.parent || !component.bounds) continue;
        const parent = components.find((entry) => entry.key === component.parent);
        if (!parent?.bounds) continue;
        const box = component.bounds;
        const outer = parent.bounds;
        if (
          box.x < outer.x - constraint.tolerance ||
          box.y < outer.y - constraint.tolerance ||
          box.x + box.width > outer.x + outer.width + constraint.tolerance ||
          box.y + box.height > outer.y + outer.height + constraint.tolerance
        )
          report(`"${component.name}" extends outside "${parent.name}".`, {
            component: component.name,
            parent: parent.name,
          });
      }
    } else if (constraint.type === "alignment") {
      const groups = new Map();
      for (const component of components) {
        if (!component.bounds) continue;
        const key = component.align || "none";
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(component);
      }
      for (const [key, list] of groups) {
        if (key === "none" || list.length < 2) continue;
        const values = list.map((entry) =>
          key === "top" ? entry.bounds.y : key === "left" ? entry.bounds.x : entry.bounds.x + entry.bounds.width / 2,
        );
        if (new Set(values).size > 1)
          report(`Components are not aligned to the ${key}.`, { alignment: key });
      }
    } else if (constraint.type === "symmetry") {
      if (target.mask && width && height) {
        const mirrored = mirrorMask(target.mask, width, height);
        if (!sameMask(target.mask, mirrored, constraint.maxOverlap))
          report("The silhouette is not symmetric.");
      }
    } else if (constraint.type === "proportion") {
      for (const metric of context.proportions || []) {
        const value = Number(metric.value);
        if (!Number.isFinite(value)) continue;
        if (value < constraint.min || value > constraint.max)
          report(`${metric.name} is outside the allowed proportion range.`, {
            metric: metric.name,
            value,
          });
      }
    } else if (constraint.type === "compatibility") {
      for (const component of components) {
        if (!component.requires || !component.tags) continue;
        if (!component.requires.every((tag) => component.tags.includes(tag)))
          report(`"${component.name}" is not compatible with the current template.`, {
            component: component.name,
          });
      }
    } else if (constraint.type === "reachability") {
      if (!target.map) continue;
      const { map, width: mapWidth, height: mapHeight, spawn } = target.map;
      if (!spawn) continue;
      const cells = map.length;
      const neighbors = (index) => {
        const x = index % mapWidth;
        const y = Math.floor(index / mapWidth);
        return [
          x > 0 ? index - 1 : -1,
          x < mapWidth - 1 ? index + 1 : -1,
          y > 0 ? index - mapWidth : -1,
          y < mapHeight - 1 ? index + mapWidth : -1,
        ].filter((value) => value >= 0);
      };
      const start = spawn.y * mapWidth + spawn.x;
      const reachableSet = reachable(start, (index) => map[index] === 1, neighbors);
      const floors = [];
      for (let i = 0; i < cells; i++) if (map[i] === 1) floors.push(i);
      const unreachable = floors.filter((index) => !reachableSet.has(index));
      if (unreachable.length)
        report(`${unreachable.length} walkable cells are unreachable from the spawn.`, {
          count: unreachable.length,
        });
    }
  }
  const errors = issues.filter((issue) => issue.severity === "error").length;
  return { issues, passed: errors === 0, errors };
}

export function constraintsForKind(kind) {
  if (kind === "character")
    return normalizeConstraints([
      { type: "pixel-grid", severity: "error" },
      { type: "palette", severity: "error" },
      { type: "attachment", severity: "warning" },
      { type: "proportion", severity: "warning" },
      { type: "compatibility", severity: "warning" },
    ]);
  if (kind === "object")
    return normalizeConstraints([
      { type: "pixel-grid", severity: "error" },
      { type: "palette", severity: "error" },
      { type: "attachment", severity: "warning" },
      { type: "collision", severity: "warning" },
    ]);
  if (kind === "map")
    return normalizeConstraints([
      { type: "reachability", severity: "error" },
      { type: "pixel-grid", severity: "error" },
    ]);
  return normalizeConstraints(DEFAULT_CONSTRAINTS);
}