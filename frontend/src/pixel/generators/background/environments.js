// Environment-specific generators: village, city, interior, dungeon, fantasy.
import {
  ATMOSPHERE,
  TERRAIN_COLORS,
  drawBuilding,
  drawBush,
  drawCaveWalls,
  drawCrystals,
  drawFence,
  drawFireflies,
  drawFloatingIsland,
  drawFlowers,
  drawFurniture,
  drawGround,
  drawHillBand,
  drawInterior,
  drawLamp,
  drawLava,
  drawPetals,
  drawRock,
  drawSkyline,
  drawSnow,
  drawTree,
  drawVines,
  drawWater,
  mountainProfile,
  drawMountainBand,
} from "./terrain.js";
import {
  applyFog,
  applyGrain,
  applyVignette,
  lightRays,
} from "./composition.js";
import { skyLayer, weatherLayer } from "./landscapes.js";

function grassTufts(paint, rng, count, baseline) {
  const W = paint.grid.width;
  const H = paint.grid.height;
  for (let i = 0; i < count; i++) {
    const x = rng.float(0, W);
    const y = baseline * H + rng.float(0, H * 0.12);
    paint.grid.line(x, y, x + rng.int(-1, 1), y - rng.int(1, 3), paint.color("#89aa75"));
  }
}

export function villagePlan(shared) {
  const { values } = shared;
  const colors = TERRAIN_COLORS.village;
  const sky = skyLayer(shared);
  const far = {
    key: "far",
    name: "Distant fields",
    ratio: 0.16,
    opacity: 1,
    blend: "source-over",
    fog: 0.35,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("village-far");
      const profile = mountainProfile(W, {
        baseline: values.horizon + 0.1,
        amplitude: 0.1 + (values.mountainHeight / 100) * 0.24,
        frequency: 2.1,
        octaves: 3,
        seed: shared.seed + 5,
        period: values.seamless ? W : 0,
        height: H,
      });
      drawMountainBand(paint, profile, {
        color: colors.far,
        snow: values.snowCaps,
        fog: 0.25,
        seed: shared.seed,
        height: H,
      });
      drawHillBand(paint, {
        baseline: values.horizon + 0.2,
        amplitude: 0.06,
        frequency: 2.8,
        seed: shared.seed + 8,
        colors: [colors.mid, colors.near, "#7e9a74"],
        period: values.seamless ? W : 0,
        height: H,
      });
      for (let i = 0; i < Math.round(values.vegetation / 14); i++)
        drawTree(paint, rng.float(0, W), H * (values.horizon + 0.26), H * rng.float(0.06, 0.13), {
          style: "oak",
          seed: shared.seed + i,
          rng,
        });
      applyFog(paint.grid, paint.palette, {
        color: ATMOSPHERE[values.timeOfDay]?.tint || "#cfe8f0",
        amount: 0.22,
        seed: shared.seed,
      });
    },
  };
  const mid = {
    key: "mid",
    name: "Village houses",
    ratio: 0.38,
    opacity: 1,
    blend: "source-over",
    fog: 0.14,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("village-mid");
      const count = Math.max(2, Math.round(values.buildingDensity / 18));
      const baseline = H * Math.min(0.9, values.horizon + 0.24);
      for (let i = 0; i < count; i++) {
        const slot = W / count;
        const houseW = slot * rng.float(0.62, 0.92);
        const houseH = H * rng.float(0.15, 0.3);
        const x = i * slot + (slot - houseW) / 2;
        drawBuilding(paint, x, baseline, houseW, houseH, {
          wall: rng.pick(["#efd3a3", "#fff0d7", "#dc9b72"]),
          roof: rng.pick(["#b95162", "#53785b", "#816594", "#b86e4b"]),
          trim: "#78503e",
          window: values.windowGlow || "#e1b568",
          style: i % 4 === 0 ? "tower" : "cottage",
          seed: shared.seed + i,
        });
      }
      for (let i = 0; i < Math.round(values.treeDensity / 6); i++) {
        const x = rng.int(0, W);
        if (x < W * 0.1 || x > W * 0.9) drawTree(paint, x, baseline + 2, H * rng.float(0.12, 0.24), { style: "oak", seed: shared.seed + i, rng });
      }
      applyFog(paint.grid, paint.palette, { color: "#cfe8f0", amount: 0.1, seed: shared.seed });
    },
  };
  const near = {
    key: "near",
    name: "Street & lamps",
    ratio: 0.68,
    opacity: 1,
    blend: "source-over",
    fog: 0.04,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("village-near");
      const street = Math.round(H * 0.8);
      paint.grid.rect(0, street, W, H - street, paint.color("#8d7c62"));
      for (let y = street; y < H; y += Math.max(3, Math.round(H * 0.035))) {
        paint.grid.rect(0, y, W, 1, paint.color("#6c5b48"));
        for (let x = y % 8 ? 4 : 0; x < W; x += Math.max(6, W * 0.07))
          paint.grid.rect(x, y - 2, 1, 2, paint.color("#6c5b48"));
      }
      // A cobblestone path into the village.
      for (let y = Math.round(H * 0.6); y < H; y++) {
        const t = (y - H * 0.6) / (H * 0.4);
        const pathWidth = 3 + t * W * 0.24;
        const cx = W / 2 + Math.sin(t * 2.4) * W * 0.05;
        paint.grid.rect(cx - pathWidth / 2, y, pathWidth, 1, paint.color("#c2b087"));
        if (y % 3 === 0) paint.grid.set(cx + pathWidth * 0.2, y, paint.color("#efd3a3"));
      }
      for (let i = 0; i < Math.max(2, Math.round(values.buildingDensity / 22)); i++) {
        const x = (i + 0.6) * (W / Math.max(2, Math.round(values.buildingDensity / 22)));
        drawLamp(paint, x, Math.round(H * 0.82), H * 0.24, { glow: values.windowGlow || "#e1b568" });
      }
      if (values.fence) drawFence(paint, W * 0.06, Math.round(H * 0.7), W * 0.36, { color: "#fff0d7" });
      for (let i = 0; i < Math.round(values.bushes / 3); i++)
        drawBush(paint, rng.float(0, W), H * rng.float(0.85, 1), H * rng.float(0.03, 0.08), { seed: shared.seed + i });
      grassTufts(paint, rng, Math.round(values.vegetation / 3), 0.86);
    },
  };
  const fore = {
    key: "fore",
    name: "Flowers & framing",
    ratio: 1,
    opacity: 1,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("village-fore");
      drawFlowers(paint, W * 0.05, H - 1, Math.max(3, Math.round(values.flowers / 4)), { rng });
      drawFlowers(paint, W * 0.82, H - 2, Math.max(2, Math.round(values.flowers / 5)), { rng });
      drawBush(paint, -W * 0.02, H + 1, H * 0.14, { colors: ["#355c4b", "#53785b", "#89aa75"], seed: shared.seed });
      drawBush(paint, W * 1.02, H + 1, H * 0.12, { colors: ["#355c4b", "#53785b", "#89aa75"], seed: shared.seed + 1 });
      if (values.vignette > 0) applyVignette(paint.grid, paint.palette, { strength: values.vignette / 100 });
    },
  };
  return [sky, far, mid, near, fore, weatherLayer(shared)];
}

export function cityPlan(shared) {
  const { values } = shared;
  const colors = TERRAIN_COLORS.city;
  const sky = skyLayer(shared);
  const far = {
    key: "far",
    name: "Distant skyline",
    ratio: 0.14,
    opacity: 1,
    blend: "source-over",
    fog: 0.42,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("city-far");
      drawSkyline(paint, {
        baseline: values.horizon + 0.14,
        density: 0.9,
        colors: [colors.far, "#5d6578", "#7d8791"],
        windowColor: values.windowGlow || "#e1b568",
        rng,
        height: H,
      });
      applyFog(paint.grid, paint.palette, {
        color: ATMOSPHERE[values.timeOfDay]?.tint || "#cfe8f0",
        amount: 0.36,
        seed: shared.seed,
      });
      void W;
    },
  };
  const mid = {
    key: "mid",
    name: "City blocks",
    ratio: 0.38,
    opacity: 1,
    blend: "source-over",
    fog: 0.18,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("city-mid");
      const baseline = H * Math.min(0.86, values.horizon + 0.26);
      const count = Math.max(3, Math.round(values.buildingDensity / 14));
      for (let i = 0; i < count; i++) {
        const bw = W * rng.float(0.07, 0.15);
        const bh = H * rng.float(0.2, 0.48);
        const x = rng.float(0, W - bw);
        const y = baseline - bh;
        paint.grid.rect(x, y, bw, bh, paint.color(rng.pick([colors.mid, "#46506b", "#2f3852"])));
        paint.grid.rect(x, y, bw, 1, paint.color(colors.far));
        for (let wy = y + 3; wy < baseline - 3; wy += 3)
          for (let wx = x + 2; wx < x + bw - 2; wx += 3)
            if (rng.chance(0.38)) paint.grid.set(wx, wy, paint.color(rng.chance(0.2) ? "#ff77a8" : values.windowGlow || "#e1b568"));
        if (rng.chance(0.36)) {
          const signColor = rng.pick(["#ff77a8", "#29adff", "#ffec27", "#00e436"]);
          paint.grid.rect(x + 1, y + bh * 0.2, Math.max(2, bw - 2), Math.max(1, H * 0.012), paint.color(signColor));
        }
      }
      for (let i = 0; i < Math.round(values.vegetation / 20); i++)
        drawTree(paint, rng.float(0, W), baseline, H * rng.float(0.1, 0.18), { style: "oak", seed: shared.seed + i, rng });
      applyFog(paint.grid, paint.palette, { color: "#9aa8c0", amount: 0.1, seed: shared.seed });
    },
  };
  const near = {
    key: "near",
    name: "Street level",
    ratio: 0.68,
    opacity: 1,
    blend: "source-over",
    fog: 0.03,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("city-near");
      const road = Math.round(H * 0.78);
      paint.grid.rect(0, road, W, H - road, paint.color("#38323b"));
      paint.grid.rect(0, road, W, 1, paint.color("#8b96a8"));
      for (let x = 0; x < W; x += Math.max(6, W * 0.08))
        paint.grid.rect(x, road + (H - road) * 0.5, Math.max(3, W * 0.035), 1, paint.color("#c2c3c7"));
      for (let i = 0; i < 4; i++) {
        const x = rng.float(0, W);
        drawLamp(paint, x, road, H * 0.22, { glow: values.windowGlow || "#e1b568", color: "#5d6578" });
      }
      for (let i = 0; i < 3; i++) {
        const x = rng.float(0, W);
        const y = road + (H - road) * rng.float(0.2, 0.7);
        paint.grid.rect(x, y, W * 0.16, H * 0.035, paint.color(rng.pick(["#b95162", "#638fba", "#e1b568"])));
        paint.grid.rect(x + W * 0.04, y - H * 0.02, W * 0.08, H * 0.03, paint.color("#1d2b53"));
        paint.grid.rect(x + W * 0.020, y + H * 0.01, W * 0.02, H * 0.015, paint.color("#aebccc"));
        paint.grid.rect(x + W * 0.12, y + H * 0.01, W * 0.02, H * 0.015, paint.color("#aebccc"));
      }
      grassTufts(paint, rng, 6, 0.93);
    },
  };
  const fore = {
    key: "fore",
    name: "Foreground framing",
    ratio: 1,
    opacity: 1,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const H = paint.grid.height;
      const W = paint.grid.width;
      paint.grid.rect(0, H - Math.max(2, H * 0.05), W, Math.max(2, H * 0.05), paint.color("#151222"));
      for (let x = 0; x < W; x += Math.max(5, W * 0.05)) paint.grid.rect(x, H - Math.max(2, H * 0.05), Math.max(2, W * 0.012), Math.max(3, H * 0.09), paint.color("#151222"));
      if (values.vignette > 0) applyVignette(paint.grid, paint.palette, { strength: values.vignette / 100 });
    },
  };
  return [sky, far, mid, near, fore, weatherLayer(shared)];
}

export function interiorPlan(shared) {
  const { values } = shared;
  const room = values.roomStyle || "cafe";
  const time = values.timeOfDay || "day";
  const walls = {
    key: "walls",
    name: "Walls & window",
    ratio: 0.06,
    opacity: 1,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("walls");
      drawInterior(paint, {
        wall: room === "library" ? "#efd3a3" : room === "bedroom" ? "#df8da3" : "#fff0d7",
        wallShade: room === "library" ? "#a57c5b" : "#efd3a3",
        floor: "#a57c5b",
        floorLine: "#78503e",
        trim: "#78503e",
        windowColor: time === "night" ? "#38445f" : "#a5d5df",
        time,
        seed: shared.seed,
      });
      // Wallpaper stripes or bookshelf backing.
      if (room === "bedroom" || room === "living")
        for (let x = 0; x < W; x += Math.max(5, W * 0.045)) paint.grid.rect(x, 0, 1, Math.round(H * 0.6), paint.color("#f5c4cf"));
      if (room === "cafe")
        for (let x = 0; x < W; x += Math.max(7, W * 0.07))
          paint.grid.rect(x, Math.round(H * 0.08), Math.max(2, W * 0.025), Math.round(H * 0.34), paint.color("#df8da3"));
      if (room === "library") drawVines(paint, { count: 3, rng });
      if (time === "night" || time === "dawn" || time === "dusk")
        for (let y = 0; y < H * 0.5; y++)
          for (let x = 0; x < W; x++) {
            if ((x + y * 2) % 17 === 0 && paint.grid.get(x, y) >= 0)
              paint.grid.set(x, y, paint.color("#e1b568"));
          }
      void ATMOSPHERE;
    },
  };
  const furniture = {
    key: "furniture",
    name: "Furniture & decor",
    ratio: 0.24,
    opacity: 1,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("furniture");
      drawFurniture(paint, {
        style: "bookshelf",
        x: W * 0.16,
        y: H * 0.63,
        width: W * 0.24,
        color: "#714735",
        rng,
      });
      drawFurniture(paint, {
        style: "bookshelf",
        x: W * 0.84,
        y: H * 0.63,
        width: W * 0.22,
        color: "#714735",
        rng,
      });
      if (room === "cafe" || room === "living") {
        drawFurniture(paint, { style: "table", x: W * 0.5, y: H * 0.7, width: W * 0.3, rng });
        drawFurniture(paint, { style: "chair", x: W * 0.3, y: H * 0.72, rng });
        drawFurniture(paint, { style: "chair", x: W * 0.62, y: H * 0.72, rng });
        drawFurniture(paint, { style: "lamp", x: W * 0.5, y: H * 0.74, rng });
      }
      if (room === "library") {
        drawFurniture(paint, { style: "table", x: W * 0.5, y: H * 0.75, width: W * 0.36, rng });
        drawFurniture(paint, { style: "chair", x: W * 0.34, y: H * 0.77, rng });
      }
      if (room === "bedroom") {
        drawFurniture(paint, { style: "bed", x: W * 0.5, y: H * 0.73, width: W * 0.42, rng });
        drawFurniture(paint, { style: "lamp", x: W * 0.76, y: H * 0.72, rng });
      }
      drawFurniture(paint, { style: "painting", x: W * 0.5, y: H * 0.27, width: W * 0.26, rng });
      if (values.flowers > 0) drawFlowers(paint, W * 0.43, H * 0.68, 3, { rng });
    },
  };
  const floor = {
    key: "floor",
    name: "Floor & foreground",
    ratio: 1,
    opacity: 1,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("floor");
      paint.grid.ellipse(W * 0.5, H * 0.9, W * 0.32, H * 0.09, paint.color("#b95162"));
      paint.grid.ellipse(W * 0.5, H * 0.9, W * 0.27, H * 0.07, paint.color("#df8da3"));
      paint.grid.rect(W * 0.24, H * 0.88, W * 0.52, 1, paint.color("#f5c4cf"));
      // A near table edge anchors the foreground.
      paint.grid.rect(-2, H * 0.92, W + 4, H * 0.08, paint.color("#78503e"));
      paint.grid.rect(-2, H * 0.92, W + 4, 1, paint.color("#dc9b72"));
      for (let x = 0; x < W; x += Math.max(6, W * 0.06)) paint.grid.rect(x, H * 0.92, 1, H * 0.06, paint.color("#5b3a2e"));
      drawBush(paint, W * 0.92, H * 0.98, H * 0.06, { colors: ["#354f45", "#53785b", "#89aa75"], seed: shared.seed });
      if (values.vignette > 0) applyVignette(paint.grid, paint.palette, { strength: values.vignette / 100 });
      void rng;
    },
  };
  const fx = {
    key: "fx",
    name: "Interior atmosphere",
    ratio: 1.1,
    opacity: 0.85,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("interior-fx");
      lightRays(paint, { count: 3, opacity: 0.1 });
      for (let i = 0; i < Math.round(W * 0.05); i++)
        paint.grid.set(rng.int(0, W - 1), rng.int(0, H - 1), paint.color(rng.chance(0.5) ? "#fff0d7" : "#e1b568"));
      if (time === "night" || time === "dusk")
        drawFireflies(paint, { count: Math.round(W * 0.02), rng });
    },
  };
  return [walls, furniture, floor, fx];
}

export function dungeonPlan(shared) {
  const { values } = shared;
  const depth = {
    key: "depth",
    name: "Cavern depths",
    ratio: 0.08,
    opacity: 1,
    blend: "source-over",
    fog: 0.2,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      paint.verticalRamp(0, 0, W, H, [
        { position: 0, color: "#080b18", opacity: 1 },
        { position: 0.55, color: "#141a2e", opacity: 1 },
        { position: 1, color: "#23283f", opacity: 1 },
      ]);
      const rng = shared.rngFor("depth");
      for (let i = 0; i < Math.round(values.crystals / 2); i++) {
        const x = rng.int(0, W);
        const y = H * rng.float(0.35, 0.7);
        paint.grid.triangle(x - 2, y, x + 2, y, x, y - rng.int(3, 8), paint.color(rng.chance(0.5) ? "#29adff" : "#816594"));
      }
      if (values.caveFeature === "lava")
        paint.grid.rect(0, H * 0.88, W, H * 0.12, paint.color("#7e2553"));
      for (let i = 0; i < 10; i++)
        paint.grid.set(rng.int(0, W - 1), rng.int(0, H * 0.4), paint.color("#5d6578"));
      void ATMOSPHERE;
    },
  };
  const walls = {
    key: "walls",
    name: "Cave walls & crystals",
    ratio: 0.35,
    opacity: 1,
    blend: "source-over",
    fog: 0.06,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("dungeon-walls");
      drawCaveWalls(paint, {
        ceiling: 0.12,
        floor: 0.82,
        seed: shared.seed,
        period: values.seamless ? W : 0,
        colors: ["#0d1020", "#1b2136", "#323a55", "#5d6578"],
      });
      if (values.crystals > 0) {
        drawCrystals(paint, {
          count: Math.round(values.crystals),
          baseline: 0.84,
          colors: ["#29adff", "#a5d5df", "#fffaf0"],
          rng,
          seed: shared.seed,
        });
      }
      for (let i = 0; i < Math.round(values.torches || 0); i++)
        drawLamp(paint, rng.float(0, W), Math.round(H * 0.8), H * 0.2, { glow: "#ffa300", color: "#38323b" });
      drawVines(paint, { count: Math.round(values.vines || 0), rng });
      if (values.caveFeature === "water") drawWater(paint, { baseline: 0.82, color: "#1d2b53", light: "#46787d", highlight: "#6aa9b0", height: H, period: values.seamless ? W : 0 });
    },
  };
  const floor = {
    key: "floor",
    name: "Floor & hazards",
    ratio: 0.8,
    opacity: 1,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("dungeon-floor");
      if (values.caveFeature === "lava") {
        drawLava(paint, { baseline: 0.78, seed: shared.seed });
        for (let i = 0; i < 8; i++) drawRock(paint, rng.float(0, W), H * rng.float(0.78, 0.9), H * rng.float(0.04, 0.1), { seed: shared.seed + i });
      } else {
        drawGround(paint, { baseline: 0.84, color: "#2a2b3d", trim: "#5d6578", accent: "#8b96a8", rng, seed: shared.seed, flowers: false });
        for (let i = 0; i < Math.round(values.rocks / 2); i++)
          drawRock(paint, rng.float(0, W), H * rng.float(0.86, 1), H * rng.float(0.04, 0.12), { seed: shared.seed + i });
        for (let i = 0; i < Math.round(values.crystals / 3); i++)
          drawCrystals(paint, { count: 1, baseline: 0.9, rng, seed: shared.seed + i });
      }
      if (values.vignette > 0) applyVignette(paint.grid, paint.palette, { strength: values.vignette / 100 });
    },
  };
  const fx = {
    key: "fx",
    name: "Embers & mist",
    ratio: 1.15,
    opacity: 0.85,
    blend: "lighter",
    fog: 0,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("dungeon-fx");
      for (let i = 0; i < Math.round(W * 0.08); i++)
        paint.grid.set(
          rng.int(0, W - 1),
          rng.int(Math.round(H * 0.2), H - 1),
          paint.color(rng.chance(0.5) ? "#ffa300" : "#ffec27"),
        );
      drawFireflies(paint, { count: Math.round(W * 0.03), color: "#29adff", rng });
    },
  };
  return [depth, walls, floor, fx];
}

export function fantasyPlan(shared) {
  const { values } = shared;
  const sky = skyLayer(shared);
  const far = {
    key: "far",
    name: "Floating kingdom",
    ratio: 0.14,
    opacity: 1,
    blend: "source-over",
    fog: 0.42,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("fantasy-far");
      const profile = mountainProfile(W, {
        baseline: values.horizon + 0.1,
        amplitude: 0.12 + (values.mountainHeight / 100) * 0.28,
        frequency: 1.5,
        octaves: 3,
        seed: shared.seed + 7,
        period: values.seamless ? W : 0,
        height: H,
      });
      drawMountainBand(paint, profile, {
        color: "#4a5f7a",
        snow: true,
        fog: 0.3,
        seed: shared.seed,
        height: H,
      });
      for (let i = 0; i < Math.max(1, Math.round(values.islands / 2)); i++) {
        const x = rng.float(W * 0.1, W * 0.9);
        const y = H * rng.float(0.2, 0.4);
        drawFloatingIsland(paint, x, y, W * rng.float(0.12, 0.24), H * rng.float(0.1, 0.2), {
          grass: "#89aa75",
          rock: "#714735",
          waterfall: rng.chance(0.4),
          seed: shared.seed + i,
        });
      }
      drawBuilding(paint, W * 0.68, H * 0.38, W * 0.14, H * 0.2, {
        wall: "#c2c3c7",
        roof: "#816594",
        trim: "#5d6578",
        window: "#e1b568",
        style: "castle",
        seed: shared.seed,
      });
      applyFog(paint.grid, paint.palette, { color: "#b7a0c9", amount: 0.26, seed: shared.seed });
    },
  };
  const mid = {
    key: "mid",
    name: "Enchanted isles",
    ratio: 0.38,
    opacity: 1,
    blend: "source-over",
    fog: 0.16,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("fantasy-mid");
      for (let i = 0; i < Math.max(1, Math.round(values.islands)); i++) {
        const x = rng.float(0, W);
        const y = H * rng.float(0.42, 0.68);
        drawFloatingIsland(paint, x, y, W * rng.float(0.16, 0.34), H * rng.float(0.12, 0.24), {
          grass: "#89aa75",
          rock: "#714735",
          waterfall: rng.chance(0.55),
          seed: shared.seed + i,
        });
        if (rng.chance(0.7))
          drawTree(paint, x, y - 2, H * rng.float(0.08, 0.16), {
            style: rng.chance(0.5) ? "fantasy" : "sakura",
            seed: shared.seed + i,
            rng,
          });
      }
      applyFog(paint.grid, paint.palette, { color: "#b7a0c9", amount: 0.1, seed: shared.seed });
    },
  };
  const near = {
    key: "near",
    name: "Cliff garden",
    ratio: 0.7,
    opacity: 1,
    blend: "source-over",
    fog: 0.05,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("fantasy-near");
      drawGround(paint, {
        baseline: 0.8,
        color: "#53785b",
        trim: "#89aa75",
        accent: "#b7cba2",
        rng,
        seed: shared.seed,
        seamless: values.seamless,
        flowers: true,
      });
      for (let i = 0; i < Math.max(1, Math.round(values.treeDensity / 12)); i++)
        drawTree(paint, rng.float(0, W), H * rng.float(0.82, 0.95), H * rng.float(0.18, 0.34), {
          style: rng.pick(["fantasy", "sakura", "oak"]),
          seed: shared.seed + i,
          rng,
        });
      for (let i = 0; i < Math.round(values.crystals / 2); i++)
        drawCrystals(paint, { count: 1, baseline: 0.9, colors: ["#b45fc1", "#ffd0e8", "#fffaf0"], rng, seed: shared.seed + i });
      drawFlowers(paint, W * 0.1, H - 2, Math.max(3, Math.round(values.flowers / 3)), { colors: ["#f5c4cf", "#cfa8e8", "#fffaf0"], rng });
    },
  };
  const fore = {
    key: "fore",
    name: "Foreground branches",
    ratio: 1,
    opacity: 1,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("fantasy-fore");
      const ramp = paint.ramp("#354f45", 4);
      paint.grid.line(-4, H * 0.1, W * 0.3, H * 0.22, ramp[1], 2);
      paint.grid.line(-4, H * 0.1, W * 0.18, H * 0.3, ramp[0], 1);
      for (let i = 0; i < 5; i++)
        paint.grid.ellipse(W * rng.float(0.02, 0.18), H * rng.float(0.2, 0.34), W * 0.05, H * 0.03, ramp[1]);
      drawBush(paint, -W * 0.03, H + 1, H * 0.16, { colors: ["#243f3b", "#354f45", "#53785b"], seed: shared.seed });
      drawBush(paint, W * 1.03, H + 1, H * 0.18, { colors: ["#243f3b", "#354f45", "#53785b"], seed: shared.seed + 1 });
      if (values.vignette > 0) applyVignette(paint.grid, paint.palette, { strength: values.vignette / 100 });
      void rng;
    },
  };
  const fx = {
    key: "fx",
    name: "Magic motes",
    ratio: 1.2,
    opacity: 0.9,
    blend: "lighter",
    fog: 0,
    draw(paint) {
      const W = paint.grid.width;
      const rng = shared.rngFor("fantasy-fx");
      for (let i = 0; i < Math.round(W * 0.08); i++)
        paint.grid.set(
          rng.int(0, W - 1),
          rng.int(0, paint.grid.height - 1),
          paint.color(rng.pick(["#ffd0e8", "#cfa8e8", "#fffaf0", "#ffec27"])),
        );
      if (values.weather === "petals") drawPetals(paint, { count: Math.round(W * 0.15), rng });
      if (values.weather === "snow") drawSnow(paint, { count: Math.round(W * 0.12), rng });
    },
  };
  return [sky, far, mid, near, fore, fx];
}

// Keep exports of a few helpers used by future environment extensions.
export { applyGrain, applyFog };