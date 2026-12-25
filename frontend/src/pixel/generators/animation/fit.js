// Keeps hands, feet and held items on the canvas. Poses are written for a roomy
// canvas; on a narrow one a spread arm or a long stride would be cut off.
// Shrinking the figure instead would make it change size between clips, so the
// limb gives way: its two joints turn until it is back inside.
const RAD = Math.PI / 180;
const LIMBS = [["upper-arm", "forearm", "hand"], ["thigh", "shin", "foot"]];
// A pixel is drawn where its centre is covered, so an edge may pass the canvas
// by half a pixel without losing anything.
const TOLERANCE = 0.5;

// Every way to turn the two joints of a limb, sorted into fields of similar
// turns and by size within a field. A search looks at one turn of each field.
const STEP = 4;
const FIELD = 24;
const FIELDS = new Map();
for (let upper = -88; upper <= 88; upper += STEP)
  for (let lower = -72; lower <= 72; lower += STEP) {
    const field = `${Math.round(upper / FIELD)},${Math.round(lower / FIELD)}`;
    if (!FIELDS.has(field)) FIELDS.set(field, []);
    FIELDS.get(field).push({ upper, lower, size: Math.abs(upper) + Math.abs(lower) * 0.8 });
  }
for (const turns of FIELDS.values()) turns.sort((a, b) => a.size - b.size);

// Where the joints of a chain lie, from the root to the last part, with `turns`
// added to the angles of the pose. The same as boneTransforms with pixel snap,
// but without the detour over a whole rig, because the searches call it often.
function jointsOf(chain, pose, turns = []) {
  const joints = [];
  let [x, y, angle] = [0, 0, 0];
  for (let index = 0; index < chain.length; index++) {
    const part = chain[index];
    const parent = chain[index - 1];
    const dx = parent ? part.x - parent.pivotX : part.x;
    const dy = parent ? part.y - parent.pivotY : part.y;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    x = Math.round(x + dx * cos - dy * sin);
    y = Math.round(y + dx * sin + dy * cos);
    angle += ((pose[part.id] || 0) + (turns[index] || 0)) * RAD;
    joints.push({ x, y, angle });
  }
  return joints;
}

function opaqueBox({ width, height, pixels }) {
  const box = [width, height, 0, 0];
  pixels.forEach((value, index) => {
    if (value < 0) return;
    const x = index % width;
    const y = Math.floor(index / width);
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x + 1);
    box[3] = Math.max(box[3], y + 1);
  });
  return box[2] ? box : null;
}

// The corners of a part that can stick out: the ends of every pixel row.
function outlineOf({ width, height, pixels, pivotX, pivotY }) {
  const points = [];
  for (let y = 0; y < height; y++) {
    const row = pixels.slice(y * width, (y + 1) * width);
    const first = row.findIndex((value) => value >= 0);
    if (first < 0) continue;
    const last = row.findLastIndex((value) => value >= 0) + 1;
    for (const edge of [y, y + 1]) points.push([first - pivotX, edge - pivotY], [last - pivotX, edge - pivotY]);
  }
  // Points between two others never decide how far an item reaches.
  const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const half = (list) => {
    const hull = [];
    for (const point of list) {
      while (hull.length > 1 && turn(hull.at(-2), hull.at(-1), point) <= 0) hull.pop();
      hull.push(point);
    }
    return hull.slice(0, -1);
  };
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return points.length > 2 ? [...half(points), ...half([...points].reverse())] : points;
}

// Left, top, right and bottom end of a part whose joint is at x, y.
function extent(outline, { x, y, angle }, ends = [Infinity, Infinity, -Infinity, -Infinity]) {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  for (const [px, py] of outline) {
    const [cx, cy] = [x + px * cos - py * sin, y + px * sin + py * cos];
    ends[0] = Math.min(ends[0], cx);
    ends[1] = Math.min(ends[1], cy);
    ends[2] = Math.max(ends[2], cx);
    ends[3] = Math.max(ends[3], cy);
  }
  return ends;
}

// An arm or a leg from the trunk to its end, with the item its hand holds.
// `outlines` are those of forearm and hand, or of shin and foot.
function limbOf(rig, names, held = null) {
  const chain = names.map((id) => rig.find((part) => part.id === id));
  if (chain.some((part) => !part)) return null;
  const box = held && opaqueBox(held);
  return {
    chain: box ? [...chain, held] : chain,
    outlines: chain.slice(2).map(outlineOf),
    // The middle of the item, seen from the grip, and its smaller side.
    middle: box && { x: (box[0] + box[2]) / 2 - held.pivotX, y: (box[1] + box[3]) / 2 - held.pivotY, size: Math.min(box[2] - box[0], box[3] - box[1]) },
  };
}

// Left, top, right and bottom end of the lower limb.
const reach = ({ outlines }, joints) => extent(outlines[1], joints[3], extent(outlines[0], joints[2]));

// True when the hand or what it holds lies over the face. The rule also holds
// from behind, where the head would hide the hand.
function coversFace({ middle }, joints, { centerX, headW, headTop, chinY }) {
  const over = (x, y, size) => Math.abs(x - centerX) < headW * 0.55 + size && y > headTop - size && y < chinY + size;
  const [, , , hand, item] = joints;
  if (over(hand.x, hand.y, 0)) return true;
  if (!middle) return false;
  const [cos, sin] = [Math.cos(item.angle), Math.sin(item.angle)];
  return over(item.x + middle.x * cos - middle.y * sin, item.y + middle.x * sin + middle.y * cos, middle.size * 0.3);
}

// What it costs to leave the canvas and to move further than the pose does, in
// degrees for one percent of the figure. The second one grows with its square:
// two calm steps are better than one jump.
const OUTSIDE = 60;
const JUMP = 2;
const distance = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);

// Chooses one option per frame, so that turns stay small and the limb moves as
// evenly as the clip was written. Clips loop, so the path runs through them
// twice, and the second time counts.
function evenPath(frames, percent) {
  const steps = [];
  const rounds = frames.length > 1 ? 2 : 1;
  for (let step = 0; step < frames.length * rounds; step++) {
    const { options, elbow, end } = frames[step % frames.length];
    const before = step && frames[(step - 1) % frames.length];
    const natural = before && [distance(before.elbow, elbow), distance(before.end, end)];
    const last = steps.at(-1);
    steps.push(options.map((option) => {
      let total = before ? Infinity : 0;
      let from = 0;
      for (let index = 0; before && index < last.length; index++) {
        if (last[index].total >= total) continue;
        const other = before.options[index];
        const excess = Math.max(0, distance(other.elbow, option.elbow) - natural[0]) + Math.max(0, distance(other.end, option.end) - natural[1]);
        const sum = last[index].total + JUMP * (excess * percent) ** 2;
        if (sum < total) [total, from] = [sum, index];
      }
      return { total: total + option.price, from };
    }));
  }
  let at = steps.at(-1).reduce((best, { total }, index, all) => (total < all[best].total ? index : best), 0);
  const chosen = [];
  for (let step = steps.length - 1; step >= steps.length - frames.length; step--) {
    chosen.unshift(frames[step % frames.length].options[at]);
    at = steps[step][at].from;
  }
  return chosen;
}

// Changes the limb angles of every frame that needs it, in place. A leg may
// move sideways and up, but never deeper into the ground than it already was.
// A folded arm keeps the face clear unless the pose itself covers it.
export function fitLimbs(rig, frames, layout) {
  const { width, groundY } = layout;
  const percent = 100 / Math.max(1, layout.targetH || layout.height);
  for (const side of ["left", "right"])
    for (const [upper, lower, end] of LIMBS.map((names) => names.map((name) => `${side}-${name}`))) {
      const limb = limbOf(rig, ["torso", upper, lower, end], rig.find((part) => part.id === "weapon" && part.parent === end));
      if (!limb) continue;
      const views = frames.map(({ pose }) => {
        const joints = jointsOf(limb.chain, pose);
        const [left, top, right, bottom] = reach(limb, joints);
        const floor = Math.max(groundY + 1, bottom);
        return { pose, joints, floor, outside: Math.max(0, -left, -top, right - width) > TOLERANCE || bottom > floor + TOLERANCE };
      });
      if (!views.some((view) => view.outside)) continue;
      const planned = views.map(({ pose, joints, floor }) => {
        const free = upper.endsWith("thigh") || coversFace(limb, joints, layout);
        const options = [];
        for (const turns of FIELDS.values()) {
          let best = null;
          for (const turn of turns) {
            if (best && turn.size >= best.price) break;
            const turned = jointsOf(limb.chain, pose, [0, turn.upper, turn.lower]);
            const [left, top, right, bottom] = reach(limb, turned);
            const over = Math.max(0, Math.max(-left, -top, right - width, bottom - floor) - TOLERANCE);
            const price = turn.size + OUTSIDE * over * percent;
            if (best && price >= best.price) continue;
            if (turn.size && !free && coversFace(limb, turned, layout)) continue;
            best = { turn, price, elbow: turned[2], end: turned[3] };
          }
          if (best) options.push(best);
        }
        return { options, elbow: joints[2], end: joints[3] };
      });
      evenPath(planned, percent).forEach(({ turn }, index) => {
        if (!turn.size) return;
        const { pose } = frames[index];
        frames[index].pose = { ...pose, [upper]: (pose[upper] || 0) + turn.upper, [lower]: (pose[lower] || 0) + turn.lower };
      });
    }
}

// A shaft slides through the hand: down when it is held up, so its head stays on
// the canvas, and up when the figure sits, so it does not end below the ground.
// The slide belongs to the artwork and is the same in every frame. The hand
// stays below the head of the item, by a share of its length, and above the last
// stretch.
function slideShaft(chain, frames, { width, height, groundY }, headroom) {
  const weapon = chain.at(-1);
  const [, start, , end] = opaqueBox(weapon);
  const down = Math.floor(weapon.pivotY - start - (end - start) * headroom);
  const up = Math.floor(end - (end - start) * 0.12 - weapon.pivotY);
  const outline = outlineOf(weapon);
  const views = frames.map(({ pose }) => {
    const joint = jointsOf(chain, pose).at(-1);
    return { ends: extent(outline, joint), dx: -Math.sin(joint.angle), dy: Math.cos(joint.angle) };
  });
  const floor = Math.min(height, groundY + 1);
  const outside = (slide) =>
    views.reduce((total, { ends: [left, top, right, bottom], dx, dy }) => {
      const [x, y] = [dx * slide, dy * slide];
      return total + Math.max(0, -left - x, right + x - width) + Math.max(0, -top - y) + Math.max(0, bottom + y - floor);
    }, 0);
  let best = [0, outside(0)];
  for (let slide = 1; slide <= Math.max(down, up); slide++)
    for (const way of [slide, -slide])
      if (way <= down && way >= -up && outside(way) < best[1] - 0.5) best = [way, outside(way)];
  return best[0];
}

// Every way to move an item: turn it in the hand, or fold the arm while the item
// keeps its own angle, so a book stays upright and a staff stays straight.
const GRIPS = [];
for (let turn = -90; turn <= 90; turn += 6) GRIPS.push([0, 0, turn, Math.abs(turn) * 0.7]);
for (let upper = -64; upper <= 64; upper += 8)
  for (let lower = -64; lower <= 64; lower += 8) if (upper || lower) GRIPS.push([upper, lower, -upper - lower, Math.abs(upper) + Math.abs(lower) * 0.8]);

// Finds the move that brings a held item back when the starting pose carries it
// over the edge. All frames get the same turn, or the item would jump between
// them. A sword that swings out later in a clip is meant to, and an item that is
// simply too long for the canvas stays where it is. `headroom` is only given for
// a shaft, which may also slide.
function planHeld(rig, frames, layout, headroom) {
  const { width, height } = layout;
  const held = rig.find((part) => part.id === "weapon" && /-hand$/.test(part.parent || ""));
  const side = held?.parent.replace("-hand", "");
  const names = ["torso", `${side}-upper-arm`, `${side}-forearm`, `${side}-hand`];
  const arm = held && limbOf(rig, names, held);
  if (!arm?.middle) return null;
  const slide = headroom ? slideShaft(arm.chain, frames, layout, headroom) : 0;
  const weapon = { ...held, pivotY: held.pivotY - slide };
  const limb = { ...arm, chain: [...arm.chain.slice(0, 4), weapon] };
  const outline = outlineOf(weapon);
  const at = (pose, [upper, lower, grip]) => jointsOf(limb.chain, pose, [0, upper, lower, 0, grip]);
  const itemOutside = (joints) => {
    const [left, top, right, bottom] = extent(outline, joints[4]);
    return Math.max(0, -left, right - width) + Math.max(0, -top, bottom - height);
  };
  const armOutside = (joints) => {
    const [left, top, right] = reach(limb, joints);
    return Math.max(0, -left, -top, right - width);
  };
  const start = jointsOf(limb.chain, frames[0].pose);
  const before = itemOutside(start);
  const stays = { side, slide, grip: null, outside: before };
  if (before <= TOLERANCE) return stays;
  // What a pixel over the edge is worth in degrees. It follows the figure, so
  // one character makes the same move on every canvas of one shape.
  const worth = 900 / Math.max(1, layout.targetH || height);
  const limit = Math.max(armOutside(start), TOLERANCE);
  const covers = frames.map(({ pose }) => coversFace(limb, jointsOf(limb.chain, pose), layout));
  const allowed = (grip) =>
    frames.every(({ pose }, index) => covers[index] || !coversFace(limb, at(pose, grip), layout)) && armOutside(at(frames[0].pose, grip)) <= limit;
  const ranked = GRIPS.map((grip) => {
    const outside = itemOutside(at(frames[0].pose, grip));
    return { side, slide, grip, outside, price: grip[3] + worth * Math.max(0, outside - TOLERANCE) };
  }).sort((a, b) => a.price - b.price);
  const stay = worth * (before - TOLERANCE);
  const best = ranked.find((entry) => entry.price >= stay || allowed(entry.grip));
  return best && best.price < stay ? best : stays;
}

// How far below its head a shaft may be held. The closer hold is for raised
// arms; it is only taken when it keeps more of the item on the canvas.
const HEADROOM = [0.3, 0.22];

// Runs after the limbs are fitted and the figure stands on the ground. `shaft`
// marks a staff or spear, which the hand may hold anywhere.
export function fitHeld(rig, frames, layout, { shaft = false } = {}) {
  const plans = (shaft ? HEADROOM : [0]).map((headroom) => planHeld(rig, frames, layout, headroom)).filter(Boolean);
  if (!plans.length) return;
  const { side, slide, grip } = plans.reduce((best, plan) => (plan.outside < best.outside - 1 ? plan : best));
  rig.find((part) => part.id === "weapon").pivotY -= slide;
  if (!grip) return;
  const [upper, lower, turn] = grip;
  for (const frame of frames)
    frame.pose = {
      ...frame.pose,
      [`${side}-upper-arm`]: (frame.pose[`${side}-upper-arm`] || 0) + upper,
      [`${side}-forearm`]: (frame.pose[`${side}-forearm`] || 0) + lower,
      weapon: (frame.pose.weapon || 0) + turn,
    };
  fitLimbs(rig, frames, layout);
}
