// What the comparison view can put side by side. Every comparison starts from
// the character on screen and changes one thing, so seed, pose and size stay
// equal unless they are the subject. Plain data, so it can be tested without a
// browser: `cells(config)` returns the variations to draw, `apply` what choosing
// one of them changes.
import { STYLE_PRESETS } from "../generators/core/styles.js";
import { characterSchemaFor } from "../generators/characters/index.js";
import { DETAIL_PRESETS, resolutionTier } from "./detail.js";

const MATERIAL_CLOTHES = { topStyle: "shirt", outerwear: "none", chestArmor: "none" };
const SIZE_HEIGHTS = [16, 32, 64, 128, 256];
const words = (id) => id.replaceAll("-", " ").replace(/^./, (letter) => letter.toUpperCase());
const optionsOf = (key) => characterSchemaFor("custom-character").find((descriptor) => descriptor.key === key).options;

// Whole multiples of two keep the width close to the ratio at every height.
const widthFor = (config, height) => Math.max(16, Math.min(512, Math.round((height * config.width) / config.height / 2) * 2));

export const CHARACTER_COMPARISONS = [
  {
    id: "presets",
    label: "Detail presets",
    help: "The same character with every detail preset. Presets add features, never random pixels.",
    cells: () =>
      Object.entries(DETAIL_PRESETS)
        .filter(([id]) => id !== "custom")
        .map(([id, { label, summary }]) => ({ id, label, note: summary, params: { detailPreset: id }, apply: { params: { detailPreset: id } } })),
    active: (config) => config.params.detailPreset,
  },
  {
    id: "styles",
    label: "Art styles",
    help: "Outline policy, shading, contrast and facial grammar change; identity and anatomy stay. Some styles paint colors calmer or stronger. Lock a color to keep it exactly as chosen.",
    cells: () => STYLE_PRESETS.map(({ id, name, description }) => ({ id, label: name, note: description, style: id, apply: { style: id } })),
    active: (config) => config.style,
  },
  {
    id: "sizes",
    label: "Resolutions",
    help: "Every tier redraws the figure for its size instead of scaling it. Here all are enlarged to the same height.",
    cells: (config) =>
      SIZE_HEIGHTS.map((height) => {
        const width = widthFor(config, height);
        const tier = resolutionTier(width, height);
        return {
          id: String(height), label: `${width}×${height}`, note: `${tier.label}: ${tier.summary}`, width, height,
          scale: 256 / height, apply: { width, height },
        };
      }),
    active: (config) => String(config.height),
  },
  {
    id: "zoom",
    label: "Native and zoomed",
    help: "Check readability at native size, then the clusters at 2× and 4×. The last image enlarges the face.",
    cells: () => [
      { id: "1", label: "Native size", scale: 1 },
      { id: "2", label: "2×", scale: 2 },
      { id: "4", label: "4×", scale: 4 },
      { id: "head", label: "Face at 8×", scale: 8, crop: "head" },
    ],
  },
  {
    id: "silhouette",
    label: "Silhouette and values",
    help: "A strong sprite reads as a plain shape and in grey before color is added.",
    cells: () => [
      { id: "silhouette", label: "Silhouette", mode: "silhouette" },
      { id: "values", label: "Values only", mode: "values" },
      { id: "color", label: "Color" },
    ],
  },
  {
    id: "shading",
    label: "Shading",
    help: "The same shapes and colors with each way of shading them.",
    cells: () =>
      optionsOf("shadingStyle").map((id) => ({
        id, label: words(id), note: id === "auto" ? "Follows the art style" : "", params: { shadingStyle: id }, apply: { params: { shadingStyle: id } },
      })),
    active: (config) => config.params.shadingStyle,
  },
  {
    id: "materials",
    label: "Materials",
    help: "Every material on a plain shirt, so only the way it reflects light differs. Choosing one keeps your outfit.",
    cells: () =>
      optionsOf("topMaterial").map((id) => ({ id, label: words(id), params: { ...MATERIAL_CLOTHES, topMaterial: id }, apply: { params: { topMaterial: id } } })),
    active: (config) => config.params.topMaterial,
  },
  {
    id: "views",
    label: "Views",
    help: "Front, side and back share anatomy, outfit and colors.",
    cells: () => optionsOf("view").map((id) => ({ id, label: words(id), params: { view: id }, apply: { params: { view: id } } })),
    active: (config) => config.params.view,
  },
];

const colorAt = ({ pixels, palette }, index) => (pixels[index] < 0 ? null : palette[pixels[index]]);

// Whether two rendered images show the same colors at every pixel.
export const samePicture = (a, b) =>
  !!a && !!b && a.width === b.width && a.height === b.height && a.pixels.every((_, index) => colorAt(a, index) === colorAt(b, index));

// Cells that came out exactly like an earlier one, as { id: label of the earlier
// cell }. A small canvas cannot show every difference, and two equal pictures
// without a word look like a mistake. Cells that only zoom or recolor are left out.
export function samePictures(cells, images) {
  const drawn = cells.filter((cell) => images[cell.id] && !cell.mode && !cell.scale);
  const twins = {};
  drawn.forEach((cell, index) => {
    const twin = drawn.slice(0, index).find((other) => !twins[other.id] && samePicture(images[other.id], images[cell.id]));
    if (twin) twins[cell.id] = twin.label;
  });
  return twins;
}
