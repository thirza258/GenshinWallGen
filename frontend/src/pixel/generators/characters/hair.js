// Advanced modular hair. Styles are built from a shared cap, back silhouette,
// bangs, side locks, optional tails and hair accessories. Shading is directional
// and uses highlight clusters rather than a single flat fill.
import { Grid } from "../core/pixels.js";
import {
  applyOutline,
  characterRendering,
  hairPalette,
  shadeRamp,
} from "../../character-engine/shading.js";
import { faceMetrics, headGridDimensions } from "./face.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export const HAIR_STYLE_DEFINITIONS = {
  buzz: { category: "short", back: 0.22, volume: 0.78, bangs: "none", texture: "short" },
  "short-layered": { category: "short", back: 0.4, volume: 0.96, bangs: "side", layered: true },
  spiky: { category: "short", back: 0.46, volume: 1.04, bangs: "messy", spikes: true },
  textured: { category: "short", back: 0.52, volume: 1.02, bangs: "wispy", layered: true },
  bob: { category: "medium", back: 0.82, volume: 1.02, bangs: "straight", bob: true },
  "wolf-cut": { category: "medium", back: 0.95, volume: 1.1, bangs: "messy", layered: true, shaggy: true },
  "medium-layered": { category: "medium", back: 1.05, volume: 1.02, bangs: "side", layered: true },
  "side-swept": { category: "medium", back: 0.95, volume: 0.98, bangs: "side" },
  "long-straight": { category: "long", back: 1.9, volume: 1.04, bangs: "straight" },
  "long-wavy": { category: "long", back: 2.0, volume: 1.1, bangs: "curtain", wavy: true },
  "long-flowing": { category: "long", back: 2.2, volume: 1.14, bangs: "middle", wavy: true, flowing: true },
  "ponytail-high": { category: "ponytail", back: 0.44, volume: 0.96, bangs: "side", tail: "high" },
  "ponytail-low": { category: "ponytail", back: 0.46, volume: 0.94, bangs: "side", tail: "low" },
  "ponytail-side": { category: "ponytail", back: 0.5, volume: 0.98, bangs: "side", tail: "side" },
  "twintails-short": { category: "twintails", back: 0.44, volume: 0.96, bangs: "side", tails: "short" },
  "twintails-long": { category: "twintails", back: 0.48, volume: 1, bangs: "side", tails: "long" },
  "twintails-curled": { category: "twintails", back: 0.48, volume: 1.04, bangs: "side", tails: "curled" },
  curly: { category: "curly", back: 0.92, volume: 1.16, bangs: "wispy", curls: true },
  ringlets: { category: "curly", back: 1.25, volume: 1.2, bangs: "curtain", curls: true, ringlets: true },
  afro: { category: "curly", back: 0.7, volume: 1.45, bangs: "wispy", afro: true },
  braids: { category: "fantasy", back: 0.5, volume: 0.98, bangs: "side", braids: true },
  ornamental: { category: "fantasy", back: 0.62, volume: 1.05, bangs: "hime", braids: true, ornament: true },
  asymmetrical: { category: "special", back: 1.0, volume: 1, bangs: "side", asymmetric: true },
  ahoge: { category: "special", back: 0.54, volume: 1, bangs: "side", ahoge: true },
  undercut: { category: "special", back: 0.42, volume: 0.88, bangs: "side", undercut: true },
  bun: { category: "medium", back: 0.58, volume: 1, bangs: "side", bun: true },
  none: { category: "none", back: 0, volume: 0, bangs: "none", none: true },
};

export const HAIR_STYLE_ALIASES = {
  short: "short-layered",
  medium: "medium-layered",
  long: "long-straight",
  ponytail: "ponytail-high",
  twintails: "twintails-long",
  fantasy: "ornamental",
  custom: "long-wavy",
};

export function resolvedHairStyle(values = {}) {
  const requested = values.hairstyle || "short-layered";
  const id = HAIR_STYLE_ALIASES[requested] || requested;
  return { id, definition: HAIR_STYLE_DEFINITIONS[id] || HAIR_STYLE_DEFINITIONS["short-layered"] };
}

function paintEllipse(grid, cx, cy, rx, ry, painter) {
  const left = Math.floor(cx - rx);
  const right = Math.ceil(cx + rx);
  const top = Math.floor(cy - ry);
  const bottom = Math.ceil(cy + ry);
  for (let y = top; y <= bottom; y++)
    for (let x = left; x <= right; x++) {
      const nx = (x + 0.5 - cx) / Math.max(0.1, rx);
      const ny = (y + 0.5 - cy) / Math.max(0.1, ry);
      if (nx * nx + ny * ny <= 1) painter(x, y, nx, ny);
    }
}

export function buildHair(layout, values, palette, style) {
  const head = headGridDimensions(layout);
  const metrics = faceMetrics(layout, values);
  const rendering = characterRendering(values, layout);
  const { id: styleId, definition } = resolvedHairStyle(values);
  const headBottom = head.height - 1;
  const top = 4;
  const rows = Math.max(2, Math.round(layout.headH));
  const cx = head.width / 2;
  const hairColors = hairPalette(palette, values);
  const base = hairColors.ramp;
  const highlight = hairColors.ramp;
  const tip = hairColors.tip;
  const backView = values.view === "back";
  if (definition.none && (!values.facialHair || values.facialHair === "none"))
    return { back: null, front: null, tails: null };

  const volume = (0.85 + (values.hairVolume / 100) * 0.4) * (definition.volume || 1);
  const thickness = 0.82 + (values.hairThickness / 100) * 0.35;
  const lengthFactor = definition.back || 0;
  const requestedLength = 0.35 + (values.hairLength / 100) * 1.4;
  const backLength = Math.round(
    rows * Math.max(0.08, lengthFactor) * (definition.category === "long" ? requestedLength : 0.75 + (values.hairLength / 100) * 0.5) * thickness,
  );
  const sideLength = Math.round(
    rows * (0.24 + (values.sideLockLength / 100) * 0.9) * (values.sideHair ? 1 : 0),
  );
  const frontHeight = Math.min(256, headBottom + Math.max(2, sideLength) + 3);
  const backHeight = Math.min(256, headBottom + Math.max(2, backLength) + 4);
  const width = Math.max(head.width, Math.ceil(layout.headW * volume + 8));
  const back = new Grid(width, backHeight, -1);
  const front = new Grid(width, Math.min(256, frontHeight), -1);
  const tailWidth = Math.max(width, Math.ceil(layout.headW * 2.4));
  const tailHeight = Math.min(256, headBottom + Math.round(rows * 1.8) + 6);
  const tails = new Grid(tailWidth, tailHeight, -1);
  const tcx = tailWidth / 2;

  const colorAt = (y, lift = 0) => {
    const t = clamp((y - top) / Math.max(1, backLength + rows), 0, 1);
    if (values.hairGradient && t > 0.62) return tip[clamp(1 + Math.floor(t * 3) + lift, 0, tip.length - 1)];
    return base[clamp(3 + lift, 0, base.length - 1)];
  };
  const shadeAt = (x, half, y, lift = 0) => {
    const normalized = (x - cx) / Math.max(1, half);
    if (values.hairGradient && y > top + rows + backLength * 0.5) return colorAt(y, lift);
    return shadeRamp(base, normalized, rendering, { width: 0.8, contrast: 1 });
  };

  // Cap: a layered skull-hugging mass with a deliberate hairline.
  const buzz = styleId === "buzz";
  const capCy = top + rows * (buzz ? 0.14 : 0.34);
  const capRx = layout.headW * (buzz ? 0.47 : 0.58) * volume;
  const capRy = rows * (buzz ? 0.24 : 0.42 + thickness * 0.12);
  if (!definition.none) {
    paintEllipse(back, cx, capCy, capRx, capRy, (x, y, nx) => {
      back.set(x, y, shadeRamp(base, nx, rendering, { width: 0.9, contrast: 1.1 }));
    });
    // Side temples taper into the face framing.
    for (const side of [-1, 1]) {
      if (definition.undercut && side > 0) continue;
      if (backView === false && values.view === "side" && side !== metrics.facingSign) continue;
      const templeX = cx + side * layout.headW * 0.48 * volume;
      const templeBottom = top + rows * (buzz ? 0.28 : 0.6);
      for (let y = top; y < templeBottom; y++) {
        const t = (y - top) / Math.max(1, rows);
        const half = layout.headW * (buzz ? 0.04 : 0.06 + t * 0.03);
        for (let x = Math.round(templeX - half); x <= Math.round(templeX + half); x++)
          back.set(x, y, shadeRamp(base, side, rendering, { contrast: 1.1 }));
      }
    }
  }
  if (definition.undercut) {
    const shaved = palette.ramp(values.hairColor || "#38323b", 7);
    for (let y = top + 1; y < top + rows * 0.7; y++) {
      for (let x = Math.round(cx + layout.headW * 0.38); x < Math.round(cx + layout.headW * 0.57); x++) {
        if (back.get(x, y) >= 0 && (x + y) % 2 === 0) back.set(x, y, shaved[1]);
      }
    }
  }

  // Back length silhouettes.
  if (definition.back && values.backHair) {
    for (let row = 0; row <= backLength; row++) {
      const y = headBottom - Math.round(rows * 0.13) + row;
      if (y >= backHeight) break;
      const t = row / Math.max(1, backLength);
      let half = layout.headW * (0.5 * volume + t * 0.05);
      if (definition.bob) half *= 0.92 - t * 0.12;
      if (definition.flowing) half *= 0.92 + Math.sin(t * Math.PI) * 0.13;
      if (definition.wavy || values.hairTexture === "wavy" || values.hairTexture === "curly")
        half += Math.sin(t * Math.PI * 5.2) * 1.2;
      if (definition.asymmetric) half *= 0.82;
      let left = Math.round(cx - half);
      let right = Math.round(cx + half);
      if (definition.asymmetric) {
        if (row < backLength * 0.5) left = Math.round(cx - half * 0.5);
        else right = Math.round(cx + half * 0.75);
      }
      if (definition.undercut) right = Math.round(cx + half * 0.72);
      const bottomJag =
        (definition.shaggy || definition.spikes) && t > 0.72
          ? Math.round(Math.sin(row * 1.7) * 1.5)
          : 0;
      for (let x = left; x <= right + bottomJag; x++) {
        if (!back.inside(x, y) || back.get(x, y) >= 0) continue;
        let index = shadeAt(x, half, y);
        if (x <= left + 1) index = base[1];
        else if (x >= right - 1) index = base[2];
        if (definition.ringlets) {
          const cluster = Math.sin(row * 0.75 + x * 0.9);
          if (cluster > 0.72) index = base[4];
          else if (cluster < -0.8) index = base[1];
        }
        back.set(x, y, index);
      }
      if (definition.bob && row === backLength - 1)
        back.rect(left, y, right - left + 1, 1, base[1]);
    }
  }
  if (definition.bun) {
    paintEllipse(back, cx, top - 1, layout.headW * 0.22, rows * 0.2, (x, y, nx) => {
      back.set(x, y, shadeRamp(base, nx, rendering, { width: 0.8 }));
    });
    back.rect(cx - 1, top + 1, 2, 1, palette.nearest(values.accentColor));
  }
  if (definition.curls || values.hairTexture === "curly" || values.hairTexture === "coily") {
    if (definition.afro) {
      for (let i = 0; i < 14; i++) {
        const angle = (i / 14) * Math.PI * 2;
        const rx = layout.headW * 0.58 * volume;
        const ry = rows * 0.5;
        paintEllipse(
          back,
          cx + Math.cos(angle) * rx * 0.72,
          capCy + Math.sin(angle) * ry * 0.72,
          Math.max(1.5, layout.headW * 0.16),
          Math.max(1.5, rows * 0.18),
          (x, y, nx) => back.set(x, y, shadeRamp(base, nx, rendering)),
        );
      }
    } else if (definition.back) {
      for (let y = headBottom; y < headBottom + backLength; y += 4) {
        for (const side of [-1, 1]) {
          const x = cx + side * layout.headW * 0.48 * volume + Math.sin(y * 0.7) * 1.4;
          paintEllipse(back, x, y, Math.max(1, layout.headW * 0.16), Math.max(1, rows * 0.14), (px, py, nx) =>
            back.set(px, py, shadeRamp(base, nx, rendering)),
          );
        }
      }
    }
  }

  // Hair shine: deliberate highlight clusters, not a flat gradient.
  if (values.hairShine > 10) {
    const shineStrength = values.hairShine / 100;
    const strings = shineStrength > 0.55 ? 3 : 2;
    for (let i = 0; i < strings; i++) {
      const startX = cx + (rendering.lightFromLeft ? -1 : 1) * (layout.headW * (0.08 + i * 0.12));
      const startY = top + Math.round(rows * (0.12 + i * 0.05));
      const length = Math.max(2, Math.round(rows * (0.22 + i * 0.05)));
      for (let step = 0; step < length; step++) {
        const x = Math.round(startX + step * (rendering.lightFromLeft ? 0.22 : -0.22));
        const y = startY + step;
        if (back.get(x, y) >= 0) back.set(x, y, highlight[clamp(2 + (step > length / 2 ? 1 : 0), 0, highlight.length - 1)]);
      }
    }
  }

  // Tails / braids live on their own part so secondary motion can animate them.
  const drawTail = (baseX, direction, length, curl = false) => {
    for (let i = 0; i < length; i++) {
      const t = i / Math.max(1, length - 1);
      const x = baseX + direction * (t * layout.headW * 0.65 + Math.sin(t * 7) * (curl ? 2.4 : 1.2));
      const y = headBottom - rows * 0.2 + i;
      const size = Math.max(1, Math.round(layout.headW * 0.2 * (1 - t * 0.5)));
      paintEllipse(tails, x, y, size, Math.max(1, size * 0.8), (px, py, nx) =>
        tails.set(px, py, shadeRamp(base, nx, rendering, { contrast: 1.1 })),
      );
      tails.set(x, y, i % 5 === 0 ? base[4] : colorAt(y));
      if (i === Math.round(length * 0.2)) {
        tails.rect(x - 1, y, 2, 1, palette.nearest(values.accentColor));
        tails.set(x - 1, y - 1, palette.nearest(values.accentColor));
        tails.set(x + 1, y - 1, palette.nearest(values.accentColor));
      }
    }
  };
  if (definition.tail) {
    const side = definition.tail === "side" ? 1 : 0;
    const length = Math.round(rows * (1.4 + (values.hairLength / 100) * 1.8));
    drawTail(tcx + (side ? layout.headW * 0.4 : 0), side || (definition.tail === "high" ? 1 : -1), length);
  }
  if (definition.tails) {
    const length = Math.round(rows * (definition.tails === "short" ? 1.1 : definition.tails === "curled" ? 2.1 : 1.9));
    drawTail(tcx - layout.headW * 0.48, -1, length, definition.tails === "curled");
    drawTail(tcx + layout.headW * 0.48, 1, length, definition.tails === "curled");
  }
  const hairAccessoryColor = palette.nearest(values.hairAccessoryColor || values.accentColor);
  if (definition.braids || values.hairAccessory === "ribbon") {
    const braidCount = definition.braids ? 2 : 0;
    for (let sideIndex = 0; sideIndex < braidCount; sideIndex++) {
      const side = sideIndex === 0 ? -1 : 1;
      const x = tcx + side * layout.headW * 0.38;
      const length = Math.round(rows * (0.8 + (values.hairLength / 100) * 1.2));
      for (let row = 0; row < length; row++) {
        const y = headBottom - rows * 0.1 + row;
        const bump = row % 4 === 0 ? 1 : 0;
        const width = Math.max(1, Math.round(layout.headW * 0.12) + bump);
        for (let px = Math.round(x - width / 2); px <= Math.round(x + width / 2); px++)
          tails.set(px, y, row % 4 === 0 ? base[4] : base[3]);
      }
    }
    if (values.hairAccessory === "ribbon" || definition.ornament) {
      const x = tcx + layout.headW * 0.38;
      const y = headBottom - rows * 0.1;
      tails.triangle(x - 3, y, x - 1, y - 1, x - 1, y + 2, hairAccessoryColor);
      tails.triangle(x + 3, y, x + 1, y - 1, x + 1, y + 2, hairAccessoryColor);
      tails.set(x, y, hairAccessoryColor);
    }
  }

  // Front bangs and face-framing locks.
  if (!backView && definition.bangs !== "none" && values.bangs !== "none") {
    const bangs = values.bangs === "none" ? definition.bangs : values.bangs;
    const eyeClearance = Math.max(top + 1, metrics.eyeY - metrics.eyeH - 1);
    const bangBottom = values.bangsCoverEyes
      ? top + Math.round(rows * 0.64)
      : Math.min(eyeClearance, top + Math.round(rows * 0.56));
    const half = layout.headW * 0.54 * volume;
    const left = Math.round(cx - half);
    const right = Math.round(cx + half);
    const bangColor = (x, y) => {
      const normalized = (x - cx) / Math.max(1, half);
      let index = shadeRamp(base, normalized, rendering, { width: 0.8, contrast: 1.15 });
      if (y <= top + 1) index = base[4];
      return index;
    };
    const fillBang = (x, from, to) => {
      for (let y = from; y <= to; y++) front.set(x, y, bangColor(x, y));
    };
    if (bangs === "straight" || bangs === "hime") {
      for (let x = left; x <= right; x++) {
        const strand = Math.abs((x - cx) / Math.max(1, layout.headW * 0.17));
        const lower = bangBottom + (Math.round(strand) % 2 === 0 ? 0 : 1);
        fillBang(x, Math.max(0, top - 1), Math.min(lower, eyeClearance));
      }
      // Strand separations create a readable fringe.
      for (let x = left + 2; x <= right; x += Math.max(3, Math.round(layout.headW / 5))) {
        for (let y = top + 1; y < bangBottom; y++) {
          if (front.get(x, y) >= 0) front.set(x, y, base[1]);
        }
      }
      if (bangs === "hime") {
        for (const side of [-1, 1]) {
          const x = Math.round(cx + side * layout.headW * 0.5);
          for (let y = top; y < Math.min(front.height, top + rows * 0.92); y++)
            for (let px = Math.min(x, x + side * 1); px <= Math.max(x, x + side * 1); px++)
              front.set(px, y, base[side < 0 ? 2 : 3]);
        }
      }
    } else if (bangs === "middle" || bangs === "curtain") {
      const partX = cx + (metrics.rendering.lightFromLeft ? -1 : 1);
      for (const side of [-1, 1]) {
        const edge = Math.round(cx + side * half);
        const inner = Math.round(cx + side * 1);
        const tipY = bangBottom + (bangs === "curtain" ? 2 : 0);
        front.polygon(
          [
            [inner, Math.max(0, top - 1)],
            [edge, top + 1],
            [edge, tipY],
            [inner + side * Math.round(layout.headW * 0.15), bangBottom],
          ],
          base[3],
        );
        for (let x = Math.min(edge, inner); x <= Math.max(edge, inner); x++) {
          for (let y = top; y <= tipY; y++) {
            if (front.get(x, y) >= 0) front.set(x, y, bangColor(x, y));
          }
        }
      }
      front.set(partX, top, base[4]);
    } else if (bangs === "messy" || bangs === "wispy" || bangs === "side") {
      if (bangs === "side") {
        const sweep = metrics.rendering.lightFromLeft ? 1 : -1;
        const partX = Math.round(cx - sweep * layout.headW * 0.26);
        front.polygon(
          [
            [partX, Math.max(0, top - 1)],
            [Math.round(cx + sweep * half), top + 1],
            [Math.round(cx + sweep * half * 0.9), bangBottom + 1],
            [partX + sweep * 2, bangBottom],
          ],
          base[3],
        );
        for (let x = Math.min(partX, Math.round(cx + sweep * half)); x <= Math.max(partX, Math.round(cx + sweep * half)); x++)
          for (let y = top; y <= bangBottom + 1; y++)
            if (front.get(x, y) >= 0) front.set(x, y, bangColor(x, y));
      } else {
        const spikes = Math.max(3, Math.round(layout.headW / 3));
        for (let i = 0; i < spikes; i++) {
          const x = left + Math.round((i / Math.max(1, spikes - 1)) * (right - left));
          const length = Math.max(2, Math.round(rows * (0.18 + ((i * 7) % 5) * 0.04) + (bangs === "wispy" ? 1 : 0)));
          const width = bangs === "wispy" ? 1 : 2;
          front.triangle(x - width, top - 1, x + width, top - 1, x + (i % 2 ? 1 : -1), Math.min(eyeClearance, top + length), base[3]);
        }
      }
    }
    // Highlight clusters on the fringe.
    if (values.hairShine > 20) {
      const startX = cx + (rendering.lightFromLeft ? -1 : 1) * layout.headW * 0.2;
      for (let i = 0; i < Math.max(1, Math.round((bangBottom - top) / 3)); i++) {
        const x = Math.round(startX + i * (rendering.lightFromLeft ? 0.35 : -0.35));
        const y = top + 1 + i;
        if (front.get(x, y) >= 0) front.set(x, y, highlight[3]);
      }
    }
  } else if (!backView && !definition.none) {
    // Even with no bangs, draw a clean hairline at the crown.
    for (let x = Math.round(cx - layout.headW * 0.42); x <= Math.round(cx + layout.headW * 0.42); x++)
      front.set(x, top, base[3]);
  }

  if (values.sideHair && !backView && !definition.none && !["buzz", "undercut"].includes(styleId)) {
    for (const side of [-1, 1]) {
      if (values.view === "side" && side !== metrics.facingSign) continue;
      const x = Math.round(cx + side * layout.headW * 0.53 * volume);
      const length = Math.max(1, Math.round(rows * (0.24 + (values.sideLockLength / 100) * 0.92)));
      for (let row = 0; row < length; row++) {
        const t = row / Math.max(1, length);
        const offset = Math.round(Math.sin(t * Math.PI) * 1.2);
        const px = x - side * offset;
        const width = Math.max(1, Math.round(layout.headW * (0.08 - t * 0.03)));
        for (let dx = 0; dx < width; dx++) {
          const xx = px + side * dx;
          if (front.inside(xx, top + 1 + row))
            front.set(xx, top + 1 + row, shadeRamp(base, side * (dx + 1) * 0.3, rendering));
        }
        if (row % 4 === 0) front.set(px, top + 1 + row, base[4]);
      }
    }
  }

  if (values.ahoge || definition.ahoge) {
    const startX = Math.round(cx + (rendering.lightFromLeft ? 2 : -2));
    const arr = [
      [startX, top - 1],
      [startX + 1, top - 2],
      [startX + 2, top - 4],
      [startX + 1, top - 5],
      [startX, top - 4],
    ];
    for (const [x, y] of arr) if (front.inside(x, y) && y >= 0) front.set(x, y, base[4]);
    front.set(startX, top - 1, highlight[3]);
  }

  // Hair accessory system.
  const accessoryColor = palette.ramp(values.hairAccessoryColor || values.accentColor, 5);
  const accessory = values.hairAccessory;
  const ax = Math.round(cx + (rendering.lightFromLeft ? layout.headW * 0.34 : -layout.headW * 0.34));
  const ay = top + Math.round(rows * 0.24);
  if (accessory === "ribbon") {
    front.triangle(ax - 3, ay, ax - 1, ay - 2, ax - 1, ay + 2, accessoryColor[2]);
    front.triangle(ax + 3, ay, ax + 1, ay - 2, ax + 1, ay + 2, accessoryColor[2]);
    front.set(ax, ay, accessoryColor[4]);
    front.set(ax, ay + 1, accessoryColor[1]);
  } else if (accessory === "hairpin") {
    for (let i = 0; i < 3; i++) front.set(ax + i, ay + i - 1, accessoryColor[3]);
    front.set(ax + 2, ay + 2, palette.nearest("#fffaf0"));
  } else if (accessory === "flower") {
    for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) front.set(ax + dx, ay + dy, accessoryColor[2]);
    front.set(ax, ay, palette.nearest("#fff0b8"));
  } else if (accessory === "tiara") {
    for (let i = -3; i <= 3; i++) front.set(ax + i, ay + Math.abs(i) - 2, accessoryColor[3]);
    front.set(ax, ay - 2, palette.nearest("#fffaf0"));
  } else if (accessory === "headband") {
    for (let i = -Math.round(layout.headW * 0.4); i <= Math.round(layout.headW * 0.4); i++)
      front.set(cx + i, top + 1 + Math.round(Math.abs(i) * 0.15), accessoryColor[2]);
  } else if (accessory === "bells") {
    front.set(ax, ay, accessoryColor[4]);
    front.set(ax + 1, ay + 1, accessoryColor[2]);
  } else if (accessory === "ornament") {
    for (let i = 0; i < 4; i++) front.set(ax + i, ay + (i % 2), accessoryColor[i % accessoryColor.length]);
    front.set(ax + 2, ay + 2, palette.nearest("#d94f85"));
  }

  // Facial hair is part of the hair system and respects the same silhouette.
  if (values.facialHair && values.facialHair !== "none") {
    const beard = base[1];
    const mouthY = metrics.eyeY + metrics.eyeH + Math.round(rows * 0.12);
    const chinY = top + rows - 2;
    if (values.facialHair === "stubble" || values.facialHair === "sideburns") {
      for (let y = mouthY - 1; y <= chinY; y++)
        for (let x = Math.round(cx - layout.headW * 0.3); x <= Math.round(cx + layout.headW * 0.3); x++)
          if ((x + y) % 3 === 0) front.set(x, y, beard);
    } else if (values.facialHair === "beard") {
      front.ellipse(cx, chinY, layout.headW * 0.3, Math.max(1, rows * 0.16), beard);
      front.rect(cx - layout.headW * 0.26, mouthY - 1, layout.headW * 0.52, 2, beard);
    } else if (values.facialHair === "mustache") {
      front.rect(cx - layout.headW * 0.18, mouthY - 1, layout.headW * 0.36, 1, beard);
    } else {
      front.rect(cx - layout.headW * 0.1, mouthY - 1, layout.headW * 0.2, 1, beard);
      front.rect(cx - 1, mouthY, 2, 2, beard);
    }
  }

  applyOutline(back, values, palette, style, values.hairColor);
  applyOutline(front, values, palette, style, values.hairColor);
  if (definition.tail || definition.tails || definition.braids) applyOutline(tails, values, palette, style, values.hairColor);

  return {
    back: { grid: back, width, height: backHeight, pivotX: cx, pivotY: headBottom },
    front: backView
      ? null
      : { grid: front, width, height: Math.min(256, frontHeight), pivotX: cx, pivotY: headBottom },
    tails:
      definition.tail || definition.tails || definition.braids
        ? { grid: tails, width: tailWidth, height: tailHeight, pivotX: tcx, pivotY: headBottom }
        : null,
    style: styleId,
  };
}