// Custom modular silhouette: a user-defined blob, block, cone or capsule.
import { distributePoints } from "../distribution.js";
import { createComponent, createMask, materialComponent } from "./common.js";

function buildCustom(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const ground = H - 1;
  const kind = ctx.values.customShape || "blob";
  let descriptor;
  if (kind === "block")
    descriptor = {
      shape: "rect",
      x: W * 0.18,
      y: H * 0.25,
      width: W * 0.64,
      height: H * 0.72,
      radius: Math.round((ctx.values.customRoundness / 100) * Math.min(W, H) * 0.15),
    };
  else if (kind === "triangle")
    descriptor = {
      shape: "triangle",
      x1: W / 2,
      y1: H * 0.12,
      x2: W * 0.1,
      y2: ground,
      x3: W * 0.9,
      y3: ground,
    };
  else if (kind === "capsule")
    descriptor = {
      shape: "capsule",
      x1: W / 2,
      y1: H * 0.25,
      x2: W / 2,
      y2: ground - 2,
      thickness: Math.max(2, W * (0.12 + ctx.values.customRoundness / 400)),
    };
  else if (kind === "canopy")
    descriptor = {
      shape: "canopy",
      cx: W / 2,
      cy: H * 0.4,
      rx: W * 0.34,
      ry: H * 0.3,
      clusters: Math.max(2, Math.round(ctx.values.partCount)),
      spread: 0.6,
      seed: ctx.seed,
    };
  else
    descriptor = {
      shape: "blob",
      cx: W / 2,
      cy: H * 0.55,
      rx: W * 0.32,
      ry: H * 0.34,
      jitter: ctx.values.customRoundness / 100,
      lobes: Math.max(4, Math.round(ctx.values.partCount)),
      seed: ctx.seed,
    };
  const mask = createMask(ctx, descriptor);
  const components = [
    materialComponent(ctx, "body", "Body", mask, {
      order: 2,
      material: ctx.values.material,
      baseColor: ctx.values.baseColor,
      allowOverlap: true,
    }),
  ];
  if (ctx.values.itemCount > 0) {
    components.push(
      createComponent(
        ctx,
        "details",
        "Surface details",
        (paint) => {
          const rng = ctx.rngFor("custom-details");
          const points = distributePoints(Math.round(ctx.values.itemCount) * 4, {
            width: W * 0.56,
            height: H * 0.5,
            method: "poisson",
            minDistance: Math.max(2, W * 0.05),
            rng,
          });
          const accent = paint.ramp(ctx.values.accentColor, 4);
          for (const point of points) {
            const x = W * 0.22 + point.x;
            const y = H * 0.3 + point.y;
            if (mask[Math.round(y) * W + Math.round(x)])
              paint.grid.set(x, y, accent[2]);
          }
        },
        { order: 3, color: ctx.values.accentColor, material: "crystal", allowOverlap: true },
      ),
    );
  }
  return components;
}

export const CUSTOM_TEMPLATES = [
  {
    id: "custom-object",
    name: "Custom object",
    category: "custom",
    description: "A modular silhouette with boolean-friendly shape and material controls.",
    defaults: { baseColor: "#816594", accentColor: "#e1b568", material: "stone", partCount: 6, itemCount: 2, castShadow: true },
    params: [
      { key: "customShape", label: "Base shape", type: "select", options: ["blob", "block", "triangle", "capsule", "canopy"], default: "blob", group: "Custom", tier: "basic" },
      { key: "customRoundness", label: "Roundness", type: "range", min: 0, max: 100, step: 1, default: 35, group: "Custom", tier: "basic" },
      { key: "partCount", label: "Lobes / clusters", type: "range", min: 3, max: 12, step: 1, default: 6, group: "Custom", tier: "advanced" },
      { key: "accentColor", label: "Surface accent", type: "color", default: "#e1b568", group: "Custom", tier: "advanced" },
      { key: "itemCount", label: "Detail points", type: "range", min: 0, max: 8, step: 1, default: 2, group: "Custom", tier: "advanced" },
    ],
    build: buildCustom,
  },
];