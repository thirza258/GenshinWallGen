// Additional environment plans for the advanced Background Studio.
import {
  ATMOSPHERE,
  TERRAIN_COLORS,
  drawBirds,
  drawBuilding,
  drawBush,
  drawFence,
  drawFireflies,
  drawFlowers,
  drawForest,
  drawGround,
  drawHillBand,
  drawLamp,
  drawMountainBand,
  drawMoon,
  drawPetals,
  drawRain,
  drawRock,
  drawSky,
  drawSkyline,
  drawSnow,
  drawSun,
  drawTree,
  drawWater,
  mountainProfile,
} from "./terrain.js";
import { applyFog, applyGrain, applyVignette, lightRays } from "./composition.js";
import { skyLayer, weatherLayer } from "./landscapes.js";

function desertPlan(shared) {
  const { values } = shared;
  const sky = skyLayer(shared);
  const far = {
    key: "far",
    name: "Distant dunes",
    ratio: 0.16,
    opacity: 1,
    blend: "source-over",
    fog: 0.3,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("desert-far");
      const profile = mountainProfile(W, {
        baseline: values.horizon + 0.14,
        amplitude: 0.08 + (values.mountainHeight / 100) * 0.14,
        frequency: 1.6,
        octaves: 3,
        seed: shared.seed + 3,
        period: values.seamless ? W : 0,
        height: H,
      });
      drawMountainBand(paint, profile, {
        color: "#c79b68",
        snow: false,
        fog: 0.2,
        seed: shared.seed,
        height: H,
      });
      for (let i = 0; i < Math.round(values.vegetation / 18); i++)
        drawTree(paint, rng.float(0, W), H * (values.horizon + 0.2), H * rng.float(0.04, 0.1), {
          style: "dead",
          seed: shared.seed + i,
          rng,
        });
    },
  };
  const mid = {
    key: "mid",
    name: "Sand dunes",
    ratio: 0.38,
    opacity: 1,
    blend: "source-over",
    fog: 0.12,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      drawHillBand(paint, {
        baseline: 0.72,
        amplitude: 0.1,
        frequency: 1.8,
        seed: shared.seed + 11,
        colors: ["#a96c50", "#dc9b72", "#efd3a3"],
        period: values.seamless ? W : 0,
        height: H,
      });
      const rng = shared.rngFor("desert-mid");
      for (let i = 0; i < Math.round(values.rocks / 2); i++)
        drawRock(paint, rng.float(0, W), H * 0.82, H * rng.float(0.05, 0.1), {
          colors: ["#8f6a50", "#c79b68", "#efd3a3"],
          seed: shared.seed + i,
        });
      // Cacti.
      for (let i = 0; i < Math.round(values.vegetation / 9); i++) {
        const x = rng.float(0, W);
        const y = H * 0.84;
        const h = H * rng.float(0.08, 0.18);
        paint.grid.rect(x, y - h, Math.max(1, W * 0.018), h, paint.color("#53785b"));
        paint.grid.rect(x - W * 0.03, y - h * 0.65, W * 0.03, Math.max(1, h * 0.3), paint.color("#53785b"));
        paint.grid.rect(x + W * 0.018, y - h * 0.8, W * 0.03, Math.max(1, h * 0.25), paint.color("#53785b"));
        paint.grid.set(x, y - h, paint.color("#89aa75"));
      }
    },
  };
  const near = {
    key: "near",
    name: "Desert floor",
    ratio: 0.7,
    opacity: 1,
    blend: "source-over",
    fog: 0.04,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("desert-near");
      drawGround(paint, {
        baseline: 0.86,
        color: "#c79b68",
        trim: "#dc9b72",
        accent: "#efd3a3",
        rng,
        seed: shared.seed,
        seamless: values.seamless,
        flowers: false,
      });
      for (let i = 0; i < Math.round(values.rocks); i++)
        drawRock(paint, rng.float(0, W), H * rng.float(0.9, 1), H * rng.float(0.04, 0.09), {
          colors: ["#8f6a50", "#c79b68", "#efd3a3"],
          seed: shared.seed + i,
        });
      drawBush(paint, W * 0.2, H + 1, H * 0.05, { colors: ["#6b6b3f", "#9a9457", "#c2b087"], seed: shared.seed });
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
      const W = paint.grid.width;
      const H = paint.grid.height;
      drawRock(paint, -W * 0.02, H + 2, H * 0.14, { colors: ["#714735", "#a96c50", "#dc9b72"], seed: shared.seed });
      drawRock(paint, W * 1.02, H + 2, H * 0.16, { colors: ["#714735", "#a96c50", "#dc9b72"], seed: shared.seed + 1 });
      if (values.vignette > 0) applyVignette(paint.grid, paint.palette, { strength: values.vignette / 100 });
    },
  };
  return [sky, far, mid, near, fore, weatherLayer(shared)];
}

function snowfieldPlan(shared) {
  const { values } = shared;
  const sky = skyLayer(shared);
  const far = {
    key: "far",
    name: "Snow mountains",
    ratio: 0.16,
    opacity: 1,
    blend: "source-over",
    fog: 0.35,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const profile = mountainProfile(W, {
        baseline: values.horizon + 0.1,
        amplitude: 0.12 + (values.mountainHeight / 100) * 0.32,
        frequency: 1.8,
        octaves: 4,
        seed: shared.seed + 7,
        period: values.seamless ? W : 0,
        height: H,
      });
      drawMountainBand(paint, profile, {
        color: "#aebccc",
        snow: true,
        snowColor: "#fffaf0",
        fog: 0.25,
        seed: shared.seed,
        height: H,
      });
      const rng = shared.rngFor("snow-far");
      for (let i = 0; i < Math.round(values.treeDensity / 10); i++)
        drawTree(paint, rng.float(0, W), H * (values.horizon + 0.2), H * rng.float(0.08, 0.18), {
          style: "pine",
          seed: shared.seed + i,
          rng,
        });
    },
  };
  const mid = {
    key: "mid",
    name: "Snow forest",
    ratio: 0.38,
    opacity: 1,
    blend: "source-over",
    fog: 0.18,
    draw(paint) {
      const H = paint.grid.height;
      const rng = shared.rngFor("snow-mid");
      drawForest(paint, {
        baseline: 0.82,
        density: values.treeDensity,
        minHeight: H * 0.12,
        maxHeight: H * 0.26,
        style: "pine",
        rng,
        colors: ["#31584c", "#4f7d5e", "#a9c08e", "#e8eee8"],
        seed: shared.seed,
        seamless: values.seamless,
      });
      drawGround(paint, {
        baseline: 0.84,
        color: "#e8eee8",
        trim: "#fffaf0",
        accent: "#c2ccd8",
        rng,
        seed: shared.seed,
        seamless: values.seamless,
        flowers: false,
      });
    },
  };
  const near = {
    key: "near",
    name: "Snowfield",
    ratio: 0.7,
    opacity: 1,
    blend: "source-over",
    fog: 0.04,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("snow-near");
      drawGround(paint, {
        baseline: 0.82,
        color: "#f4f8f5",
        trim: "#fffaf0",
        accent: "#dce8ee",
        rng,
        seed: shared.seed,
        seamless: values.seamless,
        flowers: false,
      });
      for (let i = 0; i < Math.round(values.rocks / 2); i++)
        drawRock(paint, rng.float(0, W), H * rng.float(0.86, 0.98), H * rng.float(0.04, 0.09), {
          colors: ["#8b96a8", "#c2ccd8", "#fffaf0"],
          seed: shared.seed + i,
        });
      for (let i = 0; i < Math.round(values.treeDensity / 14); i++)
        drawTree(paint, rng.float(0, W), H * rng.float(0.88, 0.98), H * rng.float(0.14, 0.28), {
          style: "pine",
          seed: shared.seed + i,
          rng,
        });
    },
  };
  const fore = {
    key: "fore",
    name: "Foreground snow",
    ratio: 1,
    opacity: 1,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      drawBush(paint, -W * 0.02, H + 1, H * 0.08, { colors: ["#8b96a8", "#c2ccd8", "#fffaf0"], seed: shared.seed });
      drawBush(paint, W * 1.02, H + 1, H * 0.1, { colors: ["#8b96a8", "#c2ccd8", "#fffaf0"], seed: shared.seed + 1 });
      if (values.vignette > 0) applyVignette(paint.grid, paint.palette, { strength: values.vignette / 100 });
    },
  };
  return [sky, far, mid, near, fore, weatherLayer(shared)];
}

function oceanPlan(shared) {
  const { values } = shared;
  const sky = skyLayer(shared);
  const far = {
    key: "far",
    name: "Horizon",
    ratio: 0.12,
    opacity: 1,
    blend: "source-over",
    fog: 0.3,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      drawWater(paint, {
        baseline: Math.min(0.55, values.horizon + 0.02),
        color: "#46787d",
        light: "#6aa9b0",
        highlight: "#a5d5df",
        seed: shared.seed,
        height: H,
        period: values.seamless ? W : 0,
      });
    },
  };
  const mid = {
    key: "mid",
    name: "Open sea",
    ratio: 0.38,
    opacity: 1,
    blend: "source-over",
    fog: 0.12,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      drawWater(paint, {
        baseline: 0.55,
        color: "#46787d",
        light: "#6aa9b0",
        highlight: "#a5d5df",
        seed: shared.seed + 3,
        height: H,
        period: values.seamless ? W : 0,
      });
      const rng = shared.rngFor("ocean-mid");
      for (let i = 0; i < Math.round(values.islands); i++) {
        const x = rng.float(0, W);
        const y = H * rng.float(0.58, 0.68);
        drawRock(paint, x, y, H * rng.float(0.04, 0.1), {
          colors: ["#5d6578", "#8b96a8", "#c2c3c7"],
          seed: shared.seed + i,
        });
      }
      // A tiny sailboat.
      if (values.vegetation > 20) {
        const bx = W * 0.68;
        const by = H * 0.66;
        paint.grid.rect(bx - 4, by, 9, 1, paint.color("#78503e"));
        paint.grid.line(bx, by - 1, bx, by - 12, paint.color("#5b3a2e"));
        paint.grid.triangle(bx + 1, by - 12, bx + 7, by - 2, bx + 1, by - 2, paint.color("#fffaf0"));
      }
    },
  };
  const near = {
    key: "near",
    name: "Waves",
    ratio: 0.7,
    opacity: 1,
    blend: "source-over",
    fog: 0.03,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      drawWater(paint, {
        baseline: 0.72,
        color: "#46787d",
        light: "#6aa9b0",
        highlight: "#a5d5df",
        seed: shared.seed + 9,
        height: H,
        period: values.seamless ? W : 0,
      });
      const rng = shared.rngFor("ocean-near");
      for (let i = 0; i < 12; i++) {
        const x = rng.int(0, W);
        const y = H * rng.float(0.74, 0.98);
        paint.grid.rect(x, y, rng.int(2, 6), 1, paint.color("#fffaf0"));
      }
    },
  };
  const fore = {
    key: "fore",
    name: "Foreground water",
    ratio: 1,
    opacity: 1,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      for (let i = 0; i < 18; i++) {
        const x = (i * 37) % W;
        const y = H * 0.86 + ((i * 11) % Math.max(2, H * 0.12));
        paint.grid.rect(x, y, 4, 1, paint.color("#a5d5df"));
      }
      if (values.vignette > 0) applyVignette(paint.grid, paint.palette, { strength: values.vignette / 100 });
    },
  };
  return [sky, far, mid, near, fore, weatherLayer(shared)];
}

function islandPlan(shared) {
  const { values } = shared;
  const sky = skyLayer(shared);
  const far = {
    key: "far",
    name: "Distant isles",
    ratio: 0.14,
    opacity: 1,
    blend: "source-over",
    fog: 0.35,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("island-far");
      for (let i = 0; i < Math.round(values.islands); i++) {
        const x = rng.float(0, W);
        const y = H * rng.float(0.35, 0.48);
        paint.grid.ellipse(x, y, W * rng.float(0.05, 0.12), H * rng.float(0.02, 0.05), paint.color("#7e9a74"));
        paint.grid.rect(x - W * 0.03, y, W * 0.06, H * 0.03, paint.color("#714735"));
      }
      applyFog(paint.grid, paint.palette, { color: "#cfe8f0", amount: 0.25, seed: shared.seed });
    },
  };
  const mid = {
    key: "mid",
    name: "Tropical isle",
    ratio: 0.38,
    opacity: 1,
    blend: "source-over",
    fog: 0.14,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("island-mid");
      drawWater(paint, {
        baseline: 0.72,
        color: "#46787d",
        light: "#6aa9b0",
        highlight: "#a5d5df",
        seed: shared.seed,
        height: H,
        period: values.seamless ? W : 0,
      });
      const cx = W / 2;
      const cy = H * 0.68;
      paint.grid.ellipse(cx, cy, W * 0.3, H * 0.08, paint.color("#efd3a3"));
      paint.grid.ellipse(cx, cy + 1, W * 0.28, H * 0.05, paint.color("#ffe9c7"));
      for (let i = 0; i < Math.round(values.treeDensity / 10); i++) {
        const x = cx + rng.float(-W * 0.24, W * 0.24);
        const y = cy - H * 0.01;
        drawTree(paint, x, y, H * rng.float(0.14, 0.3), {
          style: rng.chance(0.5) ? "oak" : "sakura",
          seed: shared.seed + i,
          rng,
        });
      }
      for (let i = 0; i < Math.round(values.rocks / 2); i++)
        drawRock(paint, cx + rng.float(-W * 0.3, W * 0.3), cy + 2, H * rng.float(0.03, 0.07), {
          colors: ["#5d6578", "#8b96a8", "#c2c3c7"],
          seed: shared.seed + i,
        });
    },
  };
  const near = {
    key: "near",
    name: "Shore & palms",
    ratio: 0.7,
    opacity: 1,
    blend: "source-over",
    fog: 0.03,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      drawWater(paint, {
        baseline: 0.8,
        color: "#46787d",
        light: "#6aa9b0",
        highlight: "#a5d5df",
        seed: shared.seed + 6,
        height: H,
        period: values.seamless ? W : 0,
      });
      paint.grid.rect(0, Math.round(H * 0.93), W, H, paint.color("#efd3a3"));
      const rng = shared.rngFor("island-near");
      for (let i = 0; i < 4; i++) {
        const x = rng.float(0, W);
        const baseY = H * 0.94;
        const h = H * rng.float(0.15, 0.26);
        paint.grid.rect(x, baseY - h, Math.max(1, W * 0.02), h, paint.color("#78503e"));
        for (let leaf = 0; leaf < 5; leaf++) {
          const angle = (leaf / 5) * Math.PI;
          paint.grid.line(x, baseY - h, x + Math.cos(angle) * W * 0.07, baseY - h - Math.sin(angle) * H * 0.03, paint.color("#53785b"), 2);
        }
      }
    },
  };
  const fore = {
    key: "fore",
    name: "Foreground foam",
    ratio: 1,
    opacity: 1,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      for (let i = 0; i < 14; i++)
        paint.grid.rect((i * 29) % W, H - 2 - (i % 3), 5, 1, paint.color("#fffaf0"));
      if (values.vignette > 0) applyVignette(paint.grid, paint.palette, { strength: values.vignette / 100 });
    },
  };
  return [sky, far, mid, near, fore, weatherLayer(shared)];
}

function castlePlan(shared) {
  const { values } = shared;
  const sky = skyLayer(shared);
  const far = {
    key: "far",
    name: "Castle silhouette",
    ratio: 0.18,
    opacity: 1,
    blend: "source-over",
    fog: 0.3,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const profile = mountainProfile(W, {
        baseline: values.horizon + 0.12,
        amplitude: 0.1 + (values.mountainHeight / 100) * 0.24,
        frequency: 1.8,
        octaves: 3,
        seed: shared.seed + 5,
        period: values.seamless ? W : 0,
        height: H,
      });
      drawMountainBand(paint, profile, {
        color: "#56627f",
        snow: true,
        fog: 0.24,
        seed: shared.seed,
        height: H,
      });
      drawBuilding(paint, W * 0.34, H * 0.62, W * 0.3, H * 0.3, {
        wall: "#8b96a8",
        roof: "#38445f",
        trim: "#5d6578",
        window: "#e1b568",
        style: "castle",
        seed: shared.seed,
      });
    },
  };
  const mid = {
    key: "mid",
    name: "Castle & courtyard",
    ratio: 0.4,
    opacity: 1,
    blend: "source-over",
    fog: 0.14,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("castle-mid");
      drawGround(paint, {
        baseline: 0.78,
        color: "#5f6b5e",
        trim: "#7e9a74",
        accent: "#b7cba2",
        rng,
        seed: shared.seed,
        flowers: true,
      });
      for (let i = 0; i < Math.round(values.buildingDensity / 14); i++)
        drawBuilding(paint, rng.float(0, W), H * rng.float(0.8, 0.86), W * rng.float(0.08, 0.16), H * rng.float(0.15, 0.25), {
          wall: "#c2c3c7",
          roof: "#816594",
          trim: "#5d6578",
          window: "#e1b568",
          style: "tower",
          seed: shared.seed + i,
        });
      for (let i = 0; i < Math.round(values.treeDensity / 10); i++)
        drawTree(paint, rng.float(0, W), H * rng.float(0.84, 0.9), H * rng.float(0.1, 0.2), {
          style: "oak",
          seed: shared.seed + i,
          rng,
        });
      for (let i = 0; i < Math.round(values.torches); i++)
        drawLamp(paint, rng.float(0, W), H * 0.86, H * 0.18, { glow: "#ffa300" });
      applyFog(paint.grid, paint.palette, { color: "#cfe8f0", amount: 0.08, seed: shared.seed });
    },
  };
  const near = {
    key: "near",
    name: "Path & banners",
    ratio: 0.72,
    opacity: 1,
    blend: "source-over",
    fog: 0.03,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("castle-near");
      drawGround(paint, {
        baseline: 0.86,
        color: "#5f6b5e",
        trim: "#89aa75",
        accent: "#b7cba2",
        rng,
        seed: shared.seed,
        seamless: values.seamless,
        flowers: true,
      });
      for (let y = Math.round(H * 0.62); y < H; y++) {
        const t = (y - H * 0.62) / (H * 0.38);
        const width = 4 + t * W * 0.25;
        const cx = W / 2 + Math.sin(t * 2) * W * 0.04;
        paint.grid.rect(cx - width / 2, y, width, 1, paint.color("#c2c3c7"));
        if (y % 3 === 0) paint.grid.set(cx + width * 0.3, y, paint.color("#8b96a8"));
      }
      for (const x of [2, W - 4]) {
        paint.grid.rect(x, 0, 2, H * 0.3, paint.color("#78503e"));
        paint.grid.rect(x, H * 0.12, W * 0.16, H * 0.18, paint.color("#b95162"));
        paint.grid.set(x + 1, H * 0.16, paint.color("#e1b568"));
      }
    },
  };
  const fore = {
    key: "fore",
    name: "Foreground stone",
    ratio: 1,
    opacity: 1,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      drawRock(paint, W * 0.02, H + 2, H * 0.12, { colors: ["#5d6578", "#8b96a8", "#c2c3c7"], seed: shared.seed });
      drawRock(paint, W * 0.98, H + 2, H * 0.14, { colors: ["#5d6578", "#8b96a8", "#c2c3c7"], seed: shared.seed + 1 });
      if (values.vignette > 0) applyVignette(paint.grid, paint.palette, { strength: values.vignette / 100 });
    },
  };
  return [sky, far, mid, near, fore, weatherLayer(shared)];
}

function templePlan(shared) {
  const { values } = shared;
  const sky = skyLayer(shared);
  const far = {
    key: "far",
    name: "Temple silhouette",
    ratio: 0.2,
    opacity: 1,
    blend: "source-over",
    fog: 0.3,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      drawBuilding(paint, W * 0.28, H * 0.62, W * 0.44, H * 0.32, {
        wall: "#d6dae0",
        roof: "#b95162",
        trim: "#714735",
        window: "#e1b568",
        style: "castle",
        seed: shared.seed,
      });
      for (let i = 0; i < 5; i++)
        paint.grid.rect(W * (0.16 + i * 0.17), H * 0.4, Math.max(2, W * 0.025), H * 0.34, paint.color("#aebccc"));
    },
  };
  const mid = {
    key: "mid",
    name: "Temple garden",
    ratio: 0.42,
    opacity: 1,
    blend: "source-over",
    fog: 0.14,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("temple-mid");
      drawGround(paint, {
        baseline: 0.78,
        color: "#53785b",
        trim: "#89aa75",
        accent: "#b7cba2",
        rng,
        seed: shared.seed,
        flowers: true,
      });
      for (let i = 0; i < Math.round(values.treeDensity / 6); i++)
        drawTree(paint, rng.float(0, W), H * 0.82, H * rng.float(0.12, 0.28), {
          style: rng.chance(0.4) ? "sakura" : "oak",
          seed: shared.seed + i,
          rng,
        });
      drawFence(paint, W * 0.1, H * 0.78, W * 0.8, { color: "#fff0d7" });
      for (let i = 0; i < Math.round(values.torches); i++)
        drawLamp(paint, rng.float(0, W), H * 0.82, H * 0.2, { glow: "#ffa300" });
    },
  };
  const near = {
    key: "near",
    name: "Stone path",
    ratio: 0.72,
    opacity: 1,
    blend: "source-over",
    fog: 0.03,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("temple-near");
      paint.grid.rect(0, H * 0.84, W, H, paint.color("#8b96a8"));
      for (let y = Math.round(H * 0.84); y < H; y += 3)
        for (let x = (y % 6 ? 3 : 0); x < W; x += 7) paint.grid.set(x, y, paint.color("#5d6578"));
      drawFlowers(paint, W * 0.08, H - 2, Math.max(4, Math.round(values.flowers / 3)), { rng });
      drawBush(paint, W * 0.9, H + 1, H * 0.06, { seed: shared.seed });
    },
  };
  const fore = {
    key: "fore",
    name: "Foreground lanterns",
    ratio: 1,
    opacity: 1,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      drawLamp(paint, W * 0.08, H - 1, H * 0.3, { glow: "#ffa300" });
      drawLamp(paint, W * 0.92, H - 1, H * 0.3, { glow: "#ffa300" });
      if (values.vignette > 0) applyVignette(paint.grid, paint.palette, { strength: values.vignette / 100 });
    },
  };
  return [sky, far, mid, near, fore, weatherLayer(shared)];
}

function spacePlan(shared) {
  const { values } = shared;
  const stars = {
    key: "sky",
    name: "Star field & nebula",
    ratio: 0.05,
    opacity: 1,
    blend: "lighter",
    fog: 0,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      paint.verticalRamp(0, 0, W, H, [
        { position: 0, color: "#050714", opacity: 1 },
        { position: 0.5, color: "#111735", opacity: 1 },
        { position: 1, color: "#241447", opacity: 1 },
      ]);
      const rng = shared.rngFor("space");
      for (let i = 0; i < Math.round(W * 1.2); i++) {
        const x = rng.int(0, W - 1);
        const y = rng.int(0, H - 1);
        paint.grid.set(x, y, paint.color(rng.chance(0.15) ? "#ffd0e8" : rng.chance(0.4) ? "#a5d5df" : "#fffaf0"));
      }
      // Nebula clouds.
      for (let i = 0; i < 3; i++)
        paint.grid.ellipse(
          rng.float(0, W),
          rng.float(0, H * 0.7),
          W * rng.float(0.1, 0.25),
          H * rng.float(0.08, 0.2),
          paint.color(["#5b2f86", "#241447", "#39406e"][i]),
        );
      // Planet and ring.
      const px = W * 0.68;
      const py = H * 0.3;
      const radius = Math.min(W, H) * 0.12;
      paint.grid.ellipse(px, py, radius, radius, paint.color("#b86e4b"));
      paint.grid.ellipse(px - radius * 0.2, py - radius * 0.2, radius * 0.7, radius * 0.6, paint.color("#dc9b72"));
      paint.grid.ellipseOutline(px, py, radius * 1.5, radius * 0.35, paint.color("#efd3a3"));
      paint.grid.ellipse(px - radius * 0.3, py + radius * 0.2, radius * 0.2, radius * 0.12, paint.color("#a96c50"));
      drawMoon(paint, { x: W * 0.2, y: H * 0.2, radius: radius * 0.4 });
      if (values.weather === "rain") drawRain(paint, { count: 30, rng, color: "#a5d5df" });
      applyGrain(paint.grid, paint.palette, { amount: 0.01, seed: shared.seed });
    },
  };
  const far = {
    key: "far",
    name: "Asteroid field",
    ratio: 0.2,
    opacity: 1,
    blend: "source-over",
    fog: 0.2,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("asteroids");
      for (let i = 0; i < 16; i++) {
        const x = rng.float(0, W);
        const y = rng.float(H * 0.1, H * 0.9);
        const r = rng.float(1, 4);
        paint.grid.ellipse(x, y, r, r * 0.8, paint.color(rng.chance(0.5) ? "#5d6578" : "#3d4560"));
        paint.grid.set(x - 1, y - 1, paint.color("#8b96a8"));
      }
    },
  };
  const near = {
    key: "near",
    name: "Foreground planet",
    ratio: 1,
    opacity: 1,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      paint.grid.ellipse(W * 0.15, H * 1.05, W * 0.55, H * 0.4, paint.color("#38323b"));
      paint.grid.ellipse(W * 0.1, H * 1.02, W * 0.45, H * 0.3, paint.color("#5f574f"));
      for (let i = 0; i < 20; i++) {
        const x = (i * 37) % W;
        const y = Math.round(H * 0.78 + (i * 13) % Math.max(2, H * 0.2));
        paint.grid.set(x, y, paint.color("#8b96a8"));
      }
      if (values.vignette > 0) applyVignette(paint.grid, paint.palette, { strength: values.vignette / 100 });
    },
  };
  const fx = weatherLayer(shared);
  fx.name = "Space dust";
  fx.blend = "lighter";
  return [stars, far, near, fx];
}

// Cyberpunk and modern city reuse the city plan with different light palettes.
// Kept as a thin helper so other modules can extend the same template family.
function neonCityPlan(shared, basePlan) {
  return typeof basePlan === "function" ? basePlan(shared) : [];
}

export {
  desertPlan,
  snowfieldPlan,
  oceanPlan,
  islandPlan,
  castlePlan,
  templePlan,
  spacePlan,
  neonCityPlan,
};

export { drawSky, drawSun, drawSkyline, drawPetals, drawSnow, drawFireflies, drawBirds, lightRays, ATMOSPHERE, TERRAIN_COLORS };