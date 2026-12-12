// Procedural tile maps with connectivity validation and repair.
import { createRandom } from "../core/seed.js";
import { fbm2D } from "../background/noise.js";

export const MAP_ALGORITHMS = [
  "random",
  "cellular",
  "bsp",
  "room-corridor",
  "wfc",
  "perlin",
  "voronoi",
  "graph",
];

export const WALL = 0;
export const FLOOR = 1;
export const WATER = 2;
export const ROUGH = 3;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const indexOf = (x, y, width) => y * width + x;

function blank(width, height, fill = WALL) {
  return new Uint8Array(width * height).fill(fill);
}

function border(map, width, height) {
  for (let x = 0; x < width; x++) {
    map[indexOf(x, 0, width)] = WALL;
    map[indexOf(x, height - 1, width)] = WALL;
  }
  for (let y = 0; y < height; y++) {
    map[indexOf(0, y, width)] = WALL;
    map[indexOf(width - 1, y, width)] = WALL;
  }
}

function roomCarve(map, width, height, room) {
  for (let y = room.y; y < room.y + room.height; y++)
    for (let x = room.x; x < room.x + room.width; x++)
      map[indexOf(x, y, width)] = FLOOR;
}

function corridor(map, width, x1, y1, x2, y2, rng) {
  if (rng.chance(0.5)) {
    for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) map[indexOf(x, y1, width)] = FLOOR;
    for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) map[indexOf(x2, y, width)] = FLOOR;
  } else {
    for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) map[indexOf(x1, y, width)] = FLOOR;
    for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) map[indexOf(x, y2, width)] = FLOOR;
  }
}

function randomMap(width, height, rng, density = 0.46) {
  const map = blank(width, height);
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++)
      if (rng.chance(density)) map[indexOf(x, y, width)] = FLOOR;
  border(map, width, height);
  return map;
}

function cellularMap(width, height, rng, density = 0.46, iterations = 4) {
  let map = blank(width, height);
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++)
      map[indexOf(x, y, width)] = rng.chance(density) ? FLOOR : WALL;
  for (let iteration = 0; iteration < iterations; iteration++) {
    const next = map.slice();
    for (let y = 1; y < height - 1; y++)
      for (let x = 1; x < width - 1; x++) {
        let walls = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++)
            if (!(dx === 0 && dy === 0) && map[indexOf(x + dx, y + dy, width)] === WALL) walls++;
        next[indexOf(x, y, width)] = walls >= 5 ? WALL : FLOOR;
      }
    map = next;
  }
  border(map, width, height);
  return map;
}

function bspMap(width, height, rng, minSize = 7) {
  const map = blank(width, height);
  const rooms = [];
  function split(x, y, w, h, depth) {
    if (depth > 5 || (w < minSize * 2 && h < minSize * 2)) {
      const room = {
        x: x + 1,
        y: y + 1,
        width: Math.max(3, w - 2),
        height: Math.max(3, h - 2),
      };
      roomCarve(map, width, height, room);
      rooms.push(room);
      return room;
    }
    const horizontal = w < h || (w === h && rng.chance(0.5));
    if (horizontal) {
      const splitY = y + Math.floor(h * rng.float(0.38, 0.62));
      const a = split(x, y, w, splitY - y, depth + 1);
      const b = split(x, splitY, w, y + h - splitY, depth + 1);
      const center = (room) => ({ x: room.x + Math.floor(room.width / 2), y: room.y + Math.floor(room.height / 2) });
      const ca = center(a);
      const cb = center(b);
      corridor(map, width, ca.x, ca.y, cb.x, cb.y, rng);
      return a;
    }
    const splitX = x + Math.floor(w * rng.float(0.38, 0.62));
    const a = split(x, y, splitX - x, h, depth + 1);
    const b = split(splitX, y, x + w - splitX, h, depth + 1);
    const center = (room) => ({ x: room.x + Math.floor(room.width / 2), y: room.y + Math.floor(room.height / 2) });
    const ca = center(a);
    const cb = center(b);
    corridor(map, width, ca.x, ca.y, cb.x, cb.y, rng);
    return a;
  }
  split(1, 1, width - 2, height - 2, 0);
  border(map, width, height);
  return { map, rooms };
}

function roomCorridorMap(width, height, rng, roomCount = 8) {
  const map = blank(width, height);
  const rooms = [];
  let attempts = 0;
  while (rooms.length < roomCount && attempts++ < roomCount * 40) {
    const w = rng.int(4, Math.min(12, Math.floor(width / 3)));
    const h = rng.int(4, Math.min(10, Math.floor(height / 3)));
    const x = rng.int(1, Math.max(1, width - w - 2));
    const y = rng.int(1, Math.max(1, height - h - 2));
    const room = { x, y, width: w, height: h };
    if (
      rooms.some(
        (other) =>
          x < other.x + other.width + 1 &&
          x + w + 1 > other.x &&
          y < other.y + other.height + 1 &&
          y + h + 1 > other.y,
      )
    )
      continue;
    rooms.push(room);
    roomCarve(map, width, height, room);
  }
  for (let i = 1; i < rooms.length; i++) {
    const a = rooms[i - 1];
    const b = rooms[i];
    corridor(
      map,
      width,
      a.x + Math.floor(a.width / 2),
      a.y + Math.floor(a.height / 2),
      b.x + Math.floor(b.width / 2),
      b.y + Math.floor(b.height / 2),
      rng,
    );
  }
  border(map, width, height);
  return { map, rooms };
}

// A compact Wave Function Collapse over wall/floor tiles with binary adjacency.
function wfcMap(width, height, rng) {
  const TILES = [FLOOR, WALL];
  const allowedNeighbor = (tile, direction, neighbor) => {
    if (direction === 0 || direction === 2) {
      if (tile === WALL) return neighbor === WALL || neighbor === FLOOR;
      return true;
    }
    if (tile === WALL) return true;
    return neighbor === FLOOR || neighbor === WALL;
  };
  const domains = Array.from({ length: width * height }, () => new Set(TILES));
  for (let x = 0; x < width; x++) {
    domains[indexOf(x, 0, width)] = new Set([WALL]);
    domains[indexOf(x, height - 1, width)] = new Set([WALL]);
  }
  for (let y = 0; y < height; y++) {
    domains[indexOf(0, y, width)] = new Set([WALL]);
    domains[indexOf(width - 1, y, width)] = new Set([WALL]);
  }
  const neighbors = (index) => {
    const x = index % width;
    const y = Math.floor(index / width);
    return [
      y > 0 ? index - width : -1,
      x < width - 1 ? index + 1 : -1,
      y < height - 1 ? index + width : -1,
      x > 0 ? index - 1 : -1,
    ];
  };
  const propagate = (start) => {
    const queue = [start];
    while (queue.length) {
      const index = queue.pop();
      const list = neighbors(index);
      for (let direction = 0; direction < 4; direction++) {
        const neighbor = list[direction];
        if (neighbor < 0) continue;
        const source = domains[index];
        const target = domains[neighbor];
        let changed = false;
        for (const candidate of [...target]) {
          let supported = false;
          for (const tile of source)
            if (allowedNeighbor(tile, direction, candidate)) {
              supported = true;
              break;
            }
          if (!supported) {
            target.delete(candidate);
            changed = true;
          }
        }
        if (!target.size) {
          target.add(FLOOR);
        }
        if (changed) queue.push(neighbor);
      }
    }
  };
  let steps = 0;
  while (steps++ < width * height * 4) {
    let target = -1;
    let entropy = 99;
    for (let index = 0; index < domains.length; index++) {
      const size = domains[index].size;
      if (size > 1 && size < entropy) {
        entropy = size;
        target = index;
      }
    }
    if (target < 0) break;
    const options = [...domains[target]];
    domains[target] = new Set([rng.chance(0.55) ? FLOOR : WALL]);
    void options;
    propagate(target);
  }
  const map = new Uint8Array(domains.length);
  for (let index = 0; index < domains.length; index++) {
    const values = [...domains[index]];
    map[index] = values.length === 1 ? values[0] : rng.pick(values);
  }
  border(map, width, height);
  return map;
}

function perlinMap(width, height, rng) {
  const map = blank(width, height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const value = fbm2D("perlin", x, y, {
        seed: rng.int(1, 999999),
        frequency: 5 / Math.max(width, height) * 8,
        octaves: 4,
        contrast: 1.2,
      });
      map[indexOf(x, y, width)] = value < 0.34 ? WATER : value < 0.47 ? WALL : value < 0.62 ? ROUGH : FLOOR;
    }
  border(map, width, height);
  return map;
}

function voronoiMap(width, height, rng) {
  const sites = Array.from({ length: 12 }, () => ({
    x: rng.int(0, width - 1),
    y: rng.int(0, height - 1),
    type: rng.weighted([
      { value: FLOOR, weight: 5 },
      { value: ROUGH, weight: 3 },
      { value: WATER, weight: 2 },
    ]),
  }));
  const map = blank(width, height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let nearest = sites[0];
      let distance = Infinity;
      for (const site of sites) {
        const value = (x - site.x) ** 2 + (y - site.y) ** 2;
        if (value < distance) {
          distance = value;
          nearest = site;
        }
      }
      map[indexOf(x, y, width)] = nearest.type;
    }
  // Add walls around water regions.
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      if (map[indexOf(x, y, width)] !== WATER) continue;
      const around = [
        map[indexOf(x - 1, y, width)],
        map[indexOf(x + 1, y, width)],
        map[indexOf(x, y - 1, width)],
        map[indexOf(x, y + 1, width)],
      ];
      if (around.some((value) => value === FLOOR || value === ROUGH))
        map[indexOf(x, y, width)] = WALL;
    }
  border(map, width, height);
  return map;
}

function graphMap(width, height, rng) {
  const map = blank(width, height);
  const nodes = Array.from({ length: rng.int(5, 9) }, () => ({
    x: rng.int(2, width - 3),
    y: rng.int(2, height - 3),
  }));
  for (const node of nodes) {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++)
        map[indexOf(clamp(node.x + dx, 1, width - 2), clamp(node.y + dy, 1, height - 2), width)] = FLOOR;
  }
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1];
    const b = nodes[i];
    corridor(map, width, a.x, a.y, b.x, b.y, rng);
  }
  border(map, width, height);
  return map;
}

export function connectedComponents(map, width, height, walkable = (value) => value === FLOOR || value === ROUGH) {
  const seen = new Uint8Array(map.length);
  const components = [];
  for (let index = 0; index < map.length; index++) {
    if (!walkable(map[index]) || seen[index]) continue;
    const queue = [index];
    const cells = [];
    seen[index] = 1;
    while (queue.length) {
      const current = queue.pop();
      cells.push(current);
      const x = current % width;
      const y = Math.floor(current / width);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const next = indexOf(nx, ny, width);
        if (!seen[next] && walkable(map[next])) {
          seen[next] = 1;
          queue.push(next);
        }
      }
    }
    components.push(cells);
  }
  return components.sort((a, b) => b.length - a.length);
}

export function findSpawn(map, width, height, components = null) {
  const groups = components || connectedComponents(map, width, height);
  const cells = groups[0] || [];
  if (!cells.length) return null;
  const middle = cells[Math.floor(cells.length / 2)];
  return { x: middle % width, y: Math.floor(middle / width) };
}

export function repairConnectivity(map, width, height, rng = createRandom(1)) {
  let components = connectedComponents(map, width, height);
  let guard = 0;
  while (components.length > 1 && guard++ < 40) {
    const a = components[0];
    const b = components[1];
    const pa = { x: a[Math.floor(a.length / 2)] % width, y: Math.floor(a[Math.floor(a.length / 2)] / width) };
    const pb = { x: b[Math.floor(b.length / 2)] % width, y: Math.floor(b[Math.floor(b.length / 2)] / width) };
    corridor(map, width, pa.x, pa.y, pb.x, pb.y, rng);
    components = connectedComponents(map, width, height);
  }
  return map;
}

export function generateMap(config) {
  const width = clamp(Math.round(Number(config.width) || 40), 8, 128);
  const height = clamp(Math.round(Number(config.height) || 30), 8, 128);
  const algorithm = MAP_ALGORITHMS.includes(config.algorithm) ? config.algorithm : "room-corridor";
  const rng = createRandom(config.seed, `map:${algorithm}`);
  let map;
  let rooms = [];
  if (algorithm === "random") map = randomMap(width, height, rng, config.density ?? 0.46);
  else if (algorithm === "cellular") map = cellularMap(width, height, rng, config.density ?? 0.46, config.iterations ?? 4);
  else if (algorithm === "bsp") ({ map, rooms } = bspMap(width, height, rng, config.minRoomSize ?? 7));
  else if (algorithm === "wfc") map = wfcMap(width, height, rng);
  else if (algorithm === "perlin") map = perlinMap(width, height, rng);
  else if (algorithm === "voronoi") map = voronoiMap(width, height, rng);
  else if (algorithm === "graph") map = graphMap(width, height, rng);
  else ({ map, rooms } = roomCorridorMap(width, height, rng, config.roomCount ?? 8));
  if (config.repair !== false) repairConnectivity(map, width, height, rng);
  const components = connectedComponents(map, width, height);
  const spawn = findSpawn(map, width, height, components);
  if (spawn && map[indexOf(spawn.x, spawn.y, width)] !== FLOOR)
    map[indexOf(spawn.x, spawn.y, width)] = FLOOR;
  const resources = [];
  if (spawn) {
    const floors = [];
    for (let index = 0; index < map.length; index++) if (map[index] === FLOOR) floors.push(index);
    const resourceCount = Math.max(1, Math.round(floors.length * 0.012));
    for (let i = 0; i < resourceCount; i++) {
      const index = rng.pick(floors);
      resources.push({
        x: index % width,
        y: Math.floor(index / width),
        kind: rng.pick(["gold", "herb", "crystal"]),
      });
    }
  }
  return {
    kind: "map",
    algorithm,
    width,
    height,
    map: Array.from(map),
    rooms,
    spawn,
    resources,
    seed: config.seed,
    values: config,
    components: components.map((cells) => cells.length),
    stats: mapStats(map, width, height),
  };
}

export function mapStats(map, width, height) {
  let floor = 0;
  let water = 0;
  let wall = 0;
  for (const value of map) {
    if (value === FLOOR || value === ROUGH) floor++;
    else if (value === WATER) water++;
    else wall++;
  }
  return {
    cells: width * height,
    floor,
    water,
    wall,
    floorRatio: floor / Math.max(1, width * height),
  };
}

export function validateMap(mapObject) {
  const { map, width, height, spawn } = mapObject;
  const issues = [];
  const components = connectedComponents(map, width, height);
  if (!spawn) issues.push({ level: "error", message: "The map has no spawn point." });
  else if (!(map[indexOf(spawn.x, spawn.y, width)] === FLOOR || map[indexOf(spawn.x, spawn.y, width)] === ROUGH))
    issues.push({ level: "error", message: "The spawn point is not on walkable terrain." });
  if (components.length > 1)
    issues.push({
      level: "error",
      message: `${components.length - 1} walkable regions are disconnected.`,
    });
  const floorCount = map.filter((value) => value === FLOOR || value === ROUGH).length;
  if (floorCount < 8) issues.push({ level: "error", message: "The map has too little walkable space." });
  if (spawn) {
    const reachable = new Set(components[0] || []);
    const unreachableObjectives = (mapObject.resources || []).filter(
      (resource) => !reachable.has(indexOf(resource.x, resource.y, width)),
    );
    if (unreachableObjectives.length)
      issues.push({
        level: "warning",
        message: `${unreachableObjectives.length} resources are unreachable from the spawn.`,
      });
  }
  for (let x = 0; x < width; x++)
    if (map[indexOf(x, 0, width)] !== WALL || map[indexOf(x, height - 1, width)] !== WALL)
      issues.push({ level: "warning", message: "The map border is not sealed." });
  return {
    valid: !issues.some((issue) => issue.level === "error"),
    issues,
    stats: mapStats(map, width, height),
    regions: components.length,
  };
}

export const MAP_LEGEND = [
  { value: WALL, name: "Wall / void", color: "#38445f" },
  { value: FLOOR, name: "Floor", color: "#a57c5b" },
  { value: WATER, name: "Water", color: "#46787d" },
  { value: ROUGH, name: "Rough ground", color: "#53785b" },
];