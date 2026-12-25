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
  seat,
  torsoFrame,
} from "./body.js";
import { handRamp, paintArmClothing, paintHandClothing } from "./arm-clothing.js";
import { outlinePart } from "./cloth.js";
import { paintFootClothing, paintLegClothing } from "./leg-clothing.js";
import { drawSkirt } from "./skirts.js";
import { paintTorsoClothing } from "./torso-clothing.js";
import { clamp, trimPart } from "./draw.js";
import { HEAD_VALUE_KEYS, drawHead } from "./face.js";
import { drawBag, paintArmAccessories, paintTorsoAccessories } from "./accessories.js";
import { drawAura } from "./auras.js";
import { drawCape, drawMantle } from "./capes.js";
import { gearZ } from "./gear-tools.js";
import { drawWeapon } from "./weapons.js";
import { drawTail, drawWings } from "./wings.js";
import { HAIR_VALUE_KEYS, buildHair } from "./hair.js";
import { drawHeadAccessory, drawHeadwear } from "./headwear.js";
import { legHalf, torsoHalf } from "./proportions.js";
import { presetPose } from "../animation/poses.js";
import { boneTransforms } from "../../model.js";
import { memoCharacterComponent, pickValues } from "../../character-engine/memo.js";
import { characterRendering } from "../../character-engine/shading.js";

// Array.from takes several times as long for a typed array.
function plainList(values) {
  const list = [];
  for (let i = 0; i < values.length; i++) list.push(values[i]);
  return list;
}

// In profile the far hand hangs right in front of the thigh. Where only a sliver
// of it would show, a few loose pixels of skin, the far arm is drawn further
// back inside its parts until leg or trunk cover it. The joints stay in place.
function farArmTuck(layout, values, name) {
  const arm = layout.arm[name];
  if (values.view !== "side" || arm.near || layout.targetH < 30 || !["none", "idle", undefined].includes(values.animation)) return 0;
  const { facing } = layout;
  const hand = layout.arm.handSize;
  const ids = [`${name}-upper-arm`, `${name}-forearm`];
  const pose = presetPose(ids.map((id) => ({ id })), values.pose, values);
  const [upper, fore] = ids.map((id) => ((pose[id] || 0) * Math.PI) / 180);
  // A positive angle swings a hanging limb to the left of the screen.
  const wrist = arm.foreLen + hand * 0.6;
  const x = arm.x - arm.upperLen * Math.sin(upper) - wrist * Math.sin(upper + fore);
  const y = arm.shoulderY + arm.upperLen * Math.cos(upper) + wrist * Math.cos(upper + fore);
  const leg = layout.leg[name === "left" ? "right" : "left"];
  const down = clamp((y - layout.torsoTop) / layout.torsoH, 0, 1);
  const cover = y < leg.hipY
    ? layout.centerX + facing * torsoHalf(layout, down) * seat(layout, down)
    : leg.x + facing * legHalf(layout, name, clamp((y - leg.hipY) / (leg.thighLen + leg.shinLen), 0, 1));
  const shown = (x - cover) * facing + hand * 0.44 + 1;
  return shown > 0 && shown < hand + 2 ? Math.ceil(shown) : 0;
}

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

// Seen from behind, a hand held before the body is hidden by it: crossed arms,
// clasped hands, a raised guard. The order of the parts holds for the whole
// clip, so most of its frames decide. Needs the poses, so it runs after them.
export function layerFoldedArms(rig, frames, layout) {
  const torso = rig.find((part) => part.id === "torso");
  const behind = new Set();
  for (const name of ["left", "right"]) {
    const covered = frames.filter(({ pose }) => {
      const joints = boneTransforms({ rig, pixelSnap: true }, pose);
      const { x, y, angle } = joints[`${name}-hand`];
      const reach = layout.arm.handSize * 0.45;
      const dx = x - reach * Math.sin(angle) - joints.torso.x;
      const dy = y + reach * Math.cos(angle) - joints.torso.y;
      const [cos, sin] = [Math.cos(joints.torso.angle), Math.sin(joints.torso.angle)];
      const down = (torso.y + dy * cos - dx * sin - layout.torsoTop) / layout.torsoH;
      return down > 0 && Math.abs(torso.x + dx * cos + dy * sin - layout.centerX) < torsoHalf(layout, down);
    });
    if (covered.length * 2 <= frames.length) continue;
    for (const { id, parent } of rig)
      if (id === `${name}-forearm` || id === `${name}-hand` || (id === "weapon" && parent === `${name}-hand`)) behind.add(id);
  }
  return [...rig.filter(({ id }) => behind.has(id)), ...rig.filter(({ id }) => !behind.has(id))];
}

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
        pixels: plainList(art.grid.pixels),
        style: style?.id || "classic",
      },
      z,
      order: order++,
    });
  };
  // Skin, garment and accessories share one grid and get one outline. `open`
  // marks the joint rows where a line would cut the limb from its neighbour,
  // `soft` the cells whose line only separates two parts of the same body, and
  // `near` the cells of a small figure where no gap may be left beside the trunk.
  const finish = (grid, frame, world, open, soft = null, near = null, rounds = 1) => {
    outlinePart(grid, palette, values, style, rendering, open, soft, near, rounds);
    return trimPart(grid, frame.pivotX, frame.pivotY, world);
  };
  // A handful of columns cannot spare one for the line between arm and trunk.
  // Larger small figures keep it, so a raised arm still has a contour, but in a
  // shade of the sleeve instead of the outline colour.
  const crowded = layout.targetH < 30;
  const small = layout.targetH < 60;
  const softened = small && !crowded;

  const torso = torsoFrame(layout);
  const torsoGrid = createPartGrid(torso);
  drawTorsoSkin(torsoGrid, layout, torso, palette, values, rendering);
  const covered = paintTorsoClothing(torsoGrid, layout, torso, values, palette, rendering);
  paintTorsoAccessories(torsoGrid, layout, torso, values, palette, rendering);
  addPart(
    "torso", "Torso", null,
    finish(torsoGrid, torso, { x: layout.centerX, y: layout.torsoTop }, (x, y) =>
      y >= torso.top + layout.torsoH && Math.abs(x + 0.5 - torso.cx) < layout.hipW * 0.5,
      null, small ? (x, y) => y <= torso.top && Math.abs(x + 0.5 - torso.cx) < layout.headW * 0.45 : null, 2),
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
    [layout, palette.signature, style?.id || null, seed, pickValues(values, HEAD_VALUE_KEYS)],
    () => drawHead(layout, values, palette, style, rng?.fork("head") ?? null),
  );
  addPart("head", "Head", "neck", head, depth.head);
  const hair = memoCharacterComponent(
    "hair",
    [layout, palette.signature, style?.id || null, seed, pickValues(values, HAIR_VALUE_KEYS)],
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
  addPart("skirt", "Skirt / hem", "torso", drawSkirt(layout, values, palette, style, covered), depth.skirt);

  // A shoulder pad sits on top of the joint, so its whole edge gets a line.
  const padArm = [values.accessory, values.accessory2].includes("shoulder-pad")
    ? side ? ["left", "right"].find((name) => layout.arm[name].near) : "left"
    : null;
  const weapon = drawWeapon(layout, values, palette, style);
  for (const name of ["left", "right"]) {
    const label = name === "left" ? "Left" : "Right";
    const arm = layout.arm[name];
    const leg = layout.leg[name];
    const armZ = side && !arm.near ? 8 : depth.arm;
    const legZ = side && !leg.near ? 9 : depth.leg;
    const sign = name === "left" ? -1 : 1;
    const inside = (x, frame) => !side && (x + 0.5 - frame.cx) * sign < 0;
    const tuck = weapon?.hand === name ? 0 : -layout.facing * farArmTuck(layout, values, name);
    for (const segment of ["upper", "fore"]) {
      const frame = armFrame(layout, name, segment);
      frame.cx += tuck;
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
          if (crowded && inside(x, frame)) return true;
          if (!upper) return y < frame.top;
          if (name === padArm) return false;
          // The body side of the shoulder stays open and merges with the torso.
          return y < frame.top + arm.thickness * 0.3 && inside(x, frame);
        }, softened ? (x) => inside(x, frame) : null,
        small ? (x, y) => inside(x, frame) && (upper ? !crowded || y <= frame.top : y >= frame.top) : null),
        armZ,
      );
    }
    const hand = handFrame(layout, name);
    hand.cx += tuck;
    const handGrid = createPartGrid(hand);
    drawHandSkin(handGrid, layout, hand, name, values, rendering, handRamp(values, palette));
    paintHandClothing(handGrid, layout, hand, name, values, palette, rendering);
    addPart(`${name}-hand`, `${label} hand`, `${name}-forearm`, finish(handGrid, hand, { x: arm.x, y: arm.wristY }, (x, y) => y < hand.top || (crowded && inside(x, hand)), softened ? (x) => inside(x, hand) : null, small ? (x, y) => inside(x, hand) && y >= hand.top : null), armZ);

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
        finish(grid, frame, { x: leg.x, y: thigh ? leg.hipY : leg.kneeY }, (x, y) => y < frame.top || y >= frame.top + frame.length, null, softened && !thigh ? (x, y) => y >= frame.top + frame.length - 2 : null),
        legZ,
      );
    }
    const foot = footFrame(layout);
    const footGrid = createPartGrid(foot);
    drawFootSkin(footGrid, layout, foot, name, palette, values, rendering);
    paintFootClothing(footGrid, layout, foot, name, values, palette, rendering);
    addPart(`${name}-foot`, `${label} foot`, `${name}-shin`, finish(footGrid, foot, { x: leg.x, y: leg.ankleY }, (x, y) => y < foot.top, null, softened ? (x, y) => y <= foot.top + 1 : null), side && !leg.near ? 9 : depth.foot);
  }

  if (weapon)
    addPart("weapon", values.weapon[0].toUpperCase() + values.weapon.slice(1), `${weapon.hand}-hand`, weapon, weapon.z);

  const sorted = parts.sort((a, b) => a.z - b.z || a.order - b.order).map((entry) => entry.part);
  // Seen from the front a held item passes before the arm and only the hand
  // closes around it. Behind a broad arm most of a blade would be lost.
  const held = sorted.findIndex((part) => part.id === "weapon");
  const hand = weapon ? sorted.findIndex((part) => part.id === `${weapon.hand}-hand`) : -1;
  if (values.view === "front" && held >= 0 && held < hand) sorted.splice(hand - 1, 0, ...sorted.splice(held, 1));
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
