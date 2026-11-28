import { screen } from "electron";
import type { MonitorInfo } from "@gwg/core";
import type { MonitorPayload } from "../shared/types.js";

export function listMonitors(): MonitorPayload {
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const monitors: MonitorInfo[] = displays.map((display, index) => ({
    id: display.id,
    label: display.label || `Display ${index + 1}`,
    width: display.size.width,
    height: display.size.height,
    scaleFactor: display.scaleFactor,
    primary: display.id === primary.id,
    rotation: display.rotation,
    bounds: {
      x: display.bounds.x,
      y: display.bounds.y,
      width: display.bounds.width,
      height: display.bounds.height,
    },
  }));
  return { monitors, primaryId: primary.id };
}

export function virtualDesktopBounds(): { x: number; y: number; width: number; height: number } {
  const displays = screen.getAllDisplays();
  if (displays.length === 0) return { x: 0, y: 0, width: 1920, height: 1080 };
  const minX = Math.min(...displays.map((display) => display.bounds.x));
  const minY = Math.min(...displays.map((display) => display.bounds.y));
  const maxX = Math.max(...displays.map((display) => display.bounds.x + display.bounds.width));
  const maxY = Math.max(...displays.map((display) => display.bounds.y + display.bounds.height));
  return { x: minX, y: minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
}

export function primaryDisplaySize(): { width: number; height: number } {
  const primary = screen.getPrimaryDisplay();
  return { width: primary.size.width, height: primary.size.height };
}
