// Landscape and forest scene plans. Each plan returns independently generated
// layers so a single layer can be regenerated without touching the rest.
import { Grid } from "../core/pixels.js";
import { Paint } from "../core/paint.js";
import { renderPattern } from "./patterns.js";
import {
  ATMOSPHERE,
  TERRAIN_COLORS,
  drawBirds,
  drawBush,
  drawClouds,
  drawFence,
  drawFireflies,
  drawFlowers,
  drawForest,
  drawGround,
  drawHillBand,
  drawMoon,
  drawMountainBand,
  drawPetals,
  drawRain,
  drawRock,
  drawSky,
  drawSnow,
  drawSun,
  drawTree,
  drawWater,
  mountainProfile,
} from "./terrain.js";
import {
  applyFog,
  applyGrain,
  applyVignette,
  depthLayers,
  lightRays,
} from "./composition.js";

export function skyLayer(shared, options = {}) {
  const { config, values } = shared;
  const time = values.timeOfDay || "day";
  return {
    key: "sky",
    name: "Sky & light",
    ratio: 0.05,
    opacity: 1,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const rng = shared.rngFor("sky");
      if (!config.transparent)
        drawSky(paint, {
          time,
          stops: values.skyStops?.length ? values.skyStops : null,
          dither: values.dither !== false,
          ditherAlgorithm: values.ditherAlgorithm,
          gradientType: values.skyGradientType,
          gradientAngle: values.skyGradientAngle,
          gradientCenterX: values.skyGradientCenterX,
          gradientCenterY: values.skyGradientCenterY,
          gradientSpread: values.skyGradientSpread,
          starDensity: values.starDensity,
          rng,
          seed: shared.seed,
        });
      if (values.celestial !== "none") {
        const celestial = values.celestial || "auto";
        const night = time === "night" || time === "magic";
        if (celestial === "moon" || (celestial === "auto" && night))
          drawMoon(paint, {
            x: paint.grid.width * (values.sunX ?? 0.74),
            y: paint.grid.height * (values.sunY ?? 0.2),
            radius: Math.max(2, Math.min(paint.grid.width, paint.grid.height) * (values.celestialSize ?? 6) / 100),
          });
        else if (celestial === "sun" || celestial === "auto")
          drawSun(paint, {
            time,
            x: paint.grid.width * (values.sunX ?? 0.74),
            y: paint.grid.height * (values.sunY ?? 0.22),
            radius: Math.max(2, Math.min(paint.grid.width, paint.grid.height) * (values.celestialSize ?? 6) / 100),
            rng,
          });
      }
      if (values.clouds > 0)
        drawClouds(paint, {
          count: Math.max(1, Math.round(values.clouds / 12)),
          scale: 0.7 + (values.detail / 100) * 0.6,
          rng,
          seamless: values.seamless,
          yMin: 0.08,
          yMax: 0.4,
          colors:
            time === "night"
              ? ["#6e6fa4", "#39406e", "#2a2c4a"]
              : time === "storm"
                ? ["#aebccc", "#7d8791", "#4b535e"]
                : ["#fffaf0", "#fff0d7", "#d6dae0"],
        });
      if (values.weather === "rain" || time === "storm")
        drawRain(paint, { count: Math.round(paint.grid.width * 0.55), rng, color: "#a5d5df" });
      if (time === "day" && values.birds)
        drawBirds(paint, { count: Math.round(values.birds), rng });
      if (values.lightRays)
        lightRays(paint, {
          count: Math.max(2, Math.round(values.lightRays)),
          opacity: 0.12 + (values.detail / 100) * 0.12,
        });
      if (values.grain > 0) applyGrain(paint.grid, paint.palette, { amount: values.grain / 1000, seed: shared.seed });
      if (!config.transparent && values.background && values.fillBackground)
        paint.grid.replace(-1, paint.color(values.background));
      void options;
    },
  };
}

function landscapeFar(shared) {
  const { values } = shared;
  const colors = TERRAIN_COLORS.landscape;
  return {
    key: "far",
    name: "Distant mountains",
    ratio: 0.16,
    opacity: 1,
    blend: "source-over",
    fog: 0.4,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const baseline = H * ((values.horizon ?? 0.55) + 0.1);
      const amplitude = H * (0.12 + (values.mountainHeight / 100) * 0.42);
      const profile = mountainProfile(W, {
        baseline: baseline / H,
        amplitude: amplitude / H,
        frequency: 1.4 + (values.roughness / 100) * 4,
        octaves: 3 + Math.round(values.octaves / 3),
        seed: shared.seed + 11,
        period: values.seamless ? W : 0,
        height: H,
        mode: values.noiseMode,
        warpStrength: values.warpStrength,
        warpScale: values.warpScale,
        offsetX: values.offsetX,
        offsetY: values.offsetY,
      });
      drawMountainBand(paint, profile, {
        color: colors.far,
        snow: values.snowCaps !== false,
        fog: values.fog / 180,
        fogColor: ATMOSPHERE[values.timeOfDay]?.tint || "#cfe8f0",
        seed: shared.seed,
        height: H,
        texture: true,
      });
      const farProfile = mountainProfile(W, {
        baseline: (baseline + H * 0.08) / H,
        amplitude: (amplitude * 0.55) / H,
        frequency: 2.2 + (values.roughness / 100) * 4,
        octaves: 3,
        seed: shared.seed + 19,
        period: values.seamless ? W : 0,
        height: H,
        mode: values.noiseMode,
        warpStrength: values.warpStrength,
        warpScale: values.warpScale,
        offsetX: values.offsetX,
        offsetY: values.offsetY,
      });
      drawMountainBand(paint, farProfile, {
        color: colors.mid,
        snow: false,
        fog: 0.2,
        seed: shared.seed + 3,
        height: H,
        texture: true,
      });
      if (values.waterLevel > 0)
        drawWater(paint, {
          baseline: Math.min(0.92, values.horizon + 0.1),
          color: "#46787d",
          light: "#6aa9b0",
          highlight: "#a5d5df",
          height: H,
          period: values.seamless ? W : 0,
        });
      applyFog(paint.grid, paint.palette, {
        color: ATMOSPHERE[values.timeOfDay]?.tint || "#cfe8f0",
        amount: (values.fog / 100) * 0.32,
        seed: shared.seed,
      });
    },
  };
}

function landscapeMid(shared) {
  const { values } = shared;
  const colors = TERRAIN_COLORS.landscape;
  return {
    key: "mid",
    name: "Hills & water",
    ratio: 0.38,
    opacity: 1,
    blend: "source-over",
    fog: 0.2,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("mid");
      drawHillBand(paint, {
        baseline: values.horizon + 0.18,
        amplitude: 0.08 + (values.mountainHeight / 100) * 0.16,
        frequency: 2.4 + (values.roughness / 100) * 3,
        seed: shared.seed + 31,
        colors: [colors.mid, colors.near, colors.trim],
        period: values.seamless ? W : 0,
        height: H,
      });
      if (values.waterLevel > 0)
        drawWater(paint, {
          baseline: Math.min(0.94, values.horizon + 0.22),
          color: "#46787d",
          height: H,
          period: values.seamless ? W : 0,
        });
      if (values.vegetation > 10)
        drawForest(paint, {
          baseline: Math.min(0.96, values.horizon + 0.3),
          density: values.vegetation * 0.6,
          minHeight: H * 0.08,
          maxHeight: H * 0.2,
          style: "oak",
          rng,
          colors: [colors.near, colors.mid, colors.trim, "#b7cba2"],
          seed: shared.seed,
          seamless: values.seamless,
        });
      applyFog(paint.grid, paint.palette, {
        color: ATMOSPHERE[values.timeOfDay]?.tint || "#cfe8f0",
        amount: (values.fog / 100) * 0.14,
        seed: shared.seed,
      });
    },
  };
}

function landscapeNear(shared) {
  const { values } = shared;
  const colors = TERRAIN_COLORS.landscape;
  return {
    key: "near",
    name: "Ground & trees",
    ratio: 0.68,
    opacity: 1,
    blend: "source-over",
    fog: 0.08,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("near");
      const groundLine = Math.min(0.94, values.horizon + 0.3);
      drawGround(paint, {
        baseline: groundLine,
        color: colors.ground,
        trim: colors.trim,
        rng,
        seed: shared.seed,
        seamless: values.seamless,
        flowers: true,
      });
      if (values.vegetation > 15) {
        const trees = Math.round(values.vegetation / 18);
        for (let i = 0; i < trees; i++) {
          const x = (i + 0.5) * (W / trees) + rng.float(-W * 0.04, W * 0.04);
          const treeHeight = H * rng.float(0.16, 0.3);
          drawTree(paint, x, Math.round(groundLine * H) + 1, treeHeight, {
            style: values.treeStyle || "oak",
            seed: shared.seed + i,
            rng,
          });
        }
      }
      if (values.rocks > 0)
        for (let i = 0; i < Math.round(values.rocks / 3); i++)
          drawRock(paint, rng.float(0, W), groundLine * H + rng.float(0, H * 0.12), H * rng.float(0.04, 0.1), {
            seed: shared.seed + i,
          });
      if (values.bushes > 0)
        for (let i = 0; i < Math.round(values.bushes / 3); i++)
          drawBush(paint, rng.float(0, W), groundLine * H + rng.float(0, H * 0.16), H * rng.float(0.03, 0.08), {
            seed: shared.seed + i,
          });
      if (values.flowers > 0)
        for (let i = 0; i < Math.round(values.flowers / 2); i++)
          drawFlowers(paint, rng.float(0, W), groundLine * H + rng.float(2, H * 0.16), 3, { rng });
    },
  };
}

function landscapeFore(shared) {
  const { values } = shared;
  return {
    key: "fore",
    name: "Foreground details",
    ratio: 1,
    opacity: 1,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("fore");
      const colors = TERRAIN_COLORS.landscape;
      // Dark framing foliage at the edges gives the scene depth.
      drawBush(paint, -W * 0.02, H + 1, H * 0.18, { colors: [colors.near, "#3c5c4b", "#5f7d5e"], seed: shared.seed });
      drawBush(paint, W * 1.02, H + 1, H * 0.2, { colors: [colors.near, "#3c5c4b", "#5f7d5e"], seed: shared.seed + 1 });
      if (values.fence)
        drawFence(paint, 0, Math.round(H * 0.86), W, { color: "#fff0d7", shadow: "#d6dae0" });
      if (values.foregroundFlowers !== false)
        drawFlowers(paint, W * 0.06, H - 2, Math.max(2, Math.round(values.flowers / 4)), { rng });
      if (values.grassTufts)
        drawBush(paint, W * 0.2, H + 2, H * 0.07, { colors: [colors.ground, colors.trim, "#b7cba2"], seed: shared.seed + 9 });
      if (values.vignette > 0)
        applyVignette(paint.grid, paint.palette, { strength: values.vignette / 100 });
    },
  };
}

export function weatherLayer(shared) {
  const { values } = shared;
  return {
    key: "fx",
    name: "Atmosphere",
    ratio: 1.24,
    opacity: 0.9,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const rng = shared.rngFor("fx");
      const W = paint.grid.width;
      const H = paint.grid.height;
      const weather = values.weather || "clear";
      if (weather === "rain")
        drawRain(paint, { count: Math.round(W * 0.75), rng, color: "#a5d5df" });
      else if (weather === "snow")
        drawSnow(paint, { count: Math.round(W * 0.5), rng });
      else if (weather === "petals")
        drawPetals(paint, { count: Math.round(W * 0.4), rng });
      else if (weather === "fireflies")
        drawFireflies(paint, { count: Math.round(W * 0.12), rng });
      else if (weather === "dust")
        paint.scatter(0, 0, W, H, Math.round(W * 0.05), {
          colors: ["#fff0d7", "#e1b568"],
          size: 1,
          probability: 0.4,
        });
      if ((values.timeOfDay === "night" || values.timeOfDay === "magic") && weather !== "fireflies" && values.fireflies)
        drawFireflies(paint, { count: Math.round(W * 0.06), rng });
    },
  };
}

export function landscapePlan(shared) {
  return [skyLayer(shared), landscapeFar(shared), landscapeMid(shared), landscapeNear(shared), landscapeFore(shared), weatherLayer(shared)];
}

export function forestPlan(shared) {
  const { values } = shared;
  const colors = TERRAIN_COLORS.forest;
  const layers = depthLayers("outdoor");
  const sky = skyLayer(shared);
  sky.draw = ((original) =>
    function (paint) {
      original.call(this, paint);
      // A canopy fringe frames the sky without blocking the horizon.
      const rng = shared.rngFor("canopy");
      const W = paint.grid.width;
      const H = paint.grid.height;
      for (let i = 0; i < Math.max(2, Math.round(W / 40)); i++) {
        const x = rng.float(0, W);
        paint.grid.ellipse(x, -H * 0.02, W * 0.16, H * 0.08, paint.color(colors.near));
        paint.grid.ellipse(x + W * 0.06, H * 0.02, W * 0.12, H * 0.06, paint.color(colors.mid));
      }
    })(sky.draw);
  const far = {
    key: "far",
    name: "Deep forest",
    ratio: layers[1].ratio,
    opacity: 1,
    blend: "source-over",
    fog: 0.4,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("far-forest");
      drawForest(paint, {
        baseline: 0.82,
        density: 70,
        minHeight: H * 0.25,
        maxHeight: H * 0.55,
        style: "pine",
        rng,
        colors: [colors.far, colors.mid, colors.near, "#4f6a52"],
        seed: shared.seed,
        seamless: values.seamless,
      });
      applyFog(paint.grid, paint.palette, {
        color: "#8eb59c",
        amount: 0.32,
        seed: shared.seed,
      });
      void W;
    },
  };
  const mid = {
    key: "mid",
    name: "Tree line",
    ratio: layers[2].ratio,
    opacity: 1,
    blend: "source-over",
    fog: 0.18,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("mid-forest");
      const trees = Math.max(2, Math.round(values.treeDensity / 18));
      for (let i = 0; i < trees; i++) {
        const x = (i + 0.5) * (W / trees) + rng.float(-W * 0.05, W * 0.05);
        drawTree(paint, x, H * 0.86, H * rng.float(0.32, 0.55), {
          style: i % 4 === 0 ? "pine" : "oak",
          seed: shared.seed + i,
          rng,
        });
      }
      drawGround(paint, {
        baseline: 0.82,
        color: colors.ground,
        trim: colors.trim,
        rng,
        seed: shared.seed,
        seamless: values.seamless,
        flowers: false,
      });
    },
  };
  const near = {
    key: "near",
    name: "Understory",
    ratio: layers[3].ratio,
    opacity: 1,
    blend: "source-over",
    fog: 0.04,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("understory");
      drawGround(paint, {
        baseline: 0.88,
        color: "#2f4a3d",
        trim: "#5f7d5e",
        accent: "#89aa75",
        rng,
        seed: shared.seed,
        seamless: values.seamless,
        flowers: true,
      });
      for (let i = 0; i < Math.max(2, Math.round(values.bushes / 2)); i++)
        drawBush(paint, rng.float(0, W), H * rng.float(0.9, 1.02), H * rng.float(0.05, 0.13), {
          colors: ["#2f4a3d", "#53785b", "#89aa75"],
          seed: shared.seed + i,
        });
      for (let i = 0; i < Math.round(values.mushrooms || 0); i++)
        drawBush(paint, rng.float(0, W), H * rng.float(0.92, 1), H * rng.float(0.025, 0.05), {
          colors: ["#714735", "#b95162", "#f5c4cf"],
          seed: shared.seed + i,
        });
      // A winding forest path.
      const pathX = W * 0.5;
      for (let y = Math.round(H * 0.58); y < H; y++) {
        const t = (y - H * 0.58) / (H * 0.42);
        const width = 2 + t * W * 0.18;
        const cx = pathX + Math.sin(t * 3.2) * W * 0.08;
        paint.grid.rect(cx - width / 2, y, width, 1, paint.color("#a57c5b"));
        if (y % 3 === 0) paint.grid.set(cx + width * 0.2, y, paint.color("#dc9b72"));
      }
    },
  };
  const fore = {
    key: "fore",
    name: "Foreground foliage",
    ratio: layers[4].ratio,
    opacity: 1,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const W = paint.grid.width;
      const H = paint.grid.height;
      const rng = shared.rngFor("fore-forest");
      drawBush(paint, W * 0.02, H + 1, H * 0.24, {
        colors: ["#243f3b", "#354f45", "#53785b"],
        seed: shared.seed,
      });
      drawBush(paint, W * 0.98, H + 1, H * 0.28, {
        colors: ["#243f3b", "#354f45", "#53785b"],
        seed: shared.seed,
      });
      for (let i = 0; i < 4; i++) {
        const x = rng.float(0, W);
        drawBush(paint, x, H + 2, H * rng.float(0.04, 0.1), {
          colors: ["#354f45", "#53785b", "#89aa75"],
          seed: shared.seed + i,
        });
      }
      if (values.weather === "fireflies") drawFireflies(paint, { count: Math.round(W * 0.06), rng });
    },
  };
  const fx = weatherLayer(shared);
  return [sky, far, mid, near, fore, fx];
}

// A texture tile is generated once, then repeated by exact period. This keeps
// opposite edges identical for any canvas size.
function repeatedTexture(shared, layerIndex = 0) {
  const { values } = shared;
  return {
    key: layerIndex ? "detail" : "base",
    name: layerIndex ? "Texture detail" : "Seamless texture",
    ratio: layerIndex ? 1 : 0.6,
    opacity: 1,
    blend: "source-over",
    fog: 0,
    draw(paint) {
      const tileSize = 32;
      const tile = new Grid(tileSize, tileSize, -1);
      const tilePaint = new Paint(tile, paint.palette, { rng: shared.rngFor(`texture-${layerIndex}`) });
      const preset = values.patternPreset || "grass-field";
      if (values.patternType && values.patternType !== "preset") {
        renderPattern(tilePaint.grid, paint.palette, {
          type: values.patternType,
          cellSize: values.cellSize,
          spacing: values.spacing,
          strokeWidth: values.strokeWidth,
          rotation: values.patternRotation,
          positionJitter: values.positionJitter,
          sizeJitter: values.sizeJitter,
          warp: values.warp,
          fill: values.textureColor || "#53785b",
          stroke: values.textureAccent || "#354f45",
          background: values.textureBase || "#4e7052",
          textured: true,
          colors: [values.textureAccent || "#354f45", values.textureColor || "#53785b", values.textureHighlight || "#89aa75"],
          transparent: false,
          seed: shared.seed + layerIndex,
        });
      } else {
        const recipe = PATTERN_RECIPES[preset] || PATTERN_RECIPES["grass-field"];
        renderPattern(tilePaint.grid, paint.palette, {
          ...recipe,
          rotation: values.patternRotation,
          seed: shared.seed + layerIndex + (layerIndex ? 17 : 0),
          type: layerIndex && recipe.type !== "stone" ? "dots" : recipe.type,
          transparent: layerIndex > 0,
        });
      }
      if (values.noiseTexture !== false)
        for (let y = 0; y < tileSize; y++)
          for (let x = 0; x < tileSize; x++) {
            if (tile.get(x, y) < 0) continue;
            const h = (Math.imul(x + 1, 374761393) + Math.imul(y + 1, 668265263) + shared.seed) >>> 0;
            if (h % 23 === 0) tile.set(x, y, paint.palette.ramp(paint.palette.color(tile.get(x, y)), 3)[2]);
            else if (h % 31 === 0) tile.set(x, y, paint.palette.ramp(paint.palette.color(tile.get(x, y)), 3)[0]);
          }
      const W = paint.grid.width;
      const H = paint.grid.height;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const sx = Math.min(tileSize - 1, Math.floor((x / W) * tileSize));
          const sy = Math.min(tileSize - 1, Math.floor((y / H) * tileSize));
          paint.grid.set(x, y, tile.get(sx, sy));
        }
    },
  };
}

// The imported PATTERN_PRESETS is intentionally duplicated by id here so the
// texture template can use its recipe defaults without importing the UI catalog.
import { PATTERN_PRESETS } from "./patterns.js";
const PATTERN_RECIPES = Object.fromEntries(
  PATTERN_PRESETS.map((preset) => [preset.id, preset]),
);

export function seamlessPlan(shared) {
  const base = repeatedTexture(shared, 0);
  const detail = repeatedTexture(shared, 1);
  return [base, detail];
}