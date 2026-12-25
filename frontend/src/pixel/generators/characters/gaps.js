// Single open pixels between parts. Where jaw, hair and shoulder meet, the
// contours can leave one pixel free, and a speck of background inside a figure
// reads as an error.
import { boneTransforms } from "../../model.js";
import { rasterizeRig } from "../animation/keyframes.js";
import { luminance } from "../core/color.js";

// The cell of a part that the rasterizer reads for a pixel of the canvas.
function cellAt(part, { x, y, angle }, column, row) {
  const [across, down] = [column + 0.5 - x, row + 0.5 - y];
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const cell = [Math.floor(across * cos + down * sin + part.pivotX), Math.floor(down * cos - across * sin + part.pivotY)];
  return cell[0] >= 0 && cell[1] >= 0 && cell[0] < part.width && cell[1] < part.height ? cell : null;
}

// What the part itself shows beside one of its cells.
function besideCell({ pixels, width, height }, [column, row]) {
  const at = row * width + column;
  return [column > 0 && at - 1, column < width - 1 && at + 1, row > 0 && at - width, row < height - 1 && at + width]
    .filter((next) => next !== false && pixels[next] >= 0)
    .map((next) => pixels[next]);
}

// Closes the gaps of every frame. A part only fills an inner corner of its own,
// with the darkest color beside it, so its contour never grows a bump that would
// show as soon as the limb moves. Held items keep their openings: a bow has some.
export function closeGaps(rig, frames, palette, { width, height }) {
  const body = rig.filter(({ id }) => id !== "aura");
  const marks = body.map((part, index) => ({ ...part, pixels: part.pixels.map((value) => (value < 0 ? -1 : index)) }));
  const copied = new Set();
  for (const { pose } of frames) {
    const owner = rasterizeRig(marks, pose, width, height);
    let joints = null;
    for (let at = width; at < owner.length - width; at++) {
      const column = at % width;
      if (owner[at] >= 0 || column === 0 || column === width - 1) continue;
      const around = [owner[at - 1], owner[at + 1], owner[at - width], owner[at + width]];
      if (around.some((index) => index < 0)) continue;
      joints ||= boneTransforms({ rig, pixelSnap: true }, pose);
      let best = null;
      // From the back to the front: the rearmost part shows least of the change.
      for (const index of [...new Set(around)].sort((a, b) => a - b)) {
        const part = body[index];
        if (part.id === "weapon") continue;
        const cell = cellAt(part, joints[part.id], column, (at - column) / width);
        const own = cell ? besideCell(part, cell) : [];
        if (own.length >= 2 && own.length > (best?.own.length || 0)) best = { part, index, own, cell };
      }
      if (!best) continue;
      const { part, index, own, cell } = best;
      // Artwork can be shared with the next figure, so a part is copied first.
      if (!copied.has(index)) part.pixels = [...part.pixels];
      copied.add(index);
      const target = cell[1] * part.width + cell[0];
      part.pixels[target] = own.reduce((dark, color) => (luminance(palette[color]) < luminance(palette[dark]) ? color : dark));
      marks[index].pixels[target] = index;
    }
  }
}
