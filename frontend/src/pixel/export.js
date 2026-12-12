import { tileMask } from "./model";
import {
  bakeFrames as bakeProjectFrames,
  canvas,
  extrudedCanvasTiles,
  layerCanvas,
  renderFrame,
  scaledCanvas,
  tilesetCanvas,
} from "./render";
import {
  engineSpriteMetadata,
  layoutSpriteSheet,
  trimBounds as trimPixelBounds,
} from "./generators/animation/sprite-sheets.js";

export const fileName = (name) =>
  name
    .replace(/[^a-z0-9_-]+/gi, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "pixel-art";

export function download(blob, name) {
  const url = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value ^= byte;
    for (let bit = 0; bit < 8; bit++)
      value = (value >>> 1) ^ (0xedb88320 & -(value & 1));
  }
  return (value ^ 0xffffffff) >>> 0;
}

export function pngBlob(image) {
  return new Promise((resolve, reject) =>
    image.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("The image could not be encoded. Try a smaller export.")),
      "image/png",
    ),
  );
}

export function imageBlob(image, mime, quality = 0.92) {
  return new Promise((resolve, reject) =>
    image.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(
              new Error(
                `The ${mime.replace("image/", "").toUpperCase()} encoder is not available in this browser.`,
              ),
            ),
      mime,
      quality,
    ),
  );
}

// Insert a pHYs chunk (DPI metadata) directly after IHDR. This stores print
// metadata without changing the native pixel dimensions of the artwork.
export async function withPngDpi(blob, dpi) {
  if (!dpi || dpi <= 0) return blob;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4e ||
    bytes[3] !== 0x47
  )
    return blob;
  const perMeter = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // pHYs
  view.setUint32(8, perMeter);
  view.setUint32(12, perMeter);
  chunk[16] = 1; // pixels per metre
  view.setUint32(17, crc32(chunk.subarray(4, 17)));
  const offset = 33; // signature (8) + IHDR length/type/data/CRC (25)
  const output = new Uint8Array(bytes.length + chunk.length);
  output.set(bytes.subarray(0, offset), 0);
  output.set(chunk, offset);
  output.set(bytes.subarray(offset), offset + chunk.length);
  return new Blob([output], { type: "image/png" });
}

export async function withJpegDpi(blob, dpi) {
  if (!dpi || dpi <= 0) return blob;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return blob;
  // Canvas JPEGs include a JFIF APP0 segment. Set units to inches and density.
  if (bytes[2] === 0xff && bytes[3] === 0xe0 && bytes[6] === 0x4a && bytes[7] === 0x46) {
    bytes[13] = 1;
    bytes[14] = (dpi >> 8) & 0xff;
    bytes[15] = dpi & 0xff;
    bytes[16] = (dpi >> 8) & 0xff;
    bytes[17] = dpi & 0xff;
  }
  return new Blob([bytes], { type: "image/jpeg" });
}

// Small, uncompressed ZIP writer. Keeping PNGs uncompressed avoids a second
// compression pass and lets related artwork and metadata download as one file.
export async function zipFiles(files) {
  const encode = new TextEncoder(),
    chunks = [],
    directory = [];
  let offset = 0;
  for (const [name, blob] of Object.entries(files)) {
    const bytes = new Uint8Array(await blob.arrayBuffer()),
      filename = encode.encode(name),
      checksum = crc32(bytes);
    const header = new Uint8Array(30 + filename.length),
      view = new DataView(header.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 0x800, true);
    view.setUint32(14, checksum, true);
    view.setUint32(18, bytes.length, true);
    view.setUint32(22, bytes.length, true);
    view.setUint16(26, filename.length, true);
    header.set(filename, 30);
    const entry = new Uint8Array(46 + filename.length),
      ev = new DataView(entry.buffer);
    ev.setUint32(0, 0x02014b50, true);
    ev.setUint16(4, 20, true);
    ev.setUint16(6, 20, true);
    ev.setUint16(8, 0x800, true);
    ev.setUint32(16, checksum, true);
    ev.setUint32(20, bytes.length, true);
    ev.setUint32(24, bytes.length, true);
    ev.setUint16(28, filename.length, true);
    ev.setUint32(42, offset, true);
    entry.set(filename, 46);
    chunks.push(header, bytes);
    directory.push(entry);
    offset += header.length + bytes.length;
  }
  const end = new Uint8Array(22),
    ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, directory.length, true);
  ev.setUint16(10, directory.length, true);
  ev.setUint32(12, directory.reduce((n, d) => n + d.length, 0), true);
  ev.setUint32(16, offset, true);
  return new Blob([...chunks, ...directory, end], { type: "application/zip" });
}

function metadata(project, scale) {
  const columns = Math.ceil(project.width / project.tileSize),
    rows = Math.ceil(project.height / project.tileSize);
  return {
    app: "Pixel Studio",
    version: 1,
    name: project.name,
    mode: project.mode,
    sourceSize: { width: project.width, height: project.height },
    scale,
    coordinateSystem: "top-left, pixels, clockwise degrees",
    palette: project.palette,
    paletteName: project.paletteName,
    interpolation: project.interpolation,
    fps: project.fps,
    pixelSnap: project.pixelSnap,
    generator: project.generator || null,
    bones: project.rig.map((part) => {
      const bone = { ...part };
      delete bone.pixels;
      return {
        ...bone,
        x: bone.x * scale,
        y: bone.y * scale,
        pivotX: bone.pivotX * scale,
        pivotY: bone.pivotY * scale,
        width: bone.width * scale,
        height: bone.height * scale,
      };
    }),
    layers: project.layers.map((l) => ({ ...l, parallax: l.ratio })),
    tilemap: {
      tileSize: project.tileSize * scale,
      columns,
      rows,
      rule: project.tileRule,
      theme: project.theme,
      wrapX: project.wrapX,
      wrapY: project.wrapY,
      frames: project.frames.map((f) => ({
        layers: project.layers.map((l) => ({
          id: l.id,
          cells: Array.from({ length: rows }, (_, y) =>
            Array.from({ length: columns }, (_, x) => ({
              collision: !!f.cels[l.id].tiles[`${x},${y}`],
              mask: f.cels[l.id].tiles[`${x},${y}`]
                ? tileMask(
                    f.cels[l.id].tiles,
                    x,
                    y,
                    project.tileRule,
                    columns,
                    rows,
                    project.wrapX,
                    project.wrapY,
                  )
                : null,
            })),
          ),
        })),
      })),
    },
  };
}
const json = (value) =>
  new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });

function frameTrimBounds(frameCanvas) {
  const context = frameCanvas.getContext("2d");
  const { data } = context.getImageData(0, 0, frameCanvas.width, frameCanvas.height);
  return trimPixelBounds(
    Array.from({ length: frameCanvas.width * frameCanvas.height }, (_, index) =>
      data[index * 4 + 3] > 0 ? 1 : -1,
    ),
    frameCanvas.width,
    frameCanvas.height,
  );
}

function renderSpriteSheet(frames, project, options) {
  const {
    layout = "grid",
    padding = 1,
    extrude = 0,
    trim = false,
    scale = 1,
    columns = 0,
    pivotMode = "bottom",
  } = options;
  const entries = frames.map((frame, index) => {
    const bounds = trim
      ? frameTrimBounds(frame.canvas)
      : {
          x: 0,
          y: 0,
          width: project.width,
          height: project.height,
          sourceWidth: project.width,
          sourceHeight: project.height,
        };
    const basePivot =
      pivotMode === "center"
        ? { x: project.width / 2, y: project.height / 2 }
        : pivotMode === "top-left"
          ? { x: 0, y: 0 }
          : { x: project.width / 2, y: project.height };
    return {
      ...frame,
      index,
      width: project.width,
      height: project.height,
      bounds: {
        ...bounds,
        pivotX: Math.max(0, Math.min(bounds.width, basePivot.x - bounds.x)),
        pivotY: Math.max(0, Math.min(bounds.height, basePivot.y - bounds.y)),
      },
      duration: frame.duration,
      tag: frame.tag,
      events: project.frames[frame.source]?.events || [],
    };
  });
  const sheet = layoutSpriteSheet(entries, {
    layout,
    padding,
    extrude,
    trim,
    columns,
    maxWidth: 16384 / scale,
    maxHeight: 16384 / scale,
  });
  const output = canvas(sheet.width * scale, sheet.height * scale);
  const ctx = output.getContext("2d");
  for (const placement of sheet.placements) {
    const frame = frames[placement.index];
    ctx.drawImage(
      frame.canvas,
      placement.sourceX,
      placement.sourceY,
      placement.spriteWidth,
      placement.spriteHeight,
      placement.sheetX * scale,
      placement.sheetY * scale,
      placement.spriteWidth * scale,
      placement.spriteHeight * scale,
    );
    if (extrude) {
      const x = placement.sheetX * scale;
      const y = placement.sheetY * scale;
      const width = placement.spriteWidth * scale;
      const height = placement.spriteHeight * scale;
      const e = extrude * scale;
      ctx.drawImage(frame.canvas, placement.sourceX, placement.sourceY, placement.spriteWidth, 1, x, y - e, width, e);
      ctx.drawImage(frame.canvas, placement.sourceX, placement.sourceY + placement.spriteHeight - 1, placement.spriteWidth, 1, x, y + height, width, e);
      ctx.drawImage(frame.canvas, placement.sourceX, placement.sourceY, 1, placement.spriteHeight, x - e, y, e, height);
      ctx.drawImage(frame.canvas, placement.sourceX + placement.spriteWidth - 1, placement.sourceY, 1, placement.spriteHeight, x + width, y, e, height);
    }
  }
  return { sheet, canvas: output };
}

function frameMetadata(project, sheet, scale) {
  return sheet.placements.map((placement) => ({
    index: placement.index,
    duration: placement.duration,
    tag: placement.tag,
    sourceFrame: placement.index,
    events: placement.events || [],
    bounds: {
      x: placement.sheetX * scale,
      y: placement.sheetY * scale,
      width: placement.spriteWidth * scale,
      height: placement.spriteHeight * scale,
    },
    source: {
      x: placement.sourceX,
      y: placement.sourceY,
      width: placement.spriteWidth,
      height: placement.spriteHeight,
    },
    pivot: {
      x: placement.bounds.pivotX ?? Math.round(placement.spriteWidth / 2),
      y: placement.bounds.pivotY ?? placement.spriteHeight,
    },
    scale: {
      sourceWidth: project.width * scale,
      sourceHeight: project.height * scale,
    },
  }));
}

function frameTags(metaFrames) {
  const tags = [];
  metaFrames.forEach((frame, index) => {
    const last = tags.at(-1);
    if (last && last.name === frame.tag) last.to = index;
    else tags.push({ name: frame.tag, from: index, to: index });
  });
  return tags;
}

export async function exportProject(project, options, backendUrl) {
  const {
    format,
    scale = 1,
    padding = 1,
    extrude = 0,
    trim = false,
    layout = "grid",
    engine = "generic",
    columns = 0,
    pivotMode = "bottom",
    loop = true,
    frame = 0,
    dpi = 0,
    background = null,
    quality = 0.92,
  } = options,
    name = fileName(project.name);
  const stillFormat = format === "webp-still" ? "webp" : format;
  const animatedFormat = format === "webp-anim" ? "webp" : format;
  if (format === "project")
    return { blob: json(project), name: `${name}.pixel.json` };
  if (["png", "webp", "jpg", "avif"].includes(stillFormat)) {
    const source = renderFrame(project, frame);
    const scaled = scaledCanvas(source, scale);
    let image = scaled;
    if (background) {
      image = canvas(scaled.width, scaled.height);
      const ctx = image.getContext("2d");
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, image.width, image.height);
      ctx.drawImage(scaled, 0, 0);
    }
    let blob;
    if (stillFormat === "png") blob = await pngBlob(image);
    else if (stillFormat === "webp") blob = await imageBlob(image, "image/webp", quality);
    else if (stillFormat === "avif") blob = await imageBlob(image, "image/avif", quality);
    else blob = await imageBlob(image, "image/jpeg", quality);
    if (stillFormat === "png") blob = await withPngDpi(blob, dpi);
    if (stillFormat === "jpg") blob = await withJpegDpi(blob, dpi);
    return { blob, name: `${name}.${stillFormat}`, meta: { dpi, scale } };
  }
  if (format === "jpg-cmyk") {
    if (!backendUrl) throw new Error("CMYK JPEG export needs the GenshinWallCraft server.");
    const scaled = scaledCanvas(renderFrame(project, frame), scale);
    let response;
    try {
      response = await fetch(`${backendUrl}/pixel/still`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format: "cmyk-jpg",
          dpi,
          png: scaled.toDataURL("image/png").split(",")[1],
        }),
      });
    } catch (error) {
      throw new Error("CMYK export could not reach the server. Your project is safe.", {
        cause: error,
      });
    }
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(typeof error.detail === "string" ? error.detail : "CMYK export failed.");
    }
    return { blob: await response.blob(), name: `${name}-cmyk.jpg` };
  }
  const meta = metadata(project, scale),
    files = {};
  if (format === "tileset" || format === "tiles") {
    const result =
      format === "tiles"
        ? extrudedCanvasTiles(project, frame, padding, scale)
        : tilesetCanvas(project, padding, scale);
    meta.tiles = result.tiles;
    meta.padding = result.padding;
    meta.source = format === "tiles" ? "canvas" : "autotile-atlas";
    meta.sourceFrame = frame;
    files[`${name}.png`] = await pngBlob(result.canvas);
  } else if (format === "parallax") {
    for (const [i, layer] of project.layers.entries()) {
      const filename = `${i}-${fileName(layer.name)}.png`;
      files[filename] = await pngBlob(
        scaledCanvas(layerCanvas(project, frame, layer), scale),
      );
      meta.layers[i].image = filename;
    }
  } else {
    const frames = bakeProjectFrames(project);
    if (
      frames.length * project.width * project.height * scale * scale >
      32_000_000
    )
      throw new Error(
        "This export is too large. Reduce the scale or number of frames.",
      );
    if (["gif", "apng", "webp"].includes(animatedFormat)) {
      meta.frames = frames.map((f, i) => ({
        index: i,
        duration: f.duration,
        tag: f.tag,
        sourceFrame: f.source,
        pose: f.pose,
        events: project.frames[f.source]?.events || [],
        bounds: {
          x: 0,
          y: 0,
          width: project.width * scale,
          height: project.height * scale,
        },
      }));
      meta.frameTags = frameTags(meta.frames);
      const controller = new AbortController(),
        timeout = setTimeout(() => controller.abort(), 120_000);
      let response;
      try {
        response = await fetch(`${backendUrl}/pixel/export`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            format: animatedFormat,
            scale,
            loop,
            frames: frames.map((f) => ({
              png: f.canvas.toDataURL("image/png").split(",")[1],
              duration: f.duration,
            })),
          }),
        });
      } catch (error) {
        throw new Error(
          error.name === "AbortError"
            ? "Animation export timed out. Try a smaller scale."
            : "Animation export could not reach the server. Your project is safe; PNG and sprite sheets work offline.",
          { cause: error },
        );
      } finally {
        clearTimeout(timeout);
      }
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(
          typeof error.detail === "string"
            ? error.detail
            : "Animation export failed. Try fewer frames or a smaller scale.",
        );
      }
      const extension = animatedFormat === "apng" ? "apng" : animatedFormat;
      files[`${name}.${extension}`] = await response.blob();
      meta.loop = loop;
    } else {
      const sheetLayout =
        format === "strip"
          ? "horizontal"
          : format === "atlas"
            ? layout === "grid" ? "packed" : layout
            : layout;
      const rendered = renderSpriteSheet(frames, project, {
        layout: sheetLayout,
        padding,
        extrude,
        trim,
        scale,
        columns,
        pivotMode,
      });
      const sheetMeta = frameMetadata(project, rendered.sheet, scale);
      const engineMeta = engineSpriteMetadata(
        {
          ...rendered.sheet,
          placements: rendered.sheet.placements.map((placement) => ({
            ...placement,
            duration: frames[placement.index]?.duration,
            tag: frames[placement.index]?.tag,
            events: project.frames[frames[placement.index]?.source]?.events || [],
          })),
        },
        frames.map((entry) => ({
          duration: entry.duration,
          tag: entry.tag,
          loop: true,
          events: project.frames[entry.source]?.events || [],
        })),
        {
          engine,
          image: `${name}.png`,
          scale,
          animationName: project.frames[0]?.tag || "idle",
          palette: project.palette,
        },
      );
      meta.sheet = {
        width: rendered.sheet.width * scale,
        height: rendered.sheet.height * scale,
        layout: sheetLayout,
        padding: padding * scale,
        extrude: extrude * scale,
        trim,
        columns: rendered.sheet.columns,
        rows: rendered.sheet.rows,
      };
      meta.frames = sheetMeta;
      meta.frameTags = frameTags(sheetMeta);
      meta.engine = engine;
      meta.engineData = engineMeta;
      meta.animations = engineMeta.animations;
      files[`${name}.png`] = await pngBlob(rendered.canvas);
      if (engine !== "generic") files[`${name}-${engine}.json`] = json(engineMeta);
    }
  }
  files[`${name}.json`] = json(meta);
  return { blob: await zipFiles(files), name: `${name}-${format}.zip` };
}