// Character rig assembly. Every part is positioned from shared anchors and the
// same layout that drives skin, clothing and face generation.
import { Grid } from "../core/pixels.js";
import { outlineColorFor } from "../core/styles.js";
import {
  armDimensions,
  createPartGrid,
  drawArmBody,
  drawFootBody,
  drawHandBody,
  drawLegBody,
  drawNeckBody,
  drawTorsoBody,
  footDimensions,
  handDimensions,
  legDimensions,
  neckDimensions,
  torsoDimensions,
} from "./body.js";
import {
  drawAccessory,
  drawArmClothing,
  drawAura,
  drawCape,
  drawHandClothing,
  drawFootClothing,
  drawLegClothing,
  drawSkirt,
  drawTorsoGarment,
  drawWeapon,
  drawWings,
} from "./clothing.js";
import { drawHead, drawHeadwearBase as drawHeadwear, headGridDimensions } from "./face.js";
import { buildHair } from "./hair.js";
import { anchorFor } from "./proportions.js";
import { memoCharacterComponent, pickValues } from "../../character-engine/memo.js";

const HEAD_VALUE_KEYS = [
  "faceShape", "jawWidth", "chinLength", "cheeks", "eyeStyle", "eyeShape", "eyeSize",
  "eyeSpacing", "eyeTilt", "irisSize", "irisColor", "irisShape", "pupilSize",
  "heterochromia", "heterochromiaColor", "scleraTint", "eyelashLength", "eyelashDensity",
  "eyeHighlightCount", "eyeHighlightPosition", "eyeHighlightColor", "glowingEyes",
  "animalPupil", "eyebrowShape", "eyebrowThickness", "eyebrowPosition", "noseStyle",
  "noseWidth", "noseLength", "noseBridge", "mouthWidth", "mouthPosition", "lipStyle",
  "lipColor", "mouthStyle", "expression", "earSize", "earShape", "asymmetry", "freckles",
  "moles", "scars", "makeup", "eyeshadowColor", "blush", "facialMarkings", "markingColor",
  "skinTone", "hairColor", "artStyle", "outline", "outlineStyle", "outlineThickness",
  "detailLevel", "lightDirection", "view", "facing", "species", "ageCategory",
];

const HAIR_VALUE_KEYS = [
  "hairstyle", "hairLength", "hairVolume", "hairThickness", "hairColor", "hairHighlight",
  "hairGradient", "hairTipColor", "hairTexture", "hairShine", "bangs", "bangsCoverEyes",
  "sideHair", "sideLockLength", "backHair", "ahoge", "hairAccessory", "hairAccessoryColor",
  "facialHair", "accentColor", "outline", "outlineStyle", "outlineThickness", "detailLevel",
  "lightDirection", "view", "facing", "artStyle", "eyeStyle", "eyeSize", "eyeSpacing",
  "eyeTilt", "asymmetry", "expression", "ageCategory",
];

export function buildCharacterRig(layout, values, palette, style, rng = null) {
  const parts = [];
  const towers = new Map();
  const index = { value: 0 };
  const addPart = ({
    id,
    name,
    parent,
    world,
    grid,
    pivotX,
    pivotY,
    z,
    width = grid.width,
    height = grid.height,
  }) => {
    const parentEntry = parent ? towers.get(parent) : null;
    const x = parentEntry
      ? parentEntry.pivotX + (world.x - parentEntry.world.x)
      : world.x;
    const y = parentEntry
      ? parentEntry.pivotY + (world.y - parentEntry.world.y)
      : world.y;
    const part = {
      id,
      name,
      parent: parent || null,
      x,
      y,
      width,
      height,
      pivotX,
      pivotY,
      pixels: Array.from(grid.pixels),
      style: style?.id || "classic",
    };
    towers.set(id, {
      world: { ...world },
      pivotX,
      pivotY,
      z,
      order: index.value++,
    });
    parts.push({ ...part, z, _order: index.value });
    return part;
  };

  const torsoDims = torsoDimensions(layout);
  const torsoGrid = createPartGrid(torsoDims);
  drawTorsoBody(torsoGrid, layout, torsoDims, palette, values, style);
  drawTorsoGarment(torsoGrid, layout, torsoDims, values, palette, style);
  const torsoWorld = { x: layout.centerX, y: layout.torsoTop };
  addPart({
    id: "torso",
    name: "Torso",
    parent: null,
    world: torsoWorld,
    grid: torsoGrid,
    pivotX: torsoDims.pivotX,
    pivotY: torsoDims.pivotY,
    z: 20,
  });

  const headWorld = { x: layout.centerX, y: layout.torsoTop - layout.neckH };
  const neckDims = neckDimensions(layout);
  const neckGrid = createPartGrid(neckDims);
  drawNeckBody(neckGrid, layout, neckDims, palette, values, style);
  addPart({
    id: "neck",
    name: "Neck",
    parent: "torso",
    world: headWorld,
    grid: neckGrid,
    pivotX: neckDims.pivotX,
    pivotY: neckDims.pivotY,
    z: 19,
  });
  const headDrawn = memoCharacterComponent(
    "head",
    [layout, palette.hexes, style?.id || null, rng?.stream ?? null, pickValues(values, HEAD_VALUE_KEYS)],
    () => drawHead(layout, values, palette, style, rng),
  );
  const headDims = headGridDimensions(layout);
  addPart({
    id: "head",
    name: "Head",
    parent: "neck",
    world: headWorld,
    grid: headDrawn.grid,
    pivotX: headDrawn.pivotX,
    pivotY: headDrawn.pivotY,
    width: headDims.width,
    height: headDims.height,
    z: 30,
  });

  const hair = memoCharacterComponent(
    "hair",
    [layout, palette.hexes, style?.id || null, pickValues(values, HAIR_VALUE_KEYS)],
    () => buildHair(layout, values, palette, style),
  );
  if (hair.back)
    addPart({
      id: "hair-back",
      name: "Hair · back",
      parent: "head",
      world: headWorld,
      grid: hair.back.grid,
      pivotX: hair.back.pivotX,
      pivotY: hair.back.pivotY,
      width: hair.back.width,
      height: hair.back.height,
      z: 6,
    });
  if (hair.tails)
    addPart({
      id: "hair-tails",
      name: "Hair · tails & braids",
      parent: "head",
      world: headWorld,
      grid: hair.tails.grid,
      pivotX: hair.tails.pivotX,
      pivotY: hair.tails.pivotY,
      width: hair.tails.width,
      height: hair.tails.height,
      z: 7,
    });
  if (hair.front)
    addPart({
      id: "hair-front",
      name: "Hair · front & bangs",
      parent: "head",
      world: headWorld,
      grid: hair.front.grid,
      pivotX: hair.front.pivotX,
      pivotY: hair.front.pivotY,
      width: hair.front.width,
      height: hair.front.height,
      z: 32,
    });

  const headwear = drawHeadwear(layout, values, palette, style);
  if (values.headwear !== "none")
    addPart({
      id: "headwear",
      name: "Headwear",
      parent: "head",
      world: headWorld,
      grid: headwear.grid,
      pivotX: headwear.pivotX,
      pivotY: headwear.pivotY,
      width: headwear.width,
      height: headwear.height,
      z: 33,
    });

  const accessory = drawAccessory(layout, values, palette, style);
  if (accessory)
    addPart({
      id: "accessory",
      name: "Accessory",
      parent: "head",
      world: headWorld,
      grid: accessory.grid,
      pivotX: accessory.pivotX,
      pivotY: accessory.pivotY,
      width: accessory.width,
      height: accessory.height,
      z: 34,
    });

  const cape = drawCape(layout, values, palette, style);
  if (cape) {
    const anchor = anchorFor(layout, "torso-top");
    addPart({
      id: "cape",
      name: values.outerwear === "cloak" ? "Cloak" : "Cape",
      parent: "torso",
      world: { x: anchor.x, y: layout.shoulderY },
      grid: cape.grid,
      pivotX: cape.pivotX,
      pivotY: cape.pivotY,
      width: cape.width,
      height: cape.height,
      z: 3,
    });
  }
  const wings = drawWings(layout, values, palette, style);
  if (wings) {
    const anchor = anchorFor(layout, "torso-top");
    addPart({
      id: "wings",
      name: "Wings",
      parent: "torso",
      world: { x: anchor.x, y: layout.shoulderY },
      grid: wings.grid,
      pivotX: wings.pivotX,
      pivotY: wings.pivotY,
      width: wings.width,
      height: wings.height,
      z: 2,
    });
  }


  const aura = drawAura(
    layout,
    values,
    palette,
    style,
    rng ? rng.fork("aura").int(1, 2147483646) : 1,
  );
  if (aura) {
    addPart({
      id: "aura",
      name: "Magic aura",
      parent: "torso",
      world: { x: layout.centerX, y: layout.torsoTop + layout.torsoH * 0.55 },
      grid: aura.grid,
      pivotX: aura.pivotX,
      pivotY: aura.pivotY,
      width: aura.width,
      height: aura.height,
      z: 36,
    });
  }

  if (values.tail && values.tail !== "none") {
    const tailLength = Math.max(4, Math.round(layout.targetH * (values.tail === "dragon" ? 0.42 : 0.34)));
    const tailWidth = Math.max(2, Math.round(layout.hipW * (values.tail === "cat" ? 0.12 : values.tail === "fox" ? 0.2 : 0.24)));
    const grid = new Grid(tailWidth * 2 + 6, tailLength + 5, -1);
    const ramp = palette.ramp(values.tailColor, 5);
    const tipColor =
      values.tail === "fox"
        ? palette.nearest("#fffaf0")
        : palette.nearest(values.accentColor);
    const cx = grid.width / 2;
    for (let row = 0; row < tailLength; row++) {
      const t = row / Math.max(1, tailLength - 1);
      const curve = Math.sin(t * Math.PI * 1.25) * grid.width * 0.28;
      const thickness = Math.max(1, Math.round(tailWidth * (1 - t * 0.55)));
      grid.rect(cx - thickness / 2 + curve, row + 1, thickness, 1, ramp[2]);
      grid.set(cx - thickness / 2 + curve, row + 1, ramp[3]);
      grid.set(cx + thickness / 2 - 1 + curve, row + 1, ramp[1]);
      if (values.tail === "dragon" && row % 4 === 0)
        grid.set(cx + thickness / 2 + curve, row + 1, tipColor);
    }
    for (let i = 0; i < 3; i++)
      grid.set(
        cx + Math.sin((tailLength - 1) / tailLength * Math.PI * 1.25) * grid.width * 0.28 + i - 1,
        tailLength,
        i === 1 ? tipColor : ramp[3],
      );
    if (values.outline) {
      const outline = outlineColorFor(style, palette, values.tailColor);
      if (outline >= 0) grid.outline(outline);
    }
    addPart({
      id: "tail",
      name: "Tail",
      parent: "torso",
      world: { x: layout.centerX - layout.hipW * 0.22, y: layout.hipY + layout.torsoH * 0.05 },
      grid,
      pivotX: cx,
      pivotY: 1,
      z: 1,
    });
  }

  const skirt = drawSkirt(layout, values, palette, style);
  if (skirt) {
    addPart({
      id: "skirt",
      name: "Skirt / hem",
      parent: "torso",
      world: { x: layout.centerX, y: layout.hipY },
      grid: skirt.grid,
      pivotX: skirt.dims.pivotX,
      pivotY: skirt.dims.pivotY,
      width: skirt.dims.width,
      height: skirt.dims.height,
      z: 22,
    });
  }

  const handWorlds = {};
  for (const side of ["left", "right"]) {
    const arm = layout.arm[side];
    const upperDims = armDimensions(layout, side, "upper");
    const upperGrid = createPartGrid(upperDims);
    drawArmBody(upperGrid, layout, upperDims, palette, values, style);
    drawArmClothing(upperGrid, layout, upperDims, values, palette, style);
    addPart({
      id: `${side}-upper-arm`,
      name: `${side === "left" ? "Left" : "Right"} upper arm`,
      parent: "torso",
      world: { x: arm.x, y: arm.shoulderY },
      grid: upperGrid,
      pivotX: upperDims.pivotX,
      pivotY: upperDims.pivotY,
      z: 24,
    });

    const foreDims = armDimensions(layout, side, "fore");
    const foreGrid = createPartGrid(foreDims);
    drawArmBody(foreGrid, layout, foreDims, palette, values, style);
    drawArmClothing(foreGrid, layout, foreDims, values, palette, style);
    addPart({
      id: `${side}-forearm`,
      name: `${side === "left" ? "Left" : "Right"} forearm`,
      parent: `${side}-upper-arm`,
      world: { x: arm.x, y: arm.elbowY },
      grid: foreGrid,
      pivotX: foreDims.pivotX,
      pivotY: foreDims.pivotY,
      z: 24,
    });

    const handDims = handDimensions(layout);
    const handGrid = createPartGrid(handDims);
    drawHandBody(handGrid, layout, handDims, palette, values, style);
    drawHandClothing(handGrid, layout, handDims, values, palette, style);
    handWorlds[side] = { x: arm.x, y: arm.wristY };
    addPart({
      id: `${side}-hand`,
      name: `${side === "left" ? "Left" : "Right"} hand`,
      parent: `${side}-forearm`,
      world: handWorlds[side],
      grid: handGrid,
      pivotX: handDims.pivotX,
      pivotY: handDims.pivotY,
      z: 24,
    });

    const leg = layout.leg[side];
    const thighDims = legDimensions(layout, side, "thigh");
    const thighGrid = createPartGrid(thighDims);
    drawLegBody(thighGrid, layout, thighDims, palette, values, style);
    drawLegClothing(thighGrid, layout, thighDims, values, palette, style);
    addPart({
      id: `${side}-thigh`,
      name: `${side === "left" ? "Left" : "Right"} thigh`,
      parent: "torso",
      world: { x: leg.x, y: leg.hipY },
      grid: thighGrid,
      pivotX: thighDims.pivotX,
      pivotY: thighDims.pivotY,
      z: 10,
    });

    const shinDims = legDimensions(layout, side, "shin");
    const shinGrid = createPartGrid(shinDims);
    drawLegBody(shinGrid, layout, shinDims, palette, values, style);
    drawLegClothing(shinGrid, layout, shinDims, values, palette, style);
    addPart({
      id: `${side}-shin`,
      name: `${side === "left" ? "Left" : "Right"} shin`,
      parent: `${side}-thigh`,
      world: { x: leg.x, y: leg.kneeY },
      grid: shinGrid,
      pivotX: shinDims.pivotX,
      pivotY: shinDims.pivotY,
      z: 10,
    });

    const footDims = footDimensions(layout);
    const footGrid = createPartGrid(footDims);
    drawFootBody(footGrid, layout, footDims, palette, values, style);
    drawFootClothing(footGrid, layout, footDims, values, palette, style);
    addPart({
      id: `${side}-foot`,
      name: `${side === "left" ? "Left" : "Right"} foot`,
      parent: `${side}-shin`,
      world: { x: leg.x, y: leg.ankleY },
      grid: footGrid,
      pivotX: footDims.pivotX,
      pivotY: footDims.pivotY,
      z: 11,
    });
  }

  const weapon = drawWeapon(layout, values, palette, style);
  if (weapon) {
    const gripSide = "right";
    addPart({
      id: "weapon",
      name: values.weapon[0].toUpperCase() + values.weapon.slice(1),
      parent: `${gripSide}-hand`,
      world: handWorlds[gripSide],
      grid: weapon.grid,
      pivotX: weapon.pivotX,
      pivotY: weapon.pivotY,
      width: weapon.width,
      height: weapon.height,
      z: 35,
    });
  }

  const sorted = parts
    .sort((a, b) => a.z - b.z || a._order - b._order)
    .map((entry) => {
      const part = { ...entry };
      delete part.z;
      delete part._order;
      return part;
    });
  trimRigToLimit(sorted);
  return sorted;
}

function trimRigToLimit(parts) {
  while (parts.length > 32) {
    const optional = ["aura", "wings", "accessory", "cape", "headwear", "hair-tails"];
    const id = optional.find((entry) => parts.some((part) => part.id === entry));
    if (!id) break;
    parts.splice(parts.findIndex((part) => part.id === id), 1);
  }
}

export function emptyPart() {
  return new Grid(1, 1, -1);
}

export function rigPartIds(rig) {
  return new Set(rig.map((part) => part.id));
}

export function validateRigAnchors(rig, width, height) {
  const issues = [];
  const ids = new Set(rig.map((part) => part.id));
  for (const part of rig) {
    if (part.parent && !ids.has(part.parent))
      issues.push({ type: "missing-parent", part: part.id, parent: part.parent });
    if (part.x < -width * 4 || part.y < -height * 4)
      issues.push({ type: "detached", part: part.id });
    if (part.pivotX < 0 || part.pivotX > part.width)
      issues.push({ type: "invalid-pivot-x", part: part.id });
    if (part.pivotY < 0 || part.pivotY > part.height)
      issues.push({ type: "invalid-pivot-y", part: part.id });
  }
  return issues;
}

export { outlineColorFor };