import { getCharacter } from "./characters.js";
import { DEFAULT_FONT_STACK, DISPLAY_FONT_STACK, ELEMENT_COLORS } from "./constants.js";
import type {
  EffectLayer,
  Gradient,
  ImageLayer,
  Layer,
  ShapeLayer,
  TextLayer,
  WallpaperProject,
  WidgetLayer,
} from "./schema.js";

export interface RenderCanvas {
  width: number;
  height: number;
  getContext(type: "2d"): CanvasRenderingContext2D | null;
}

export interface RenderImage {
  width: number;
  height: number;
  naturalWidth?: number;
  naturalHeight?: number;
}

export interface RenderOptions {
  createCanvas: (width: number, height: number) => RenderCanvas;
  loadImage: (assetId: string) => Promise<RenderImage | null>;
  scale?: number;
  now?: Date;
  locale?: string;
  onProgress?: (progress: number, message?: string) => void;
  signal?: AbortSignal;
  /** Override the background behind the project canvas. */
  background?: string;
}

interface RenderContext {
  project: WallpaperProject;
  ctx: CanvasRenderingContext2D;
  options: RenderOptions;
  scale: number;
}

const FONT_STACKS: Record<string, string> = {
  Inter: DEFAULT_FONT_STACK,
  Cinzel: DISPLAY_FONT_STACK,
  "Noto Sans SC": '"Noto Sans SC", "Inter", system-ui, sans-serif',
};

export function fontStack(family: string): string {
  return FONT_STACKS[family] ?? `"${family}", ${DEFAULT_FONT_STACK}`;
}

function checkAbort(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException("Render cancelled", "AbortError");
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = clamp(radius, 0, Math.min(width, height) / 2);
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, width, height, r);
  } else {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}

function resolveFill(
  ctx: CanvasRenderingContext2D,
  fill: string | Gradient,
  width: number,
  height: number,
): string | CanvasGradient {
  if (typeof fill === "string") return fill;
  if (fill.type === "radial") {
    const radius = Math.max(width, height) / 2;
    const gradient = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, radius);
    for (const stop of fill.stops) gradient.addColorStop(stop.offset, stop.color);
    return gradient;
  }
  const angle = ((fill.angle % 360) * Math.PI) / 180;
  const length = Math.abs(width * Math.cos(angle)) + Math.abs(height * Math.sin(angle));
  const cx = width / 2;
  const cy = height / 2;
  const dx = (Math.cos(angle) * length) / 2;
  const dy = (Math.sin(angle) * length) / 2;
  const gradient = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  for (const stop of fill.stops) gradient.addColorStop(stop.offset, stop.color);
  return gradient;
}

function isTransparent(fill: string | Gradient): boolean {
  return typeof fill === "string" && (fill === "transparent" || fill === "none" || fill === "");
}

function applyShadow(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  scale: number,
): void {
  const { shadow, glow } = layer.effects;
  if (glow.enabled) {
    ctx.shadowColor = glow.color;
    ctx.shadowBlur = glow.blur * scale;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    return;
  }
  if (shadow.enabled) {
    ctx.shadowColor = shadow.color;
    ctx.shadowBlur = shadow.blur * scale;
    ctx.shadowOffsetX = shadow.offsetX * scale;
    ctx.shadowOffsetY = shadow.offsetY * scale;
  }
}

function clearShadow(ctx: CanvasRenderingContext2D): void {
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

function imageFilterString(layer: ImageLayer, scale: number): string {
  const f = layer.filters;
  const parts: string[] = [];
  if (f.brightness !== 1) parts.push(`brightness(${f.brightness})`);
  if (f.contrast !== 1) parts.push(`contrast(${f.contrast})`);
  if (f.saturation !== 1) parts.push(`saturate(${f.saturation})`);
  if (f.grayscale > 0) parts.push(`grayscale(${f.grayscale})`);
  if (f.sepia > 0) parts.push(`sepia(${f.sepia})`);
  if (f.hueRotate !== 0) parts.push(`hue-rotate(${f.hueRotate}deg)`);
  if (layer.effects.blur.enabled && layer.effects.blur.radius > 0) {
    parts.push(`blur(${layer.effects.blur.radius * scale}px)`);
  }
  return parts.join(" ");
}

function drawMissingAsset(
  ctx: CanvasRenderingContext2D,
  layer: ImageLayer,
  width: number,
  height: number,
): void {
  ctx.save();
  ctx.fillStyle = "rgba(20,26,38,0.9)";
  roundRectPath(ctx, 0, 0, width, height, layer.cornerRadius);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,120,120,0.65)";
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  roundRectPath(ctx, 2, 2, Math.max(1, width - 4), Math.max(1, height - 4), layer.cornerRadius);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "rgba(255,190,190,0.9)";
  ctx.font = `600 ${Math.max(12, Math.min(width, height) * 0.05)}px ${DEFAULT_FONT_STACK}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Missing asset", width / 2, height / 2 - 10);
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.font = `400 ${Math.max(9, Math.min(width, height) * 0.03)}px ${DEFAULT_FONT_STACK}`;
  ctx.fillText(layer.assetId, width / 2, height / 2 + Math.max(16, Math.min(width, height) * 0.05));
  ctx.restore();
}

async function drawImageLayer(
  context: RenderContext,
  layer: ImageLayer,
): Promise<void> {
  const { ctx, options, scale } = context;
  const width = layer.width;
  const height = layer.height;
  const image = await options.loadImage(layer.assetId);
  if (!image) {
    drawMissingAsset(ctx, layer, width, height);
    return;
  }

  const iw = image.naturalWidth ?? image.width;
  const ih = image.naturalHeight ?? image.height;
  if (!iw || !ih) {
    drawMissingAsset(ctx, layer, width, height);
    return;
  }

  // Draw a silhouette first so the shadow is not clipped by the image mask.
  const hasShadow = layer.effects.shadow.enabled || layer.effects.glow.enabled;
  if (hasShadow) {
    ctx.save();
    applyShadow(ctx, layer, scale);
    ctx.fillStyle = "rgba(0,0,0,0.001)";
    roundRectPath(ctx, 0, 0, width, height, layer.cornerRadius);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  roundRectPath(ctx, 0, 0, width, height, layer.cornerRadius);
  ctx.clip();
  const filter = imageFilterString(layer, scale);
  if (filter) ctx.filter = filter;

  if (layer.fit === "stretch") {
    ctx.drawImage(image as unknown as CanvasImageSource, 0, 0, width, height);
  } else if (layer.fit === "contain") {
    const fitScale = Math.min(width / iw, height / ih);
    const dw = iw * fitScale;
    const dh = ih * fitScale;
    ctx.drawImage(
      image as unknown as CanvasImageSource,
      (width - dw) / 2,
      (height - dh) / 2,
      dw,
      dh,
    );
  } else {
    const coverScale = Math.max(width / iw, height / ih);
    const cropW = Math.min(iw, width / coverScale);
    const cropH = Math.min(ih, height / coverScale);
    const sx = clamp((iw - cropW) * layer.focalX, 0, iw - cropW);
    const sy = clamp((ih - cropH) * layer.focalY, 0, ih - cropH);
    ctx.drawImage(
      image as unknown as CanvasImageSource,
      sx,
      sy,
      cropW,
      cropH,
      0,
      0,
      width,
      height,
    );
  }
  ctx.restore();

  if (layer.borderWidth > 0 && layer.borderColor !== "transparent") {
    ctx.save();
    ctx.strokeStyle = layer.borderColor;
    ctx.lineWidth = layer.borderWidth;
    roundRectPath(
      ctx,
      layer.borderWidth / 2,
      layer.borderWidth / 2,
      width - layer.borderWidth,
      height - layer.borderWidth,
      Math.max(0, layer.cornerRadius - layer.borderWidth / 2),
    );
    ctx.stroke();
    ctx.restore();
  }
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  const paragraphs = text.split(/\r?\n/);
  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) {
      lines.push("");
      continue;
    }
    const words = paragraph.split(/(\s+)/);
    let current = "";
    for (const word of words) {
      if (!word) continue;
      const candidate = current + word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current.trim()) {
        lines.push(current.trimEnd());
        current = "";
      }
      if (ctx.measureText(word).width <= maxWidth) {
        current = word.trimStart();
      } else {
        // Break long words and CJK runs character by character.
        let chunk = "";
        for (const char of word) {
          const test = chunk + char;
          if (ctx.measureText(test).width <= maxWidth) {
            chunk = test;
          } else {
            if (chunk) lines.push(chunk);
            chunk = char;
          }
        }
        current = chunk;
      }
    }
    if (current.trim()) lines.push(current.trimEnd());
  }
  return lines;
}

function drawTextLayer(
  context: RenderContext,
  layer: TextLayer,
): void {
  const { ctx, options } = context;
  const content = layer.uppercase ? layer.content.toUpperCase() : layer.content;
  if (!content.trim()) return;
  ctx.save();
  ctx.font = `${layer.italic ? "italic " : ""}${layer.fontWeight} ${layer.fontSize}px ${fontStack(layer.fontFamily)}`;
  const letterSpacing = layer.letterSpacing;
  if ("letterSpacing" in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${letterSpacing}px`;
  }
  ctx.textAlign = layer.align;
  ctx.textBaseline = "top";
  const lines = wrapText(ctx, content, layer.width);
  const lineHeight = layer.fontSize * layer.lineHeight;
  const totalHeight = lines.length * lineHeight;
  const startY =
    layer.valign === "middle"
      ? (layer.height - totalHeight) / 2
      : layer.valign === "bottom"
        ? layer.height - totalHeight
        : 0;
  const x = layer.align === "center" ? layer.width / 2 : layer.align === "right" ? layer.width : 0;
  const fill = layer.fill ?? layer.color;
  ctx.fillStyle = resolveFill(ctx, fill, layer.width, layer.height);
  applyShadow(ctx, layer, context.scale);
  for (let index = 0; index < lines.length; index += 1) {
    ctx.fillText(lines[index] ?? "", x, startY + index * lineHeight);
  }
  ctx.restore();
  void options;
}

function drawShapePath(
  ctx: CanvasRenderingContext2D,
  layer: ShapeLayer,
): void {
  const { width, height, shape } = layer;
  ctx.beginPath();
  if (shape === "rect") {
    roundRectPath(ctx, 0, 0, width, height, layer.radius);
    return;
  }
  if (shape === "ellipse") {
    ctx.ellipse(width / 2, height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
    return;
  }
  if (shape === "line") {
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    return;
  }
  const sides = Math.max(3, layer.sides);
  const cx = width / 2;
  const cy = height / 2;
  const rx = width / 2;
  const ry = height / 2;
  const points = shape === "star" ? sides * 2 : sides;
  for (let index = 0; index < points; index += 1) {
    const angle = (Math.PI * 2 * index) / points - Math.PI / 2;
    const radius = shape === "star" && index % 2 === 1 ? 0.45 : 1;
    const px = cx + Math.cos(angle) * rx * radius;
    const py = cy + Math.sin(angle) * ry * radius;
    if (index === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawShapeLayer(
  context: RenderContext,
  layer: ShapeLayer,
): void {
  const { ctx, scale } = context;
  ctx.save();
  drawShapePath(ctx, layer);
  if (!isTransparent(layer.fill)) {
    ctx.fillStyle = resolveFill(ctx, layer.fill, layer.width, layer.height);
    applyShadow(ctx, layer, scale);
    ctx.fill();
    clearShadow(ctx);
  }
  if (layer.strokeWidth > 0 && layer.stroke !== "transparent") {
    ctx.strokeStyle = layer.stroke;
    ctx.lineWidth = layer.strokeWidth;
    ctx.stroke();
  }
  ctx.restore();
}

function formatClock(now: Date, locale: string, hour12: boolean): { time: string; date: string } {
  const time = new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12,
  }).format(now);
  const date = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(now);
  return { time, date };
}

function widgetText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  color: string,
  align: CanvasTextAlign = "left",
): void {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "top";
  ctx.fillText(text, x, y);
}

function drawWidgetLayer(
  context: RenderContext,
  layer: WidgetLayer,
): void {
  const { ctx, options } = context;
  const now = options.now ?? new Date();
  const locale = options.locale ?? "en-US";
  const config = layer.config as Record<string, unknown>;
  const characterId = typeof config.characterId === "string" ? config.characterId : "furina";
  const profile = getCharacter(characterId);
  const accent = layer.accent;
  const family = fontStack(layer.fontFamily);
  const pad = Math.max(14, Math.round(layer.fontSize * 0.45));

  ctx.save();
  if (layer.showPanel) {
    ctx.fillStyle = layer.panelColor;
    roundRectPath(ctx, 0, 0, layer.width, layer.height, Math.min(24, layer.height / 4));
    ctx.fill();
    ctx.strokeStyle = accent.startsWith("#") ? `${accent}44` : "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1;
    roundRectPath(ctx, 0.5, 0.5, layer.width - 1, layer.height - 1, Math.min(24, layer.height / 4));
    ctx.stroke();
  }
  ctx.textBaseline = "top";

  if (layer.kind === "clock") {
    const { time, date } = formatClock(now, locale, Boolean(config.hour12));
    const big = Math.min(layer.fontSize, layer.height * 0.55);
    widgetText(ctx, time, pad, pad * 0.7, `600 ${big}px ${family}`, layer.color, layer.align);
    if (layer.height > big * 1.7) {
      widgetText(
        ctx,
        date.toUpperCase(),
        layer.align === "center" ? layer.width / 2 : layer.align === "right" ? layer.width - pad : pad,
        pad * 0.7 + big * 1.05,
        `500 ${Math.max(9, big * 0.22)}px ${family}`,
        accent,
        layer.align,
      );
    }
  } else if (layer.kind === "date") {
    const day = new Intl.DateTimeFormat(locale, { day: "2-digit" }).format(now);
    const month = new Intl.DateTimeFormat(locale, { month: "long" }).format(now);
    const weekday = new Intl.DateTimeFormat(locale, { weekday: "long" }).format(now);
    const big = Math.min(layer.fontSize * 1.6, layer.height * 0.55);
    if (layer.height > 80) {
      widgetText(ctx, day, pad, pad * 0.4, `600 ${big}px ${family}`, layer.color, layer.align);
      widgetText(
        ctx,
        `${weekday.toUpperCase()} · ${month.toUpperCase()}`,
        pad,
        pad * 0.4 + big * 1.02,
        `500 ${Math.max(8, big * 0.2)}px ${family}`,
        accent,
        layer.align,
      );
    } else {
      widgetText(
        ctx,
        `${weekday.toUpperCase()} · ${day} ${month.toUpperCase()}`,
        pad,
        pad * 0.55,
        `500 ${Math.max(9, layer.fontSize * 0.8)}px ${family}`,
        layer.color,
        layer.align,
      );
    }
  } else if (layer.kind === "character") {
    const name = profile?.name ?? "Traveler";
    const title = profile?.title ?? "A wanderer of Teyvat";
    const meta = profile ? `${profile.element} · ${profile.weapon}` : "Adventurer";
    widgetText(ctx, name.toUpperCase(), pad, pad * 0.65, `600 ${layer.fontSize}px ${family}`, layer.color, layer.align);
    widgetText(ctx, title, pad, pad * 0.65 + layer.fontSize * 1.25, `400 ${Math.max(9, layer.fontSize * 0.48)}px ${family}`, accent, layer.align);
    if (layer.height > layer.fontSize * 3.4) {
      widgetText(ctx, meta.toUpperCase(), pad, pad * 0.65 + layer.fontSize * 1.9, `500 ${Math.max(8, layer.fontSize * 0.34)}px ${family}`, `${layer.color}aa`, layer.align);
    }
  } else if (layer.kind === "element") {
    const element = profile?.element ?? "Hydro";
    const color = ELEMENT_COLORS[element];
    const radius = Math.min(layer.height * 0.32, layer.fontSize * 0.8);
    ctx.beginPath();
    ctx.arc(pad + radius, layer.height / 2, radius, 0, Math.PI * 2);
    ctx.fillStyle = `${color}22`;
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = `600 ${radius * 1.1}px ${family}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("◆", pad + radius, layer.height / 2);
    widgetText(ctx, element.toUpperCase(), pad + radius * 2.4, layer.height / 2 - layer.fontSize * 0.55, `600 ${layer.fontSize}px ${family}`, layer.color, "left");
    widgetText(ctx, `${profile?.region ?? "Teyvat"} · ${profile?.weapon ?? "Sword"}`, pad + radius * 2.4, layer.height / 2 + layer.fontSize * 0.25, `400 ${Math.max(9, layer.fontSize * 0.45)}px ${family}`, accent, "left");
  } else if (layer.kind === "weapon") {
    widgetText(ctx, (profile?.weapon ?? "Sword").toUpperCase(), pad, pad * 0.7, `600 ${layer.fontSize}px ${family}`, layer.color, layer.align);
    widgetText(ctx, `${profile?.element ?? "Hydro"} · ${profile?.region ?? "Teyvat"}`, pad, pad * 0.7 + layer.fontSize * 1.2, `400 ${Math.max(9, layer.fontSize * 0.45)}px ${family}`, accent, layer.align);
  } else if (layer.kind === "resin" || layer.kind === "progress") {
    const value = typeof config.value === "number" ? config.value : layer.kind === "resin" ? 148 : 3;
    const max = typeof config.max === "number" ? config.max : layer.kind === "resin" ? 160 : 4;
    const labelText = typeof config.label === "string" ? config.label : layer.kind === "resin" ? "Original Resin" : "Progress";
    const ratio = clamp(value / Math.max(1, max), 0, 1);
    widgetText(ctx, labelText.toUpperCase(), pad, pad * 0.55, `500 ${Math.max(9, layer.fontSize * 0.55)}px ${family}`, accent, layer.align);
    widgetText(
      ctx,
      `${value} / ${max}`,
      pad,
      pad * 0.55 + layer.fontSize * 0.8,
      `600 ${Math.min(layer.fontSize, layer.height * 0.3)}px ${family}`,
      layer.color,
      layer.align,
    );
    const barY = layer.height - pad - Math.max(6, layer.fontSize * 0.22);
    const barW = layer.width - pad * 2;
    const barH = Math.max(5, layer.fontSize * 0.16);
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    roundRectPath(ctx, pad, barY, barW, barH, barH / 2);
    ctx.fill();
    if (ratio > 0) {
      ctx.fillStyle = accent;
      roundRectPath(ctx, pad, barY, Math.max(barH, barW * ratio), barH, barH / 2);
      ctx.fill();
    }
  } else {
    const text = typeof config.text === "string" ? config.text : "Custom widget";
    const labelText = typeof config.label === "string" ? config.label : "";
    if (labelText) {
      widgetText(ctx, labelText.toUpperCase(), pad, pad * 0.6, `500 ${Math.max(9, layer.fontSize * 0.5)}px ${family}`, accent, layer.align);
    }
    widgetText(ctx, text, pad, pad * (labelText ? 1.3 : 0.8), `500 ${layer.fontSize}px ${family}`, layer.color, layer.align);
  }
  ctx.restore();
}

const noiseCache = new Map<string, RenderCanvas>();

function getNoiseCanvas(
  width: number,
  height: number,
  seed: number,
  createCanvas: RenderOptions["createCanvas"],
): RenderCanvas {
  const key = `${seed}`;
  const cached = noiseCache.get(key);
  if (cached) return cached;
  const size = 160;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const image = ctx.createImageData(size, size);
  let state = (seed >>> 0) || 1;
  for (let index = 0; index < image.data.length; index += 4) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    const value = (state >>> 0) % 256;
    image.data[index] = value;
    image.data[index + 1] = value;
    image.data[index + 2] = value;
    image.data[index + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  noiseCache.set(key, canvas);
  return canvas;
}

function drawEffectLayer(
  context: RenderContext,
  layer: EffectLayer,
): void {
  const { ctx, options } = context;
  ctx.save();
  if (layer.effect === "vignette") {
    const radius = Math.hypot(layer.width, layer.height) * 0.62;
    const gradient = ctx.createRadialGradient(
      layer.width / 2,
      layer.height / 2,
      radius * 0.22,
      layer.width / 2,
      layer.height / 2,
      radius,
    );
    gradient.addColorStop(0, "rgba(0,0,0,0)");
    gradient.addColorStop(0.65, `${layer.color}22`);
    gradient.addColorStop(1, layer.color);
    ctx.globalAlpha *= layer.intensity;
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, layer.width, layer.height);
  } else if (layer.effect === "glow") {
    const gradient = ctx.createRadialGradient(
      layer.width / 2,
      layer.height / 2,
      0,
      layer.width / 2,
      layer.height / 2,
      Math.max(layer.width, layer.height) / 2,
    );
    gradient.addColorStop(0, layer.color);
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha *= layer.intensity;
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, layer.width, layer.height);
  } else {
    const noise = getNoiseCanvas(layer.width, layer.height, layer.seed, options.createCanvas);
    const pattern = ctx.createPattern(noise as unknown as CanvasImageSource, "repeat");
    if (pattern) {
      ctx.globalAlpha *= layer.intensity;
      ctx.fillStyle = pattern;
      if (layer.effect === "grain") ctx.globalCompositeOperation = "overlay";
      ctx.fillRect(0, 0, layer.width, layer.height);
    }
  }
  ctx.restore();
}

async function drawLayer(
  context: RenderContext,
  layer: Layer,
): Promise<void> {
  if (!layer.visible || layer.opacity <= 0) return;
  const { ctx, scale } = context;
  checkAbort(context.options.signal);
  ctx.save();
  ctx.globalAlpha *= layer.opacity;
  ctx.globalCompositeOperation = layer.blendMode;
  if (layer.effects.blur.enabled && layer.effects.blur.radius > 0 && layer.type !== "image") {
    ctx.filter = `blur(${layer.effects.blur.radius * scale}px)`;
  }
  const cx = layer.x + layer.width / 2;
  const cy = layer.y + layer.height / 2;
  ctx.translate(cx, cy);
  ctx.rotate((layer.rotation * Math.PI) / 180);
  ctx.translate(-layer.width / 2, -layer.height / 2);

  if (layer.type === "image") {
    await drawImageLayer(context, layer);
  } else if (layer.type === "text") {
    drawTextLayer(context, layer);
  } else if (layer.type === "shape") {
    drawShapeLayer(context, layer);
  } else if (layer.type === "widget") {
    drawWidgetLayer(context, layer);
  } else if (layer.type === "effect") {
    drawEffectLayer(context, layer);
  }
  ctx.restore();
}

export async function renderProjectToCanvas(
  project: WallpaperProject,
  options: RenderOptions,
): Promise<RenderCanvas> {
  const scale = options.scale ?? 1;
  if (!Number.isFinite(scale) || scale <= 0) throw new Error("Render scale must be positive");
  const width = Math.max(1, Math.round(project.canvas.width * scale));
  const height = Math.max(1, Math.round(project.canvas.height * scale));
  const canvas = options.createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to acquire a 2D render context");

  const context: RenderContext = { project, ctx, options, scale };
  options.onProgress?.(0.02, "Preparing canvas");
  checkAbort(options.signal);

  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = options.background ?? project.canvas.background;
  ctx.fillRect(0, 0, project.canvas.width, project.canvas.height);
  const layers = project.layers;
  for (let index = 0; index < layers.length; index += 1) {
    const layer = layers[index];
    if (!layer) continue;
    await drawLayer(context, layer);
    options.onProgress?.(0.05 + (0.9 * (index + 1)) / Math.max(1, layers.length), layer.name);
    checkAbort(options.signal);
    if (index > 0 && index % 6 === 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
  ctx.restore();
  options.onProgress?.(1, "Complete");
  return canvas;
}

export async function canvasToBlob(
  canvas: RenderCanvas,
  format: "png" | "jpeg" | "webp",
  quality = 0.92,
): Promise<Blob> {
  const target = canvas as unknown as OffscreenCanvas & HTMLCanvasElement;
  if (typeof target.convertToBlob === "function") {
    return target.convertToBlob({ type: `image/${format}`, quality });
  }
  if (typeof target.toBlob === "function") {
    return new Promise<Blob>((resolve, reject) => {
      target.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("Canvas export failed"));
        },
        `image/${format}`,
        quality,
      );
    });
  }
  throw new Error("This canvas implementation cannot export images");
}

export function projectLayerBounds(project: WallpaperProject): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  if (project.layers.length === 0) {
    return { minX: 0, minY: 0, maxX: project.canvas.width, maxY: project.canvas.height };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const layer of project.layers) {
    if (layer.type === "effect") continue;
    minX = Math.min(minX, layer.x);
    minY = Math.min(minY, layer.y);
    maxX = Math.max(maxX, layer.x + layer.width);
    maxY = Math.max(maxY, layer.y + layer.height);
  }
  return { minX, minY, maxX, maxY };
}
