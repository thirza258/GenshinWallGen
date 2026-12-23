// Character rig assembly. Every part is positioned from shared anchors and the
// same layout that drives skin, clothing and face generation.
import { Grid } from "../core/pixels.js";
import {
  armFrame,
  createPartGrid,
  drawArmSkin,
  drawFootSkin,
  drawHandSkin,
  drawLegSkin,
  drawNeck,
  drawTorsoSkin,
  footFrame,
  handFrame,
  legFrame,
  neckFrame,
  torsoFrame,
} from "./body.js";
import {
  drawSkirt,
  handRamp,
  paintArmClothing,
  paintFootClothing,
  paintHandClothing,
  paintLegClothing,
  paintTorsoClothing,
} from "./clothing.js";
import { trimPart } from "./draw.js";
import { HEAD_VALUE_KEYS, drawHead } from "./face.js";
import {
  drawAura,
  drawBag,
  drawCape,
  drawMantle,
  drawTail,
  drawWeapon,
  drawWings,
  gearZ,
  paintArmAccessories,
  paintTorsoAccessories,
} from "./gear.js";
import { HAIR_VALUE_KEYS, buildHair } from "./hair.js";
import { drawHeadAccessory, drawHeadwear } from "./headwear.js";
import { memoCharacterComponent, pickValues } from "../../character-engine/memo.js";
import { characterRendering, finishOutline } from "../../character-engine/shading.js";

const LABELS = {
  cape: "Cape", cloak: "Cloak", shawl: "Shawl", mantle: "Mantle",
};

// Draw order per view. Seen from behind, hair, capes, wings and tails move in
// front of the body; in profile the far arm and leg move behind it. Carried and
// worn gear brings its own order from the gear module.
const DEPTH = {
  "hair-back": 6, "hair-tails": 7, leg: 10, foot: 11, neck: 19, torso: 20, skirt: 22, arm: 24,
  head: 30, "hair-front": 32, headwear: 33, accessory: 34,
};
const BACK_DEPTH = { ...DEPTH, "hair-back": 31, "hair-tails": 32, "hair-front": 33, headwear: 34, accessory: 35 };

export function buildCharacterRig(layout, values, palette, style, rng = null) {
  const parts = [];
  const placed = new Map();
  const rendering = characterRendering(values, layout);
  const back = values.view === "back";
  const side = values.view === "side";
  const depth = back ? BACK_DEPTH : DEPTH;
  let order = 0;

  const addPart = (id, name, parent, art, z) => {
    if (!art || (art.empty && !REQUIRED.has(id))) return;
    const anchor = parent ? placed.get(parent) : null;
    const x = anchor ? anchor.pivotX + (art.world.x - anchor.world.x) : art.world.x;
    const y = anchor ? anchor.pivotY + (art.world.y - anchor.world.y) : art.world.y;
    placed.set(id, { world: art.world, pivotX: art.pivotX, pivotY: art.pivotY });
    parts.push({
      part: {
        id,
        name,
        parent: parent || null,
        x,
        y,
        width: art.grid.width,
        height: art.grid.height,
        pivotX: art.pivotX,
        pivotY: art.pivotY,
        pixels: Array.from(art.grid.pixels),
        style: style?.id || "classic",
      },
      z,
      order: order++,
    });
  };
  // Skin, garment and accessories share one grid and get one outline. `open`
  // marks the joint rows where a line would cut the limb from its neighbour.
  const finish = (grid, frame, world, open) => {
    finishOutline(grid, palette, values, style, { skip: open });
    return trimPart(grid, frame.pivotX, frame.pivotY, world);
  };

  const torso = torsoFrame(layout);
  const torsoGrid = createPartGrid(torso);
  drawTorsoSkin(torsoGrid, layout, torso, palette, values, rendering);
  paintTorsoClothing(torsoGrid, layout, torso, values, palette, rendering);
  paintTorsoAccessories(torsoGrid, layout, torso, values, palette, rendering);
  addPart(
    "torso", "Torso", null,
    finish(torsoGrid, torso, { x: layout.centerX, y: layout.torsoTop }, (x, y) =>
      y >= torso.top + layout.torsoH && Math.abs(x + 0.5 - torso.cx) < layout.hipW * 0.5),
    depth.torso,
  );

  const chin = { x: layout.centerX, y: layout.chinY };
  const neck = neckFrame(layout);
  const neckGrid = createPartGrid(neck);
  drawNeck(neckGrid, layout, neck, palette, values, rendering);
  addPart("neck", "Neck", "torso", finish(neckGrid, neck, chin, (x, y) => y < neck.top || y > neck.top + layout.neckH), depth.neck);

  const seed = rng?.stream ?? rng?.seed ?? null;
  const head = memoCharacterComponent(
    "head",
    [layout, palette.hexes, style?.id || null, seed, pickValues(values, HEAD_VALUE_KEYS)],
    () => drawHead(layout, values, palette, style, rng?.fork("head") ?? null),
  );
  addPart("head", "Head", "neck", head, depth.head);
  const hair = memoCharacterComponent(
    "hair",
    [layout, palette.hexes, style?.id || null, seed, pickValues(values, HAIR_VALUE_KEYS)],
    () => buildHair(layout, values, palette, style, rng?.fork("hair") ?? null),
  );
  addPart("hair-back", "Hair · back", "head", hair.back, depth["hair-back"]);
  addPart("hair-tails", "Hair · tails & braids", "head", hair.tails, depth["hair-tails"]);
  addPart("hair-front", "Hair · front & bangs", "head", hair.front, depth["hair-front"]);
  if (values.headwear !== "none")
    addPart("headwear", "Headwear", "head", drawHeadwear(layout, values, palette, style), depth.headwear);
  addPart("accessory", "Accessory", "head", drawHeadAccessory(layout, values, palette, style), depth.accessory);

  const outer = LABELS[values.outerwear];
  addPart("cape", outer || "Cape", "torso", drawCape(layout, values, palette, style), gearZ("cape", values.view));
  addPart("mantle", outer || "Scarf", "torso", drawMantle(layout, values, palette, style), gearZ("mantle", values.view));
  addPart("wings", "Wings", "torso", drawWings(layout, values, palette, style), gearZ("wings", values.view));
  addPart("aura", "Magic aura", "torso", drawAura(layout, values, palette, style, rng?.fork("aura") ?? null), gearZ("aura", values.view));
  addPart("tail", "Tail", "torso", drawTail(layout, values, palette, style), gearZ("tail", values.view));
  addPart("bag", "Bag", "torso", drawBag(layout, values, palette, style), gearZ("bag", values.view));
  addPart("skirt", "Skirt / hem", "torso", drawSkirt(layout, values, palette, style), depth.skirt);

  // A shoulder pad sits on top of the joint, so its whole edge gets a line.
  const padArm = [values.accessory, values.accessory2].includes("shoulder-pad")
    ? side ? ["left", "right"].find((name) => layout.arm[name].near) : "left"
    : null;
  for (const name of ["left", "right"]) {
    const label = name === "left" ? "Left" : "Right";
    const arm = layout.arm[name];
    const leg = layout.leg[name];
    const armZ = side && !arm.near ? 8 : depth.arm;
    const legZ = side && !leg.near ? 9 : depth.leg;
    const sign = name === "left" ? -1 : 1;
    for (const segment of ["upper", "fore"]) {
      const frame = armFrame(layout, name, segment);
      const grid = createPartGrid(frame);
      drawArmSkin(grid, layout, frame, palette, values, rendering);
      paintArmClothing(grid, layout, frame, values, palette, rendering);
      paintArmAccessories(grid, layout, frame, values, palette, rendering);
      const upper = segment === "upper";
      addPart(
        `${name}-${upper ? "upper-arm" : "forearm"}`,
        `${label} ${upper ? "upper arm" : "forearm"}`,
        upper ? "torso" : `${name}-upper-arm`,
        finish(grid, frame, { x: arm.x, y: upper ? arm.shoulderY : arm.elbowY }, (x, y) => {
          if (y >= frame.top + frame.length) return true;
          if (!upper) return y < frame.top;
          if (name === padArm) return false;
          // The body side of the shoulder stays open and merges with the torso.
          return y < frame.top + arm.thickness * 0.3 && (x + 0.5 - frame.cx) * sign < 0;
        }),
        armZ,
      );
    }
    const hand = handFrame(layout);
    const handGrid = createPartGrid(hand);
    drawHandSkin(handGrid, layout, hand, name, values, rendering, handRamp(values, palette));
    paintHandClothing(handGrid, layout, hand, name, values, palette, rendering);
    addPart(`${name}-hand`, `${label} hand`, `${name}-forearm`, finish(handGrid, hand, { x: arm.x, y: arm.wristY }, (x, y) => y < hand.top), armZ);

    for (const segment of ["thigh", "shin"]) {
      const frame = legFrame(layout, name, segment);
      const grid = createPartGrid(frame);
      drawLegSkin(grid, layout, frame, palette, values, rendering);
      paintLegClothing(grid, layout, frame, values, palette, rendering);
      const thigh = segment === "thigh";
      addPart(
        `${name}-${segment}`,
        `${label} ${segment}`,
        thigh ? "torso" : `${name}-thigh`,
        finish(grid, frame, { x: leg.x, y: thigh ? leg.hipY : leg.kneeY }, (x, y) => y < frame.top || y >= frame.top + frame.length),
        legZ,
      );
    }
    const foot = footFrame(layout);
    const footGrid = createPartGrid(foot);
    drawFootSkin(footGrid, layout, foot, name, palette, values, rendering);
    paintFootClothing(footGrid, layout, foot, name, values, palette, rendering);
    addPart(`${name}-foot`, `${label} foot`, `${name}-shin`, finish(footGrid, foot, { x: leg.x, y: leg.ankleY }, (x, y) => y < foot.top), side && !leg.near ? 9 : depth.foot);
  }

  const weapon = drawWeapon(layout, values, palette, style);
  if (weapon)
    addPart("weapon", values.weapon[0].toUpperCase() + values.weapon.slice(1), `${weapon.hand}-hand`, weapon, weapon.z);

  const sorted = parts.sort((a, b) => a.z - b.z || a.order - b.order).map((entry) => entry.part);
  trimRigToLimit(sorted);
  return sorted;
}

// Parts the editor and the quality checks always expect, even when empty.
const REQUIRED = new Set([
  "torso", "neck", "head",
  ...["left", "right"].flatMap((side) =>
    ["upper-arm", "forearm", "hand", "thigh", "shin", "foot"].map((part) => `${side}-${part}`)),
]);

function trimRigToLimit(parts) {
  while (parts.length > 32) {
    const optional = ["aura", "bag", "accessory", "mantle", "wings", "cape", "headwear", "hair-tails"];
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
