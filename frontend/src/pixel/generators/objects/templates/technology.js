// Technology templates: computers, robots, crates and machinery.
import {
  createComponent,
  materialComponent,
  createMask,
  shadowComponent,
} from "./common.js";

function buildTech(ctx) {
  const W = ctx.width;
  const H = ctx.height;
  const ground = H - 1;
  const kind = ctx.values.techStyle || "computer";
  const base = ctx.values.baseColor;
  const accent = ctx.values.accentColor;
  const screen = ctx.values.screenColor;
  const components = [];
  if (ctx.values.castShadow) components.push(shadowComponent(ctx, { radius: 0.28, order: 0 }));

  if (kind === "computer") {
    const monitorW = W * 0.64;
    const monitorH = H * 0.5;
    const x = (W - monitorW) / 2;
    const y = H * 0.12;
    components.push(
      createComponent(
        ctx,
        "monitor",
        "Monitor",
        (paint) => {
          const frame = paint.ramp(base, 4);
          paint.grid.roundedRect(x, y, monitorW, monitorH, 2, frame[1]);
          paint.grid.rect(x + 3, y + 3, monitorW - 6, monitorH - 7, paint.color(screen));
          const rng = ctx.rngFor("screen");
          for (let row = 0; row < 5; row++)
            paint.grid.rect(
              x + 5,
              y + 6 + row * Math.max(2, monitorH * 0.12),
              Math.max(3, (monitorW - 10) * (0.25 + rng.float(0, 0.55))),
              1,
              paint.color(row % 2 ? "#a5d5df" : "#fffaf0"),
            );
          paint.grid.rect(x + monitorW * 0.45, y + monitorH, Math.max(2, W * 0.04), H * 0.16, frame[1]);
          paint.grid.rect(x + monitorW * 0.3, ground - H * 0.1, monitorW * 0.4, Math.max(2, H * 0.04), frame[2]);
          paint.grid.rect(x + 4, ground - H * 0.04, monitorW * 0.7, Math.max(2, H * 0.08), frame[1]);
          for (let i = 0; i < 8; i++)
            paint.grid.set(
              x + 6 + (i * monitorW * 0.7) / 8,
              ground - H * 0.02,
              paint.color(i % 3 ? frame[0] : accent),
            );
        },
        { order: 2, color: base, material: "metal", allowOverlap: true },
      ),
    );
  } else if (kind === "robot") {
    const cx = W / 2;
    const bodyW = W * 0.4;
    const bodyH = H * 0.36;
    const bodyY = H * 0.44;
    components.push(
      createComponent(
        ctx,
        "body",
        "Robot",
        (paint) => {
          const metal = paint.ramp(base, 5);
          paint.grid.roundedRect(cx - bodyW / 2, bodyY, bodyW, bodyH, 2, metal[2]);
          paint.grid.roundedRect(cx - bodyW * 0.36, bodyY - H * 0.22, bodyW * 0.72, H * 0.2, 2, metal[2]);
          paint.grid.rect(cx - bodyW * 0.26, bodyY - H * 0.15, bodyW * 0.5, Math.max(2, H * 0.08), paint.color(screen));
          paint.grid.ellipse(cx - bodyW * 0.12, bodyY - H * 0.11, 1.5, 1.5, paint.color("#fffaf0"));
          paint.grid.ellipse(cx + bodyW * 0.12, bodyY - H * 0.11, 1.5, 1.5, paint.color("#fffaf0"));
          paint.grid.rect(cx - bodyW * 0.08, bodyY + bodyH * 0.25, bodyW * 0.16, Math.max(2, H * 0.08), paint.color(accent));
          paint.grid.rect(cx - bodyW * 0.6, bodyY + bodyH * 0.15, bodyW * 0.16, bodyH * 0.55, metal[1]);
          paint.grid.rect(cx + bodyW * 0.44, bodyY + bodyH * 0.15, bodyW * 0.16, bodyH * 0.55, metal[1]);
          paint.grid.rect(cx - bodyW * 0.28, ground - H * 0.14, bodyW * 0.18, H * 0.14, metal[1]);
          paint.grid.rect(cx + bodyW * 0.1, ground - H * 0.14, bodyW * 0.18, H * 0.14, metal[1]);
          paint.grid.line(cx, bodyY - H * 0.22, cx, bodyY - H * 0.3, metal[0]);
          paint.grid.set(cx, bodyY - H * 0.31, paint.color(accent));
        },
        { order: 2, color: base, material: "metal", allowOverlap: true },
      ),
    );
  } else if (kind === "crate") {
    const size = Math.min(W, H) * 0.62;
    const x = (W - size) / 2;
    const y = ground - size;
    components.push(
      createComponent(
        ctx,
        "crate",
        "Crate",
        (paint) => {
          const metal = paint.ramp(base, 5);
          paint.grid.rect(x, y, size, size, metal[2]);
          paint.grid.outlineRect(x, y, size, size, metal[0]);
          paint.grid.line(x, y, x + size, y + size, metal[1]);
          paint.grid.line(x + size, y, x, y + size, metal[1]);
          paint.grid.rect(x + size * 0.15, y + size * 0.15, size * 0.7, 2, metal[3]);
          paint.grid.rect(x + size * 0.15, y + size * 0.8, size * 0.7, 2, metal[3]);
          for (const corner of [
            [x, y],
            [x + size - 3, y],
            [x, y + size - 3],
            [x + size - 3, y + size - 3],
          ]) {
            paint.grid.rect(corner[0], corner[1], 3, 3, paint.color(accent));
            paint.grid.set(corner[0] + 1, corner[1] + 1, paint.color("#fffaf0"));
          }
        },
        { order: 2, color: base, material: "metal", allowOverlap: true },
      ),
    );
  } else {
    const bodyW = W * 0.68;
    const bodyH = H * 0.58;
    const x = (W - bodyW) / 2;
    const y = ground - bodyH;
    components.push(
      materialComponent(
        ctx,
        "machine",
        "Machine body",
        createMask(ctx, {
          shape: "rect",
          x,
          y,
          width: bodyW,
          height: bodyH,
          radius: 2,
        }),
        { order: 2, material: "metal", baseColor: base, allowOverlap: true },
      ),
    );
    components.push(
      createComponent(
        ctx,
        "detail",
        "Pipes, vents & lights",
        (paint) => {
          const metal = paint.ramp(base, 5);
          paint.grid.rect(x + bodyW * 0.1, y + bodyH * 0.12, bodyW * 0.35, bodyH * 0.16, metal[0]);
          for (let i = 0; i < 4; i++)
            paint.grid.rect(x + bodyW * 0.14 + i * bodyW * 0.07, y + bodyH * 0.15, Math.max(1, bodyW * 0.025), bodyH * 0.1, metal[3]);
          paint.grid.rect(x + bodyW * 0.52, y + bodyH * 0.12, bodyW * 0.36, 1, metal[3]);
          paint.grid.rect(x + bodyW * 0.52, y + bodyH * 0.3, bodyW * 0.36, 1, metal[3]);
          for (let i = 0; i < 5; i++)
            paint.grid.set(x + bodyW * 0.55 + i * bodyW * 0.06, y + bodyH * 0.15, paint.color(i % 2 ? accent : "#ffec27"));
          paint.grid.rect(x + bodyW * 0.2, y + bodyH * 0.55, Math.max(2, bodyW * 0.12), bodyH * 0.3, metal[1]);
          paint.grid.rect(x + bodyW * 0.58, y + bodyH * 0.55, Math.max(3, bodyW * 0.24), bodyH * 0.28, metal[0]);
          paint.grid.rect(x + bodyW * 0.62, y + bodyH * 0.6, bodyW * 0.16, bodyH * 0.18, paint.color(screen));
          for (let i = 0; i < 3; i++)
            paint.grid.rect(x - 2 - i * 3, y + bodyH * 0.2 + i * bodyH * 0.18, 3, 2, metal[1]);
        },
        { order: 3, color: base, material: "metal", allowOverlap: true },
      ),
    );
  }
  return components;
}

export const TECHNOLOGY_TEMPLATES = [
  {
    id: "computer",
    name: "Computer",
    category: "technology",
    description: "A chunky monitor and keyboard with a glowing screen.",
    defaults: { techStyle: "computer", baseColor: "#5f574f", accentColor: "#29adff", screenColor: "#1d2b53", material: "metal", partCount: 2, castShadow: true },
    params: TECH_PARAMS(),
    build: buildTech,
  },
  {
    id: "robot",
    name: "Robot",
    category: "technology",
    description: "A friendly boxy robot with a glowing face plate.",
    defaults: { techStyle: "robot", baseColor: "#aebccc", accentColor: "#29adff", screenColor: "#38445f", material: "metal", partCount: 2, castShadow: true },
    params: TECH_PARAMS(),
    build: buildTech,
  },
  {
    id: "sci-fi-crate",
    name: "Sci-fi crate",
    category: "technology",
    description: "A reinforced cargo crate with bright corner caps.",
    defaults: { techStyle: "crate", baseColor: "#5f574f", accentColor: "#29adff", screenColor: "#1d2b53", material: "metal", partCount: 2, castShadow: true },
    params: TECH_PARAMS(),
    build: buildTech,
  },
  {
    id: "machine",
    name: "Machine",
    category: "technology",
    description: "A rattling machine with vents, pipes and blinking lights.",
    defaults: { techStyle: "machine", baseColor: "#5f574f", accentColor: "#ff77a8", screenColor: "#29adff", material: "metal", partCount: 3, castShadow: true },
    params: TECH_PARAMS(),
    build: buildTech,
  },
];

function TECH_PARAMS() {
  return [
    { key: "techStyle", label: "Technology type", type: "select", options: ["computer", "robot", "crate", "machine"], default: "computer", group: "Technology", tier: "basic" },
    { key: "accentColor", label: "Accent color", type: "color", default: "#29adff", group: "Technology", tier: "basic" },
    { key: "screenColor", label: "Screen / light color", type: "color", default: "#1d2b53", group: "Technology", tier: "advanced" },
  ];
}