// Nature templates: trees, plants, rocks, mushrooms and logs.
import { Paint } from "../../core/paint.js";
import { distributePoints } from "../distribution.js";
import {
  createComponent,
  createMask,
  materialComponent,
  shadowComponent,
} from "./common.js";

const TREE_STYLES = {
  oak: { leaf: "#53785b", trunk: "#78503e", crown: "round" },
  pine: { leaf: "#31584c", trunk: "#5b3a2e", crown: "tall" },
  sakura: { leaf: "#df8da3", trunk: "#714735", crown: "wide" },
  fantasy: { leaf: "#816594", trunk: "#4b3a63", crown: "round" },
  dead: { leaf: null, trunk: "#5f574f", crown: "dead" },
  autumn: { leaf: "#c0783f", trunk: "#714735", crown: "wide" },
};

function drawFoliageCluster(paint, rng, cx, cy, rx, ry, color, detail, spiky = false) {
  const ramp = paint.ramp(color, 5);
  if (spiky) {
    const points = Math.max(6, Math.round(10 + detail * 10));
    for (let i = 0; i < points; i++) {
      const angle = (i / points) * Math.PI * 2;
      paint.grid.triangle(
        cx + Math.cos(angle - 0.22) * rx * 0.7,
        cy + Math.sin(angle - 0.22) * ry * 0.7,
        cx + Math.cos(angle + 0.22) * rx * 0.7,
        cy + Math.sin(angle + 0.22) * ry * 0.7,
        cx + Math.cos(angle) * rx * 1.08,
        cy + Math.sin(angle) * ry * 1.08,
        ramp[1],
      );
    }
  }
  paint.grid.ellipse(cx, cy, rx, ry, ramp[1]);
  paint.grid.ellipse(cx - rx * 0.08, cy - ry * 0.12, rx * 0.84, ry * 0.78, ramp[2]);
  paint.grid.ellipse(cx - rx * 0.2, cy - ry * 0.24, rx * 0.5, ry * 0.4, ramp[3]);
  const speckles = Math.round(rx * ry * 0.18 * (0.4 + detail));
  for (let i = 0; i < speckles; i++) {
    const angle = rng.float(0, Math.PI * 2);
    const distance = Math.sqrt(rng.next());
    paint.grid.set(
      cx + Math.cos(angle) * rx * distance,
      cy + Math.sin(angle) * ry * distance,
      ramp[rng.chance(0.72) ? 3 : 1],
    );
  }
}

function buildTree(ctx) {
  const styleName = ctx.values.treeStyle || "oak";
  const style = TREE_STYLES[styleName] || TREE_STYLES.oak;
  const W = ctx.width;
  const H = ctx.height;
  const ground = H - 1;
  const unit = ctx.unit;
  const trunkH = Math.max(2, Math.round(H * (0.2 + (ctx.values.trunkHeight / 100) * 0.45)));
  const trunkWidth = Math.max(1, Math.round(unit * (2 + (ctx.values.trunkThickness / 100) * 9)));
  const leafColor = ctx.values.leafColor === "#53785b" && style.leaf ? style.leaf : ctx.values.leafColor;
  const trunkColor = ctx.values.trunkColor === "#78503e" && style.trunk ? style.trunk : ctx.values.trunkColor;
  const crownShape = style.crown;
  const perspective = ctx.values.perspective;
  const topDown = perspective === "top-down";
  const sideOffset = perspective === "three-quarter" ? W * 0.08 : perspective === "side" ? W * 0.13 : 0;
  const crownWidth = W * (crownShape === "wide" ? 0.46 : crownShape === "tall" ? 0.27 : 0.36);
  const crownHeight = H * (crownShape === "tall" ? 0.48 : 0.3) * (0.7 + ctx.values.leafDensity / 250);
  const crownCenterX = W / 2 + sideOffset;
  const crownCenterY = Math.max(crownHeight * 0.7, ground - trunkH - crownHeight * 0.35);
  const components = [];
  if (ctx.values.castShadow)
    components.push(
      shadowComponent(ctx, {
        radius: 0.28 + crownWidth / W * 0.35,
        order: 0,
      }),
    );
  if (!topDown) {
    components.push(
      createComponent(
        ctx,
        "trunk",
        "Trunk",
        (paint) => {
          const ramp = paint.ramp(trunkColor, 6);
          const baseWidth = trunkWidth;
          const topWidth = Math.max(1, Math.round(baseWidth * 0.48));
          for (let y = ground - trunkH; y <= ground; y++) {
            const t = (y - (ground - trunkH)) / Math.max(1, trunkH);
            const width = topWidth + (baseWidth - topWidth) * t;
            const left = W / 2 - width / 2;
            paint.grid.rect(left, y, width, 1, ramp[2]);
            paint.grid.rect(left, y, 1, 1, ramp[3]);
            paint.grid.rect(left + width - 1, y, 1, 1, ramp[1]);
          }
          paint.grid.rect(W / 2 - baseWidth / 2, ground - 1, baseWidth, 2, ramp[0]);
          const grainLines = Math.round((ctx.values.textureDensity || 50) / 12);
          for (let i = 0; i < grainLines; i++) {
            const x = W / 2 - baseWidth / 2 + 1 + ((i * 7) % Math.max(1, baseWidth - 2));
            paint.grid.line(x, ground - trunkH + 2, x + 1, ground - 2, ramp[i % 2 ? 1 : 3]);
          }
          if (ctx.values.rootVisibility > 0) {
            const roots = Math.max(1, Math.round(ctx.values.rootVisibility / 20));
            for (let i = 0; i < roots; i++) {
              const direction = i % 2 ? 1 : -1;
              paint.grid.line(
                W / 2,
                ground - 2,
                W / 2 + direction * baseWidth * (1.2 + i * 0.5),
                ground,
                ramp[1],
              );
            }
          }
          if (styleName === "dead") {
            for (let i = 0; i < 3; i++)
              paint.grid.line(
                W / 2,
                ground - trunkH * (0.5 + i * 0.15),
                W / 2 + (i % 2 ? 1 : -1) * baseWidth * 1.5,
                ground - trunkH * (0.7 + i * 0.08),
                ramp[1],
              );
          }
        },
        { order: 3, color: trunkColor, material: "wood", allowOverlap: true },
      ),
    );
    const branches = Math.round(ctx.values.branchCount);
    if (branches > 0 && styleName !== "pine") {
      components.push(
        createComponent(
          ctx,
          "branches",
          "Branches",
          (paint) => {
            const ramp = paint.ramp(trunkColor, 5);
            const rng = ctx.rngFor("branches");
            for (let i = 0; i < branches; i++) {
              const y = ground - trunkH * (0.35 + (i / Math.max(1, branches)) * 0.55);
              const direction = i % 2 ? 1 : -1;
              const angle = (ctx.values.branchAngle / 100) * 0.9 + 0.35;
              const length = crownWidth * (0.5 + rng.float(0, 0.35));
              const ex = W / 2 + direction * Math.cos(angle) * length;
              const ey = y - Math.sin(angle) * length * 0.55;
              paint.grid.line(W / 2, y, ex, ey, ramp[1], Math.max(1, Math.round(unit * 0.7)));
              paint.grid.line(W / 2, y - 1, ex, ey - 1, ramp[2], 1);
            }
          },
          { order: 2, color: trunkColor, material: "wood", allowOverlap: true },
        ),
      );
    }
  }
  if (styleName !== "dead" && ctx.values.leafDensity > 0) {
    const clusterCount = Math.max(
      1,
      Math.min(10, Math.round(ctx.values.partCount * (100 / Math.max(20, ctx.values.leafDensity)) * 1.2)),
    );
    const rng = ctx.rngFor("foliage-position");
    const points = distributePoints(clusterCount, {
      width: crownWidth * 1.4,
      height: crownHeight * 1.15,
      method: styleName === "pine" ? "uniform" : "clustered",
      rng,
      spread: 0.4,
    });
    if (styleName === "pine") {
      components.push(
        createComponent(
          ctx,
          "foliage-0",
          "Pine tiers",
          (paint) => {
            const tiers = Math.max(3, Math.round(H / 9));
            const ramp = paint.ramp(leafColor, 5);
            for (let tier = 0; tier < tiers; tier++) {
              const t = tier / Math.max(1, tiers - 1);
              const tierWidth = crownWidth * (0.35 + t * 1.15);
              const tierY = crownCenterY - crownHeight * 0.5 + t * crownHeight * 0.9;
              paint.grid.triangle(
                crownCenterX - tierWidth / 2,
                tierY + crownHeight / tiers,
                crownCenterX + tierWidth / 2,
                tierY + crownHeight / tiers,
                crownCenterX,
                tierY,
                ramp[1],
              );
              paint.grid.triangle(
                crownCenterX - tierWidth * 0.3,
                tierY + crownHeight / tiers,
                crownCenterX,
                tierY + crownHeight / tiers,
                crownCenterX - tierWidth * 0.05,
                tierY + 1,
                ramp[3],
              );
            }
            for (let i = 0; i < 8; i++)
              paint.grid.set(
                crownCenterX + rng.int(-crownWidth / 2, crownWidth / 2),
                crownCenterY + rng.int(-crownHeight / 2, crownHeight / 2),
                ramp[4],
              );
          },
          { order: 4, color: leafColor, material: "organic", allowOverlap: true },
        ),
      );
    } else {
      points.forEach((point, index) => {
        const rx = crownWidth * (0.28 + rng.float(0, 0.16));
        const ry = crownHeight * (0.3 + rng.float(0, 0.14));
        const cx = crownCenterX + point.x - crownWidth * 0.7;
        const cy =
          topDown
            ? H * 0.45 + point.y - crownHeight * 0.5
            : crownCenterY + point.y - crownHeight * 0.55;
        components.push(
          createComponent(
            ctx,
            `foliage-${index}`,
            `Leaf cluster ${String(index + 1).padStart(2, "0")}`,
            (paint) => {
              drawFoliageCluster(
                paint,
                ctx.rngFor(`foliage-${index}`),
                cx,
                cy,
                rx,
                ry,
                leafColor,
                ctx.values.detail / 100,
                crownShape === "round" && ctx.values.silhouetteJitter > 55,
              );
              if (styleName === "fantasy") {
                const sparkle = ctx.rngFor(`sparkle-${index}`);
                for (let i = 0; i < 6; i++)
                  paint.grid.set(
                    cx + sparkle.int(-rx, rx),
                    cy + sparkle.int(-ry, ry),
                    paint.color(sparkle.chance(0.5) ? "#ffd0e8" : "#fffaf0"),
                  );
              }
            },
            {
              order: 5 + index,
              color: leafColor,
              material: "organic",
              allowOverlap: true,
            },
          ),
        );
      });
    }
  }
  return components;
}

function buildBush(ctx) {
  const style = ctx.values.plantStyle || "bush";
  const W = ctx.width;
  const H = ctx.height;
  const ground = H - 1;
  const baseColor = ctx.values.baseColor;
  const components = [];
  if (ctx.values.castShadow) components.push(shadowComponent(ctx, { radius: 0.3, order: 0 }));
  if (style === "bush") {
    components.push(
      createComponent(
        ctx,
        "leaves",
        "Leaf clusters",
        (paint) => {
          const rng = ctx.rngFor("bush");
          const ramp = paint.ramp(baseColor, 5);
          const blobs = Math.max(2, Math.round(ctx.values.partCount));
          for (let i = 0; i < blobs; i++) {
            const cx = W / 2 + rng.float(-W * 0.2, W * 0.2);
            const cy = ground - H * 0.18 + rng.float(-H * 0.06, H * 0.02);
            const rx = W * rng.float(0.14, 0.24);
            const ry = H * rng.float(0.1, 0.17);
            paint.grid.ellipse(cx, cy, rx, ry, ramp[1]);
            paint.grid.ellipse(cx - rx * 0.1, cy - ry * 0.2, rx * 0.75, ry * 0.7, ramp[2]);
            paint.grid.ellipse(cx - rx * 0.25, cy - ry * 0.35, rx * 0.35, ry * 0.3, ramp[3]);
          }
          for (let i = 0; i < 10; i++)
            paint.grid.set(
              W / 2 + rng.int(-W / 3, W / 3),
              ground - rng.int(1, Math.round(H / 4)),
              ramp[rng.chance(0.5) ? 3 : 4],
            );
        },
        { order: 2, color: baseColor, material: "organic", allowOverlap: true },
      ),
    );
  } else if (style === "flower") {
    components.push(
      createComponent(
        ctx,
        "stems",
        "Stems & leaves",
        (paint) => {
          const rng = ctx.rngFor("stems");
          const stem = paint.ramp("#53785b", 4);
          const flowers = Math.max(3, ctx.values.partCount * 2);
          for (let i = 0; i < flowers; i++) {
            const x = W / 2 + rng.int(-W * 0.3, W * 0.3);
            const height = H * rng.float(0.25, 0.5);
            paint.grid.line(x, ground, x + rng.int(-2, 2), ground - height, stem[1]);
            paint.grid.ellipse(x - 2, ground - height * 0.4, 2, 1, stem[2]);
            const petalColor = paint.ramp(
              rng.chance(0.5) ? ctx.values.accentColor : baseColor,
              4,
            );
            paint.grid.ellipse(x, ground - height, 2, 2, petalColor[2]);
            paint.grid.set(x - 1, ground - height - 1, petalColor[3]);
            paint.grid.set(x + 1, ground - height, petalColor[1]);
            paint.grid.set(x, ground - height, paint.color("#fff0d7"));
          }
        },
        { order: 2, color: "#53785b", material: "organic", allowOverlap: true },
      ),
    );
  } else if (style === "mushroom") {
    const capColor = ctx.values.accentColor;
    components.push(
      createComponent(
        ctx,
        "mushroom",
        "Mushroom",
        (paint) => {
          const rng = ctx.rngFor("mushroom");
          const stem = paint.ramp(ctx.values.baseColor, 4);
          const cap = paint.ramp(capColor, 4);
          const cx = W / 2;
          const capY = H * 0.42;
          paint.grid.rect(cx - W * 0.07, capY, Math.max(2, W * 0.14), H * 0.5, stem[2]);
          paint.grid.ellipse(cx, capY, W * 0.28, H * 0.22, cap[1]);
          paint.grid.ellipse(cx, capY - H * 0.03, W * 0.25, H * 0.17, cap[2]);
          paint.grid.ellipse(cx - W * 0.08, capY - H * 0.06, W * 0.1, H * 0.06, cap[3]);
          for (let i = 0; i < 5; i++)
            paint.grid.set(
              cx + rng.int(-W * 0.2, W * 0.2),
              capY + rng.int(-H * 0.1, 0),
              paint.color("#fff0d7"),
            );
          paint.grid.ellipse(cx + W * 0.12, H * 0.78, W * 0.1, H * 0.06, cap[1]);
        },
        { order: 2, color: capColor, material: "organic", allowOverlap: true },
      ),
    );
  } else {
    components.push(
      createComponent(
        ctx,
        "grass",
        "Grass blades",
        (paint) => {
          const rng = ctx.rngFor("grass");
          const ramp = paint.ramp(baseColor, 4);
          const blades = Math.max(6, ctx.values.partCount * 4);
          for (let i = 0; i < blades; i++) {
            const x = W / 2 + rng.int(-W * 0.3, W * 0.3);
            const height = rng.int(2, Math.max(3, Math.round(H * 0.35)));
            const bend = rng.int(-2, 2);
            paint.grid.line(x, ground, x + bend, ground - height, ramp[rng.chance(0.5) ? 2 : 1]);
            paint.grid.set(x + bend, ground - height, ramp[3]);
          }
        },
        { order: 2, color: baseColor, material: "organic", allowOverlap: true },
      ),
    );
  }
  return components;
}

function buildRock(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const ground = H - 1;
  const mask = createMask(ctx, {
    shape: "blob",
    cx: W / 2,
    cy: ground - H * 0.32,
    rx: W * 0.42,
    ry: H * 0.35,
    jitter: ctx.values.silhouetteJitter / 100,
    roughness: ctx.values.edgeRoughness / 100,
    lobes: 7,
    seed: ctx.seed,
  });
  const components = [];
  if (ctx.values.castShadow) components.push(shadowComponent(ctx, { radius: 0.3, order: 0 }));
  const rock = materialComponent(ctx, "rock", "Rock", mask, {
    order: 2,
    material: "stone",
    baseColor: ctx.values.baseColor === "#a57c5b" ? "#8b96a8" : ctx.values.baseColor,
    allowOverlap: true,
  });
  const paint = new Paint(rock.grid, ctx.palette, { rng: ctx.rngFor("rock-detail") });
  for (let i = 0; i < Math.round(ctx.values.detail / 8); i++) {
    const x = ctx.rngFor("cracks").int(W * 0.2, W * 0.8);
    const y = ctx.rngFor("cracks").int(H * 0.4, H * 0.85);
    paint.grid.line(x, y, x + ctx.rngFor("cracks").int(-4, 4), y + ctx.rngFor("cracks").int(2, 6), paint.color("#5d6578"));
  }
  const moss = ctx.rngFor("moss");
  for (let i = 0; i < Math.round(ctx.values.detail / 12); i++) {
    const x = moss.int(W * 0.25, W * 0.75);
    const y = moss.int(H * 0.45, H * 0.8);
    if (rock.grid.get(x, y) >= 0) paint.grid.set(x, y, paint.color("#53785b"));
  }
  components.push(rock);
  if (ctx.values.plantStyle === "crystal-rock") {
    components.push(
      createComponent(
        ctx,
        "crystals",
        "Crystals",
        (paint2) => {
          const rng = ctx.rngFor("crystals");
          const crystal = paint2.ramp(ctx.values.accentColor, 5);
          for (let i = 0; i < 3; i++) {
            const x = W * 0.35 + i * W * 0.15;
            const y = ground - H * (0.25 + rng.float(0, 0.2));
            const size = H * rng.float(0.12, 0.22);
            paint2.grid.triangle(x - 2, y, x + 2, y, x, y - size, crystal[2]);
            paint2.grid.triangle(x - 1, y, x + 1, y, x, y - size + 1, crystal[4]);
            paint2.grid.set(x, y - size, paint2.color("#fffaf0"));
          }
        },
        { order: 3, color: ctx.values.accentColor, material: "crystal", allowOverlap: true },
      ),
    );
  }
  return components;
}

function buildLog(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const ground = H - 1;
  const mask = createMask(
    {
      ...ctx,
      values: { ...ctx.values, thickness: 0 },
    },
    {
      shape: "capsule",
      x1: W * 0.2,
      y1: ground - H * 0.18,
      x2: W * 0.8,
      y2: ground - H * 0.18,
      thickness: Math.max(4, H * 0.18),
    },
  );
  const log = materialComponent(ctx, "log", "Log", mask, {
    order: 2,
    material: "wood",
    allowOverlap: true,
  });
  const paint = new Paint(log.grid, ctx.palette, { rng: ctx.rngFor("log-detail") });
  const ring = paint.ramp(ctx.values.baseColor, 4);
  const cx = W * 0.22;
  const cy = ground - H * 0.18;
  for (let radius = 1; radius < H * 0.08; radius += 2)
    paint.grid.ellipseOutline(cx, cy, radius, radius * 0.6, ring[1]);
  for (let i = 0; i < 5; i++)
    paint.grid.line(cx + 3, cy - 2 + i, W * 0.75, cy - 2 + i, ring[i % 2 ? 0 : 2]);
  const components = [];
  if (ctx.values.castShadow) components.push(shadowComponent(ctx, { radius: 0.32, order: 0 }));
  components.push(log);
  return components;
}

export const NATURE_TEMPLATES = [
  {
    id: "oak-tree",
    name: "Oak tree",
    category: "nature",
    description: "A broad, layered canopy over a sturdy trunk.",
    defaults: { treeStyle: "oak", leafColor: "#53785b", trunkColor: "#78503e", partCount: 5, baseColor: "#78503e", material: "wood" },
    params: [
      { key: "treeStyle", label: "Tree style", type: "select", options: ["oak", "pine", "sakura", "fantasy", "dead", "autumn"], default: "oak", group: "Tree", tier: "basic" },
      { key: "trunkHeight", label: "Trunk height", type: "range", min: 10, max: 70, step: 1, default: 38, group: "Tree", tier: "basic" },
      { key: "trunkThickness", label: "Trunk thickness", type: "range", min: 4, max: 40, step: 1, default: 16, group: "Tree", tier: "advanced" },
      { key: "branchCount", label: "Branch count", type: "range", min: 0, max: 12, step: 1, default: 4, group: "Tree", tier: "basic" },
      { key: "branchAngle", label: "Branch angle", type: "range", min: 0, max: 80, step: 1, default: 35, group: "Tree", tier: "advanced" },
      { key: "leafDensity", label: "Leaf density", type: "range", min: 0, max: 100, step: 1, default: 68, group: "Foliage", tier: "basic" },
      { key: "crownShape", label: "Foliage shape", type: "select", options: ["round", "wide", "tall", "spiky"], default: "round", group: "Foliage", tier: "basic" },
      { key: "leafColor", label: "Leaf color", type: "color", default: "#53785b", group: "Foliage", tier: "basic" },
      { key: "trunkColor", label: "Trunk color", type: "color", default: "#78503e", group: "Foliage", tier: "basic" },
      { key: "rootVisibility", label: "Root visibility", type: "range", min: 0, max: 100, step: 1, default: 20, group: "Tree", tier: "advanced" },
      { key: "textureDensity", label: "Bark texture", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Tree", tier: "advanced" },
    ],
    build: buildTree,
  },
  {
    id: "pine-tree",
    name: "Pine tree",
    category: "nature",
    description: "Stacked triangular tiers for cold forests and mountain edges.",
    defaults: { treeStyle: "pine", leafColor: "#31584c", trunkColor: "#5b3a2e", crownShape: "tall", partCount: 4, baseColor: "#5b3a2e", material: "wood" },
    params: NATURE_TEMPLATES_TREE_PARAMS(),
    build: buildTree,
  },
  {
    id: "sakura-tree",
    name: "Sakura tree",
    category: "nature",
    description: "Soft pink blossom clusters and a weathered trunk.",
    defaults: { treeStyle: "sakura", leafColor: "#f0a6b8", trunkColor: "#714735", crownShape: "wide", partCount: 6, baseColor: "#714735", material: "wood" },
    params: NATURE_TEMPLATES_TREE_PARAMS(),
    build: buildTree,
  },
  {
    id: "fantasy-tree",
    name: "Fantasy tree",
    category: "nature",
    description: "A luminous violet tree scattered with tiny sparks.",
    defaults: { treeStyle: "fantasy", leafColor: "#816594", trunkColor: "#4b3a63", partCount: 6, baseColor: "#4b3a63", material: "wood", emissionColor: "#ffd0e8", emissionIntensity: 8 },
    params: NATURE_TEMPLATES_TREE_PARAMS(),
    build: buildTree,
  },
  {
    id: "dead-tree",
    name: "Dead tree",
    category: "nature",
    description: "Bare crooked branches for dungeons and dark landscapes.",
    defaults: { treeStyle: "dead", trunkColor: "#5f574f", leafDensity: 0, partCount: 3, baseColor: "#5f574f", material: "wood" },
    params: NATURE_TEMPLATES_TREE_PARAMS(),
    build: buildTree,
  },
  {
    id: "bush",
    name: "Bush",
    category: "nature",
    description: "Layered leafy mounds that fill garden edges and forest floors.",
    defaults: { plantStyle: "bush", baseColor: "#53785b", partCount: 4, material: "organic" },
    params: NATURE_PLANT_PARAMS(),
    build: buildBush,
  },
  {
    id: "flower-cluster",
    name: "Flower cluster",
    category: "nature",
    description: "A handful of hand-placed blossoms on slender stems.",
    defaults: { plantStyle: "flower", baseColor: "#df8da3", accentColor: "#e1b568", partCount: 4, material: "organic", castShadow: false },
    params: NATURE_PLANT_PARAMS(),
    build: buildBush,
  },
  {
    id: "mushroom",
    name: "Mushroom",
    category: "nature",
    description: "A spotted cap on a pale stem for damp, magical corners.",
    defaults: { plantStyle: "mushroom", baseColor: "#fff0d7", accentColor: "#b95162", partCount: 3, material: "organic", castShadow: false },
    params: NATURE_PLANT_PARAMS(),
    build: buildBush,
  },
  {
    id: "grass-patch",
    name: "Grass patch",
    category: "terrain",
    description: "A tuft of blades that blends into any ground plane.",
    defaults: { plantStyle: "grass", baseColor: "#89aa75", partCount: 4, material: "organic", castShadow: false },
    params: NATURE_PLANT_PARAMS(),
    build: buildBush,
  },
  {
    id: "rock",
    name: "Rock",
    category: "nature",
    description: "A chunky boulder with cracks and moss.",
    defaults: { baseColor: "#8b96a8", material: "stone", partCount: 3, castShadow: true },
    params: [
      { key: "plantStyle", label: "Rock style", type: "select", options: ["plain", "crystal-rock"], default: "plain", group: "Rock", tier: "basic" },
      { key: "accentColor", label: "Crystal color", type: "color", default: "#29adff", group: "Rock", tier: "advanced" },
    ],
    build: buildRock,
  },
  {
    id: "log",
    name: "Log",
    category: "terrain",
    description: "A fallen trunk with visible growth rings.",
    defaults: { baseColor: "#78503e", material: "wood", partCount: 2, castShadow: true },
    params: [
      { key: "textureDensity", label: "Bark texture", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Log", tier: "advanced" },
    ],
    build: buildLog,
  },
];

function NATURE_TEMPLATES_TREE_PARAMS() {
  return [
    { key: "treeStyle", label: "Tree style", type: "select", options: ["oak", "pine", "sakura", "fantasy", "dead", "autumn"], default: "oak", group: "Tree", tier: "basic" },
    { key: "trunkHeight", label: "Trunk height", type: "range", min: 10, max: 70, step: 1, default: 38, group: "Tree", tier: "basic" },
    { key: "trunkThickness", label: "Trunk thickness", type: "range", min: 4, max: 40, step: 1, default: 16, group: "Tree", tier: "advanced" },
    { key: "branchCount", label: "Branch count", type: "range", min: 0, max: 12, step: 1, default: 4, group: "Tree", tier: "basic" },
    { key: "branchAngle", label: "Branch angle", type: "range", min: 0, max: 80, step: 1, default: 35, group: "Tree", tier: "advanced" },
    { key: "leafDensity", label: "Leaf density", type: "range", min: 0, max: 100, step: 1, default: 68, group: "Foliage", tier: "basic" },
    { key: "crownShape", label: "Foliage shape", type: "select", options: ["round", "wide", "tall", "spiky"], default: "round", group: "Foliage", tier: "basic" },
    { key: "leafColor", label: "Leaf color", type: "color", default: "#53785b", group: "Foliage", tier: "basic" },
    { key: "trunkColor", label: "Trunk color", type: "color", default: "#78503e", group: "Foliage", tier: "basic" },
    { key: "rootVisibility", label: "Root visibility", type: "range", min: 0, max: 100, step: 1, default: 20, group: "Tree", tier: "advanced" },
    { key: "textureDensity", label: "Bark texture", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Tree", tier: "advanced" },
  ];
}

function NATURE_PLANT_PARAMS() {
  return [
    { key: "plantStyle", label: "Plant style", type: "select", options: ["bush", "flower", "mushroom", "grass"], default: "bush", group: "Plant", tier: "basic" },
    { key: "accentColor", label: "Flower / cap color", type: "color", default: "#e1b568", group: "Plant", tier: "basic" },
    { key: "partCount", label: "Clusters", type: "range", min: 1, max: 12, step: 1, default: 4, group: "Plant", tier: "basic" },
  ];
}

// The first template is declared before the shared param helper; keep its
// schema explicit so it can be evaluated before helper hoisting at module load.
function oakParams() {
  return [
    { key: "treeStyle", label: "Tree style", type: "select", options: ["oak", "pine", "sakura", "fantasy", "dead", "autumn"], default: "oak", group: "Tree", tier: "basic" },
    { key: "trunkHeight", label: "Trunk height", type: "range", min: 10, max: 70, step: 1, default: 38, group: "Tree", tier: "basic" },
    { key: "trunkThickness", label: "Trunk thickness", type: "range", min: 4, max: 40, step: 1, default: 16, group: "Tree", tier: "advanced" },
    { key: "branchCount", label: "Branch count", type: "range", min: 0, max: 12, step: 1, default: 4, group: "Tree", tier: "basic" },
    { key: "branchAngle", label: "Branch angle", type: "range", min: 0, max: 80, step: 1, default: 35, group: "Tree", tier: "advanced" },
    { key: "leafDensity", label: "Leaf density", type: "range", min: 0, max: 100, step: 1, default: 68, group: "Foliage", tier: "basic" },
    { key: "crownShape", label: "Foliage shape", type: "select", options: ["round", "wide", "tall", "spiky"], default: "round", group: "Foliage", tier: "basic" },
    { key: "leafColor", label: "Leaf color", type: "color", default: "#53785b", group: "Foliage", tier: "basic" },
    { key: "trunkColor", label: "Trunk color", type: "color", default: "#78503e", group: "Foliage", tier: "basic" },
    { key: "rootVisibility", label: "Root visibility", type: "range", min: 0, max: 100, step: 1, default: 20, group: "Tree", tier: "advanced" },
    { key: "textureDensity", label: "Bark texture", type: "range", min: 0, max: 100, step: 1, default: 50, group: "Tree", tier: "advanced" },
  ];
}

// Replace the placeholder schema on the oak entry now that the helper exists.
NATURE_TEMPLATES[0].params = oakParams();