import { getCharacterByAssetId } from "./characters.js";
import {
  WallpaperProjectSchema,
  type ImageLayer,
  type Layer,
  type TextLayer,
  type WallpaperProject,
  type WidgetLayer,
} from "./schema.js";

export type HorizontalSide = "left" | "center" | "right";
export type VerticalSide = "top" | "middle" | "bottom";

export interface CharacterLayoutOptions {
  side?: HorizontalSide;
  vertical?: VerticalSide;
  /** Height as a fraction of the canvas height. */
  scale?: number;
  /** Safe margin as a fraction of the canvas width/height. */
  margin?: number;
}

export interface TextLayoutOptions {
  side?: HorizontalSide;
  vertical?: VerticalSide;
  /** Width of the text block as a fraction of the canvas width. */
  width?: number;
  /** Gap between stacked text layers as a fraction of canvas height. */
  gap?: number;
  margin?: number;
}

export interface WidgetLayoutOptions {
  side?: HorizontalSide;
  vertical?: VerticalSide;
  /** Width of each widget as a fraction of the canvas width. */
  width?: number;
  /** Height of each widget as a fraction of the canvas height. */
  height?: number;
  gap?: number;
  margin?: number;
}

export interface SmartLayoutOptions {
  /** Global safe area as a fraction of the smaller canvas dimension. */
  safeArea?: number;
  character?: CharacterLayoutOptions;
  text?: TextLayoutOptions;
  widget?: WidgetLayoutOptions;
}

type Box = { x: number; y: number; width: number; height: number };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function fraction(value: number | undefined, fallback: number, min: number, max: number): number {
  return clamp(value ?? fallback, min, max);
}

export function isCharacterLayer(layer: Layer): layer is ImageLayer {
  return (
    layer.type === "image" &&
    (layer.assetId.startsWith("char-") || Boolean(getCharacterByAssetId(layer.assetId)))
  );
}

function horizontalPosition(side: HorizontalSide, width: number, container: number, margin: number): number {
  if (side === "left") return margin;
  if (side === "right") return container - width - margin;
  return (container - width) / 2;
}

function verticalPosition(side: VerticalSide, height: number, container: number, margin: number): number {
  if (side === "top") return margin;
  if (side === "bottom") return container - height - margin;
  return (container - height) / 2;
}

function textLayers(layers: Layer[]): TextLayer[] {
  return layers
    .filter((layer): layer is TextLayer => layer.type === "text" && layer.visible)
    .sort((a, b) => a.y - b.y || b.fontSize - a.fontSize || a.x - b.x);
}

/**
 * Responsive, deterministic composition for a wallpaper project.
 *
 * The layout engine owns physical placement. Callers (humans, the editor,
 * OpenRouter plans, the CLI and agents) only choose intent such as
 * "character on the right, text on the left". All output remains a regular
 * WallpaperProject that can be rendered by the shared renderer.
 */
export function applySmartLayout(project: WallpaperProject, options: SmartLayoutOptions = {}): WallpaperProject {
  const { width: canvasWidth, height: canvasHeight } = project.canvas;
  const safe = fraction(options.safeArea, 0.05, 0, 0.35);
  const layers: Layer[] = project.layers.map((layer) => ({ ...layer }) as Layer);

  const characters = layers
    .filter(isCharacterLayer)
    .sort((a, b) => b.width * b.height - a.width * a.height);
  const primary = characters[0];
  const characterSide = options.character?.side ?? "right";

  if (primary) {
    const charScale = fraction(options.character?.scale, 0.92, 0.25, 1.2);
    const marginFrac = fraction(options.character?.margin, safe, 0, 0.35);
    const marginX = canvasWidth * marginFrac;
    const marginY = canvasHeight * marginFrac;
    const ratio = primary.width / Math.max(1, primary.height);
    let height = clamp(canvasHeight * charScale, 1, canvasHeight - marginY * 2);
    let width = height * ratio;
    const maxWidth = canvasWidth - marginX * 2;
    if (width > maxWidth) {
      width = maxWidth;
      height = width / Math.max(0.0001, ratio);
    }
    const x = horizontalPosition(characterSide, width, canvasWidth, marginX);
    const y = verticalPosition(options.character?.vertical ?? "bottom", height, canvasHeight, marginY);
    primary.x = Math.round(clamp(x, 0, canvasWidth - width));
    primary.y = Math.round(clamp(y, 0, canvasHeight - height));
    primary.width = Math.round(width);
    primary.height = Math.round(height);
  }

  const texts = textLayers(layers);
  if (texts.length > 0) {
    const textSide =
      options.text?.side ?? (characterSide === "left" ? "right" : characterSide === "right" ? "left" : "left");
    const textWidthFrac = fraction(options.text?.width, 0.42, 0.18, 0.8);
    const marginFrac = fraction(options.text?.margin, safe, 0, 0.35);
    const marginX = canvasWidth * marginFrac;
    const marginY = canvasHeight * marginFrac;
    const width = Math.min(canvasWidth * textWidthFrac, canvasWidth - marginX * 2);
    const x = horizontalPosition(textSide, width, canvasWidth, marginX);
    const gap = canvasHeight * fraction(options.text?.gap, 0.018, 0, 0.12);
    const totalHeight = texts.reduce((sum, layer) => sum + layer.height, 0) + gap * (texts.length - 1);
    const requestedVertical = options.text?.vertical ?? "middle";
    let y = verticalPosition(requestedVertical, totalHeight, canvasHeight, marginY);
    y = clamp(y, marginY, Math.max(marginY, canvasHeight - marginY - totalHeight));
    for (const layer of texts) {
      layer.x = Math.round(clamp(x, 0, canvasWidth - width));
      layer.y = Math.round(clamp(y, 0, canvasHeight - layer.height));
      layer.width = Math.round(width);
      layer.align = textSide === "right" ? "right" : textSide === "center" ? "center" : "left";
      y += layer.height + gap;
    }
  }

  const widgetOptions = options.widget;
  const widgets = layers.filter((layer): layer is WidgetLayer => layer.type === "widget" && layer.visible);
  if (widgetOptions && widgets.length > 0) {
    const widgetSide = widgetOptions.side ?? (characterSide === "left" ? "right" : "left");
    const widgetWidth = canvasWidth * fraction(widgetOptions.width, 0.26, 0.08, 0.6);
    const widgetHeight = canvasHeight * fraction(widgetOptions.height, 0.09, 0.03, 0.3);
    const marginFrac = fraction(widgetOptions.margin, safe, 0, 0.35);
    const marginX = canvasWidth * marginFrac;
    const marginY = canvasHeight * marginFrac;
    const gap = canvasHeight * fraction(widgetOptions.gap, 0.012, 0, 0.1);
    const x = horizontalPosition(widgetSide, widgetWidth, canvasWidth, marginX);
    let y =
      widgetOptions.vertical === "top"
        ? marginY
        : widgetOptions.vertical === "middle"
          ? (canvasHeight - widgets.length * (widgetHeight + gap)) / 2
          : canvasHeight - marginY - widgets.length * (widgetHeight + gap);
    widgets.forEach((widget) => {
      widget.x = Math.round(clamp(x, 0, canvasWidth - widgetWidth));
      widget.y = Math.round(clamp(y, 0, canvasHeight - widgetHeight));
      widget.width = Math.round(widgetWidth);
      widget.height = Math.round(widgetHeight);
      widget.align = widgetSide === "right" ? "right" : widgetSide === "center" ? "center" : "left";
      widget.fontSize = Math.max(6, Math.round(Math.min(72, canvasHeight * 0.035)));
      y += widgetHeight + gap;
    });
  }

  return WallpaperProjectSchema.parse({ ...project, layers, updatedAt: new Date().toISOString() });
}

/** Compatibility helper for callers that only need the resolved character box. */
export function characterLayoutBox(project: WallpaperProject, options: SmartLayoutOptions = {}): Box | null {
  const character = project.layers.filter(isCharacterLayer).sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (!character) return null;
  const resolved = applySmartLayout(project, options);
  const next = resolved.layers.find((layer) => layer.id === character.id);
  return next ? { x: next.x, y: next.y, width: next.width, height: next.height } : null;
}