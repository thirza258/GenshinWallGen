// Pure sprite-sheet layout, trimming and engine metadata.
export const MAX_SHEET_SIZE = 16384;

export function trimBounds(pixels, width, height, threshold = 0) {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const value = pixels[y * width + x];
      if (value === undefined || value === -1 || value <= threshold - 1) continue;
      if (value < 0) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  if (right < 0) return { x: 0, y: 0, width, height, empty: true, sourceWidth: width, sourceHeight: height };
  return {
    x: left,
    y: top,
    width: right - left + 1,
    height: bottom - top + 1,
    empty: false,
    sourceWidth: width,
    sourceHeight: height,
  };
}

export function layoutSpriteSheet(frames, options = {}) {
  const {
    layout = "grid",
    padding = 1,
    extrude = 0,
    trim = false,
    columns: requestedColumns = 0,
    maxWidth = MAX_SHEET_SIZE,
    maxHeight = MAX_SHEET_SIZE,
  } = options;
  const prepared = frames.map((frame, index) => {
    const bounds =
      trim && frame.bounds
        ? frame.bounds
        : { x: 0, y: 0, width: frame.width, height: frame.height, sourceWidth: frame.width, sourceHeight: frame.height, empty: false };
    return {
      ...frame,
      index,
      bounds,
      spriteWidth: bounds.width,
      spriteHeight: bounds.height,
      gutter: padding + extrude,
    };
  });
  const stride = (entry) => ({
    width: entry.spriteWidth + (padding + extrude) * 2,
    height: entry.spriteHeight + (padding + extrude) * 2,
  });
  let placements = [];
  let sheetWidth = 0;
  let sheetHeight = 0;
  let rows = 1;
  if (layout === "horizontal" || layout === "vertical") {
    let x = 0;
    let y = 0;
    for (const entry of prepared) {
      const size = stride(entry);
      if (layout === "horizontal") {
        placements.push({ ...entry, x, y: 0 });
        x += size.width;
        sheetWidth = x;
        sheetHeight = Math.max(sheetHeight, size.height);
      } else {
        placements.push({ ...entry, x: 0, y });
        y += size.height;
        sheetHeight = y;
        sheetWidth = Math.max(sheetWidth, size.width);
      }
    }
  } else if (layout === "packed") {
    const sorted = [...prepared].sort(
      (a, b) => b.spriteHeight - a.spriteHeight || b.spriteWidth - a.spriteWidth,
    );
    const maxRowWidth = Math.min(maxWidth, Math.max(64, Math.ceil(Math.sqrt(prepared.length)) * 96));
    let x = 0;
    let y = 0;
    let rowHeight = 0;
    for (const entry of sorted) {
      const size = stride(entry);
      if (x > 0 && x + size.width > maxRowWidth) {
        x = 0;
        y += rowHeight;
        rowHeight = 0;
        rows++;
      }
      placements.push({ ...entry, x, y });
      x += size.width;
      rowHeight = Math.max(rowHeight, size.height);
      sheetWidth = Math.max(sheetWidth, x);
    }
    sheetHeight = y + rowHeight;
  } else {
    const count = prepared.length;
    const columns =
      requestedColumns ||
      Math.max(1, Math.ceil(Math.sqrt(count)));
    const cellWidth = Math.max(...prepared.map((entry) => stride(entry).width));
    const cellHeight = Math.max(...prepared.map((entry) => stride(entry).height));
    prepared.forEach((entry, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      placements.push({
        ...entry,
        x: column * cellWidth,
        y: row * cellHeight,
      });
    });
    rows = Math.ceil(count / columns);
    sheetWidth = columns * cellWidth;
    sheetHeight = rows * cellHeight;
  }
  placements = placements
    .map((entry) => {
      const originX = entry.x + entry.gutter;
      const originY = entry.y + entry.gutter;
      return {
        ...entry,
        sheetX: originX,
        sheetY: originY,
        sourceX: entry.bounds.x,
        sourceY: entry.bounds.y,
        trimmed: entry.bounds.width !== entry.width || entry.bounds.height !== entry.height,
      };
    })
    .sort((a, b) => a.index - b.index);
  if (sheetWidth > maxWidth || sheetHeight > maxHeight)
    throw new Error("The sprite sheet is too large. Reduce scale, padding or frame count.");
  return {
    placements,
    width: sheetWidth,
    height: sheetHeight,
    columns: layout === "grid" ? Math.max(1, Math.round(sheetWidth / Math.max(1, Math.max(...placements.map((entry) => entry.x + entry.gutter * 2 + entry.spriteWidth))))) : undefined,
    rows,
    padding,
    extrude,
    layout,
    trim,
  };
}

export function engineSpriteMetadata(sheet, frames, options = {}) {
  const {
    engine = "generic",
    image = "spritesheet.png",
    scale = 1,
    animationName = "animation",
    palette = null,
  } = options;
  const base = {
    generator: "Pixel Studio",
    engine,
    image,
    scale,
    sheet: { width: sheet.width * scale, height: sheet.height * scale },
    palette,
    animations: [],
  };
  const animationMap = new Map();
  const frameMeta = sheet.placements.map((placement) => {
    const frame = frames[placement.index] || {};
    const tag = frame.tag || animationName;
    if (!animationMap.has(tag)) animationMap.set(tag, []);
    const pivotX =
      placement.bounds.pivotX !== undefined
        ? placement.bounds.pivotX
        : Math.round(placement.spriteWidth / 2);
    const pivotY =
      placement.bounds.pivotY !== undefined
        ? placement.bounds.pivotY
        : placement.spriteHeight;
    const meta = {
      index: placement.index,
      name: `${tag}_${animationMap.get(tag).length}`,
      tag,
      x: placement.sheetX * scale,
      y: placement.sheetY * scale,
      width: placement.spriteWidth * scale,
      height: placement.spriteHeight * scale,
      source: {
        x: placement.sourceX,
        y: placement.sourceY,
        width: placement.spriteWidth,
        height: placement.spriteHeight,
        sourceWidth: placement.width,
        sourceHeight: placement.height,
      },
      pivot: { x: pivotX, y: pivotY },
      duration: frame.duration || 100,
      events: frame.events || [],
    };
    animationMap.get(tag).push(meta);
    return meta;
  });
  for (const [tag, list] of animationMap)
    base.animations.push({
      name: tag,
      frames: list.map((entry) => entry.index),
      durations: list.map((entry) => entry.duration),
      loop: frames[list[0]?.index]?.loop !== false,
    });
  if (engine === "godot") {
    return {
      ...base,
      textures: [
        {
          image,
          size: { width: sheet.width * scale, height: sheet.height * scale },
          sprites: frameMeta.map((frame) => ({
            name: frame.name,
            region: { x: frame.x, y: frame.y, width: frame.width, height: frame.height },
            margin: { left: 0, top: 0, right: 0, bottom: 0 },
            sourceSize: {
              width: frame.source.sourceWidth * scale,
              height: frame.source.sourceHeight * scale,
            },
            pivot: {
              x: frame.pivot.x / Math.max(1, frame.source.sourceWidth),
              y: frame.pivot.y / Math.max(1, frame.source.sourceHeight),
            },
            duration: frame.duration,
            tag: frame.tag,
          })),
        },
      ],
      frames: frameMeta,
    };
  }
  if (engine === "unity") {
    return {
      ...base,
      frames: frameMeta.map((frame) => ({
        filename: frame.name,
        frame: { x: frame.x, y: frame.y, w: frame.width, h: frame.height },
        rotated: false,
        trimmed: frame.source.width !== frame.source.sourceWidth || frame.source.height !== frame.source.sourceHeight,
        spriteSourceSize: {
          x: frame.source.x * scale,
          y: frame.source.y * scale,
          w: frame.source.width * scale,
          h: frame.source.height * scale,
        },
        sourceSize: {
          w: frame.source.sourceWidth * scale,
          h: frame.source.sourceHeight * scale,
        },
        pivot: { x: frame.pivot.x / frame.source.sourceWidth, y: 1 - frame.pivot.y / frame.source.sourceHeight },
        duration: frame.duration,
        tag: frame.tag,
      })),
    };
  }
  return {
    ...base,
    frames: frameMeta,
    meta: {
      app: "Pixel Studio",
      version: 1,
      format: "RGBA8888",
      size: { w: sheet.width * scale, h: sheet.height * scale },
      scale,
    },
  };
}

export function spriteSheetStats(sheet, frames) {
  const bounds = sheet.placements.reduce(
    (area, placement) => area + placement.spriteWidth * placement.spriteHeight,
    0,
  );
  const total = sheet.width * sheet.height;
  return {
    frames: frames.length,
    sheetWidth: sheet.width,
    sheetHeight: sheet.height,
    occupancy: total ? bounds / total : 0,
    trimmedFrames: sheet.placements.filter((entry) => entry.trimmed).length,
  };
}