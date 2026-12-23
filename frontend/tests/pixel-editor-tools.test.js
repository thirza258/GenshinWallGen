import test from "node:test";
import assert from "node:assert/strict";
import {
  bayerMatrix,
  blankPixels,
  constrainBox,
  constrainLine,
  createProject,
  ellipsePoints,
  fillPoints,
  flipPixels,
  floodFill,
  gradientPixels,
  inSelection,
  isCropped,
  liftSelection,
  linePoints,
  moveSelection,
  outlinePixels,
  paint,
  PALETTES,
  pixelPerfect,
  rectanglePoints,
  remapPixels,
  replaceColor,
  rotatePixels,
  rotateSelection,
  samePixels,
  sameSelection,
  selectionBetween,
  shadePixels,
  shadeTable,
  shiftPixels,
  stampPixels,
  TOOLS,
  validateProject,
} from "../src/pixel/model.js";

// Draw grids as text: "." is transparent and digits are palette indices.
const grid = (...rows) =>
  rows.flatMap((row) => [...row].map((c) => (c === "." ? -1 : Number(c))));
const show = (pixels, width) =>
  Array.from({ length: pixels.length / width }, (_, y) =>
    pixels
      .slice(y * width, (y + 1) * width)
      .map((value) => (value < 0 ? "." : value))
      .join(""),
  );
const plot = (points, width, height) => {
  const pixels = blankPixels(width, height);
  paint(pixels, width, height, points, { color: 1 });
  return show(pixels, width);
};
const EMPTY = { x: 1, y: 1, width: 0, height: 0 };

test("tool shortcuts stay unique and avoid the keys used by editor modes", () => {
  const keys = TOOLS.map((tool) => tool[3]);
  assert.equal(new Set(keys).size, keys.length);
  for (const key of ["V", "A", "G"]) assert.ok(!keys.includes(key));
  const ids = TOOLS.map((tool) => tool[0]);
  for (const id of ["pencil", "select", "ellipse", "gradient", "shade"])
    assert.ok(ids.includes(id));
});

test("selection membership excludes the far edges and treats null as everything", () => {
  const selection = { x: 1, y: 2, width: 2, height: 1 };
  assert.ok(inSelection(selection, 1, 2) && inSelection(selection, 2, 2));
  assert.ok(!inSelection(selection, 3, 2) && !inSelection(selection, 1, 3));
  assert.ok(!inSelection(selection, 0, 2) && !inSelection(selection, 1, 1));
  assert.ok(inSelection(null, 99, 99));
  assert.ok(!inSelection(EMPTY, 1, 1));
  assert.ok(sameSelection(null, null));
  assert.ok(sameSelection(selection, { ...selection }));
  assert.ok(!sameSelection(selection, null));
  assert.ok(!sameSelection(selection, { ...selection, width: 3 }));
  assert.ok(samePixels([1, 2], [1, 2]));
  assert.ok(!samePixels([1, 2], [1, 3]) && !samePixels([1], [1, 1]));
});

test("a marquee works in every direction and stays on a non-square grid", () => {
  const expected = { x: 1, y: 1, width: 4, height: 2 };
  assert.deepEqual(selectionBetween([1, 1], [4, 2], 7, 4), expected);
  assert.deepEqual(selectionBetween([4, 2], [1, 1], 7, 4), expected);
  assert.deepEqual(selectionBetween([2, 1], [900, 900], 7, 4), {
    x: 2,
    y: 1,
    width: 5,
    height: 3,
  });
  assert.deepEqual(selectionBetween([3, 3], [3, 3], 7, 4), {
    x: 3,
    y: 3,
    width: 1,
    height: 1,
  });
  for (const end of [
    [6, 1],
    [900, 900],
    [-900, 2],
    [3, -900],
  ]) {
    const square = selectionBetween([3, 2], end, 7, 4, true);
    assert.equal(square.width, square.height);
    assert.ok(square.x >= 0 && square.x + square.width <= 7);
    assert.ok(square.y >= 0 && square.y + square.height <= 4);
  }
});

test("moving a selection always leaves part of it on the grid", () => {
  const selection = { x: 2, y: 1, width: 3, height: 2 };
  assert.deepEqual(moveSelection(selection, 1, -1, 8, 5), {
    x: 3,
    y: 0,
    width: 3,
    height: 2,
  });
  const before = moveSelection(selection, -99, -99, 8, 5);
  assert.deepEqual([before.x, before.y], [-2, -1]);
  const after = moveSelection(selection, 99, 99, 8, 5);
  assert.deepEqual([after.x, after.y], [7, 4]);
});

test("lifting and stamping move artwork without cutting holes below it", () => {
  const source = grid("12...", "3.222", "..222");
  const frozen = Object.freeze([...source]);
  const selection = { x: 0, y: 0, width: 2, height: 2 };
  const { base, content } = liftSelection(frozen, 5, 3, selection);
  assert.deepEqual(show(content, 2), ["12", "3."]);
  assert.deepEqual(show(base, 5), [".....", "..222", "..222"]);
  const moved = stampPixels(Object.freeze(base), 5, 3, content, {
    ...selection,
    x: 3,
    y: 1,
  });
  // The transparent corner of the moved content keeps the 2 below it.
  assert.deepEqual(show(moved, 5), [".....", "..212", "..232"]);
  assert.deepEqual(stampPixels(base, 5, 3, content, selection), source);
});

test("content that hangs over an edge is cropped in the grid but not in the lift", () => {
  const source = grid("12..", "34..");
  const selection = { x: 0, y: 0, width: 2, height: 2 };
  const { base, content } = liftSelection(source, 4, 2, selection);
  const outside = { ...selection, x: -1, y: 1 };
  assert.deepEqual(show(stampPixels(base, 4, 2, content, outside), 4), [
    "....",
    "2...",
  ]);
  assert.ok(isCropped(content, outside, 4, 2));
  assert.ok(!isCropped(content, selection, 4, 2));
  assert.ok(!isCropped(blankPixels(2, 2), outside, 4, 2));
  assert.deepEqual(stampPixels(base, 4, 2, content, selection), source);
  // Lifting where the selection hangs over an edge reads transparent pixels.
  assert.deepEqual(
    show(
      liftSelection(source, 4, 2, { x: -1, y: 0, width: 2, height: 3 }).content,
      2,
    ),
    [".1", ".3", ".."],
  );
});

test("an empty selection lifts nothing and protects every pixel", () => {
  const source = grid("121", "212");
  const { base, content } = liftSelection(source, 3, 2, EMPTY);
  assert.deepEqual(content, []);
  assert.deepEqual(base, source);
  assert.deepEqual(stampPixels(source, 3, 2, content, EMPTY), source);
  assert.deepEqual(replaceColor(source, 3, 1, 0, EMPTY), source);
  assert.deepEqual(
    outlinePixels(blankPixels(3, 2), 3, 2, 1, { selection: EMPTY }),
    blankPixels(3, 2),
  );
  assert.deepEqual(
    gradientPixels(source, 3, 2, [0, 0], [2, 0], {
      color: 5,
      secondary: 6,
      selection: EMPTY,
    }),
    source,
  );
  const painted = [...source];
  paint(painted, 3, 2, [[1, 1]], { color: 7, size: 3, selection: EMPTY });
  floodFill(painted, 3, 2, 1, 1, { color: 7, selection: EMPTY });
  floodFill(painted, 3, 2, 1, 1, {
    color: 7,
    selection: EMPTY,
    contiguous: false,
  });
  assert.deepEqual(painted, source);
});

test("flips reverse one axis of a non-square grid", () => {
  const source = Object.freeze(grid("123", "456"));
  assert.deepEqual(show(flipPixels(source, 3, 2, "horizontal"), 3), [
    "321",
    "654",
  ]);
  assert.deepEqual(show(flipPixels(source, 3, 2, "vertical"), 3), [
    "456",
    "123",
  ]);
  for (const axis of ["horizontal", "vertical"])
    assert.deepEqual(
      flipPixels(flipPixels(source, 3, 2, axis), 3, 2, axis),
      source,
    );
});

test("quarter turns swap the sides and cancel each other exactly", () => {
  const source = Object.freeze(grid("123", "456"));
  const right = rotatePixels(source, 3, 2, "right");
  assert.deepEqual(show(right, 2), ["41", "52", "63"]);
  assert.deepEqual(show(rotatePixels(source, 3, 2, "left"), 2), [
    "36",
    "25",
    "14",
  ]);
  assert.deepEqual(rotatePixels(right, 2, 3, "left"), source);
  for (const [width, height] of [
    [3, 2],
    [2, 7],
    [5, 1],
    [4, 4],
  ]) {
    const selection = { x: 4, y: 3, width, height };
    const turned = rotateSelection(selection);
    assert.deepEqual([turned.width, turned.height], [height, width]);
    assert.deepEqual(rotateSelection(turned), selection);
  }
});

test("shifting wraps every edge and restores after a full lap", () => {
  const source = Object.freeze(grid("123", "456"));
  assert.deepEqual(show(shiftPixels(source, 3, 2, 1, 0), 3), ["312", "645"]);
  assert.deepEqual(show(shiftPixels(source, 3, 2, -1, 0), 3), ["231", "564"]);
  assert.deepEqual(show(shiftPixels(source, 3, 2, 0, -1), 3), ["456", "123"]);
  assert.deepEqual(shiftPixels(source, 3, 2, 3, -4), source);
});

test("outlines surround artwork once, inside the grid and the selection", () => {
  const source = Object.freeze(grid(".....", "..1..", ".....", "1...."));
  assert.deepEqual(show(outlinePixels(source, 5, 4, 2), 5), [
    "..2..",
    ".212.",
    "2.2..",
    "12...",
  ]);
  assert.deepEqual(
    show(
      outlinePixels(source, 5, 4, 2, {
        selection: { x: 2, y: 1, width: 2, height: 3 },
      }),
      5,
    ),
    [".....", "..12.", "..2..", "1...."],
  );
  const edge = grid("1...", "....", "....");
  assert.deepEqual(
    show(outlinePixels(edge, 4, 3, 2, { wrapX: true, wrapY: true }), 4),
    ["12.2", "2...", "2..."],
  );
});

test("color replacement covers the grid or only the selection", () => {
  const source = Object.freeze(grid("1212", "2121"));
  assert.deepEqual(show(replaceColor(source, 4, 1, 5), 4), ["5252", "2525"]);
  assert.deepEqual(
    show(replaceColor(source, 4, 1, 5, { x: 2, y: 0, width: 2, height: 2 }), 4),
    ["1252", "2125"],
  );
  assert.deepEqual(replaceColor(source, 4, 9, 5), source);
});

test("pasted colors are matched when the palette has changed", () => {
  const from = ["#000000", "#ff0000", "#ffffff"];
  const pixels = Object.freeze([-1, 0, 1, 2]);
  assert.deepEqual(remapPixels(pixels, from, from), pixels);
  assert.deepEqual(
    remapPixels(pixels, from, ["#fefefe", "#010101"]),
    [-1, 1, 1, 0],
  );
});

test("painting and filling stay inside the selection after wrap and mirror", () => {
  const selection = { x: 0, y: 0, width: 2, height: 2 };
  const pixels = blankPixels(6, 3);
  paint(pixels, 6, 3, [[5, 0]], {
    color: 1,
    size: 3,
    wrapX: true,
    mirrorX: true,
    selection,
  });
  // Column 0 comes from the wrapped edge and column 1 from the mirrored brush.
  assert.deepEqual(show(pixels, 6), ["11....", "11....", "......"]);
  const filled = blankPixels(6, 3);
  floodFill(filled, 6, 3, 1, 1, { color: 2, selection });
  assert.deepEqual(show(filled, 6), ["22....", "22....", "......"]);
  floodFill(filled, 6, 3, 4, 1, { color: 3, selection });
  assert.deepEqual(show(filled, 6), ["22....", "22....", "......"]);
});

test("a contiguous fill cannot leave the selection to reach another area", () => {
  // Both 1s in the selection connect only through the unselected bottom row.
  const pixels = grid("121", "121", "111");
  const selection = { x: 0, y: 0, width: 3, height: 2 };
  floodFill(pixels, 3, 3, 0, 0, { color: 5, selection });
  assert.deepEqual(show(pixels, 3), ["521", "521", "111"]);
});

test("a non-contiguous fill replaces every match and ignores mirroring", () => {
  const source = grid("1.2.", "2.11");
  const pixels = [...source];
  floodFill(pixels, 4, 2, 0, 0, { color: 5, contiguous: false, mirrorX: true });
  assert.deepEqual(show(pixels, 4), ["5.2.", "2.55"]);
  const clipped = [...source];
  floodFill(clipped, 4, 2, 2, 1, {
    color: 5,
    contiguous: false,
    selection: { x: 2, y: 0, width: 2, height: 2 },
  });
  assert.deepEqual(show(clipped, 4), ["1.2.", "2.55"]);
});

test("round brushes drop the corners and small sizes stay solid", () => {
  const dab = (size, shape) => {
    const pixels = blankPixels(9, 9);
    paint(pixels, 9, 9, [[4, 4]], { color: 1, size, shape });
    return pixels.filter((value) => value === 1).length;
  };
  for (let size = 1; size <= 8; size++) {
    assert.equal(dab(size, "square"), size ** 2);
    assert.equal(dab(size), size ** 2);
  }
  assert.deepEqual(
    [1, 2, 3, 4, 5, 8].map((size) => dab(size, "round")),
    [1, 4, 5, 12, 21, 52],
  );
});

test("Shift snaps lines to 45 degrees and boxes to squares", () => {
  assert.deepEqual(constrainLine([2, 2], [9, 3]), [9, 2]);
  assert.deepEqual(constrainLine([2, 2], [1, -9]), [2, -9]);
  assert.deepEqual(constrainLine([2, 2], [8, 7]), [8, 8]);
  assert.deepEqual(constrainLine([2, 2], [-4, 7]), [-4, 8]);
  assert.deepEqual(constrainLine([2, 2], [-9, 2]), [-9, 2]);
  assert.deepEqual(constrainLine([2, 2], [2, 2]), [2, 2]);
  assert.deepEqual(constrainBox([2, 2], [8, 3]), [8, 8]);
  assert.deepEqual(constrainBox([2, 2], [1, 7]), [-3, 7]);
  assert.deepEqual(constrainBox([2, 2], [2, 2]), [2, 2]);
});

test("rectangles and ellipses match their expected shapes", () => {
  assert.deepEqual(plot(rectanglePoints([3, 2], [0, 0]), 5, 3), [
    "1111.",
    "1..1.",
    "1111.",
  ]);
  assert.deepEqual(plot(ellipsePoints([0, 0], [4, 4]), 5, 5), [
    ".111.",
    "1...1",
    "1...1",
    "1...1",
    ".111.",
  ]);
  assert.deepEqual(plot(ellipsePoints([2, 2], [2, 2]), 4, 4)[2], "..1.");
});

test("ellipses of every size are closed, symmetric, and fill their box", () => {
  for (let width = 1; width <= 24; width++)
    for (let height = 1; height <= 24; height++) {
      const label = `${width}x${height}`;
      const points = ellipsePoints([width + 1, 3], [2, height + 2]);
      const keys = new Set(points.map(([x, y]) => `${x - 2},${y - 3}`));
      assert.equal(keys.size, points.length, label);
      const has = (x, y) => keys.has(`${x},${y}`);
      const xs = points.map(([x]) => x - 2),
        ys = points.map(([, y]) => y - 3);
      assert.deepEqual(
        [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)],
        [0, width - 1, 0, height - 1],
        label,
      );
      for (const [px, py] of points) {
        const x = px - 2,
          y = py - 3;
        assert.ok(has(width - 1 - x, y) && has(x, height - 1 - y), label);
      }
      // Walk the outline to prove that it has no gaps.
      const seen = new Set(),
        stack = [[xs[0], ys[0]]];
      while (stack.length) {
        const [x, y] = stack.pop();
        if (!has(x, y) || seen.has(`${x},${y}`)) continue;
        seen.add(`${x},${y}`);
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) stack.push([x + dx, y + dy]);
      }
      assert.equal(seen.size, keys.size, label);
    }
});

test("filled shapes cover their rows and stop at the grid edges", () => {
  assert.deepEqual(
    plot(fillPoints(ellipsePoints([0, 0], [4, 4]), 5, 5), 5, 5),
    [".111.", "11111", "11111", "11111", ".111."],
  );
  assert.equal(
    fillPoints(rectanglePoints([-512, -512], [1024, 1024]), 6, 4).length,
    24,
  );
  // Wrapping draws each cell of a row at most once.
  const wrapped = fillPoints(rectanglePoints([4, 0], [40, 0]), 6, 4, {
    wrapX: true,
  });
  assert.equal(wrapped.length, 6);
  assert.equal(new Set(wrapped.map(([x]) => x % 6)).size, 6);
  assert.deepEqual(fillPoints([], 6, 4), []);
});

test("pixel-perfect strokes remove L corners and keep both ends", () => {
  const stairs = [
    [0, 0],
    [1, 0],
    [1, 1],
    [2, 1],
    [2, 2],
  ];
  assert.deepEqual(pixelPerfect(Object.freeze(stairs)), [
    [0, 0],
    [1, 1],
    [2, 2],
  ]);
  assert.equal(stairs.length, 5);
  assert.deepEqual(pixelPerfect([]), []);
  const straight = linePoints([0, 3], [6, 3]);
  assert.deepEqual(pixelPerfect(straight), straight);
  // Going back over the same row is not a corner.
  const back = [
    [0, 0],
    [1, 0],
    [0, 0],
  ];
  assert.deepEqual(pixelPerfect(back), back);
});

test("a stroke filtered while it is drawn equals one filtered at the end", () => {
  const path = [
    [0, 0],
    [3, 1],
    [3, 5],
    [4, 6],
    [9, 6],
    [8, 2],
    [2, 2],
  ];
  const all = [],
    raw = path.slice(1).map((to, i) => linePoints(path[i], to));
  let live = [];
  for (const segment of raw) {
    all.push(...segment);
    live = pixelPerfect([...live, ...segment]);
  }
  assert.deepEqual(live, pixelPerfect(all));
  for (let i = 2; i < live.length; i++) {
    const [a, b, c] = live.slice(i - 2, i + 1);
    const corner =
      (a[0] === b[0] || a[1] === b[1]) &&
      (b[0] === c[0] || b[1] === c[1]) &&
      a[0] !== c[0] &&
      a[1] !== c[1];
    assert.ok(!corner);
  }
});

test("Bayer matrices contain every threshold once", () => {
  assert.deepEqual(bayerMatrix(2), [
    [0, 2],
    [3, 1],
  ]);
  for (const size of [2, 4, 8])
    assert.deepEqual(
      bayerMatrix(size)
        .flat()
        .sort((a, b) => a - b),
      Array.from({ length: size ** 2 }, (_, i) => i),
    );
});

test("gradients run from solid primary to solid secondary with a dithered middle", () => {
  const width = 16,
    height = 8,
    source = Object.freeze(blankPixels(width, height));
  for (const bayer of [2, 4, 8]) {
    const pixels = gradientPixels(source, width, height, [2, 0], [13, 0], {
      color: 1,
      secondary: 2,
      bayer,
    });
    const column = (x) =>
      Array.from({ length: height }, (_, y) => pixels[y * width + x]);
    for (const x of [0, 1, 2])
      assert.deepEqual(column(x), Array(height).fill(1));
    for (const x of [13, 14, 15])
      assert.deepEqual(column(x), Array(height).fill(2));
    const amounts = Array.from(
      { length: width / bayer },
      (_, block) =>
        pixels.filter(
          (value, i) =>
            value === 2 && Math.floor((i % width) / bayer) === block,
        ).length,
    );
    assert.deepEqual(
      amounts,
      [...amounts].sort((a, b) => a - b),
    );
    assert.ok(pixels.every((value) => value === 1 || value === 2));
  }
});

test("gradients respect the selection, mirroring, and a click without a drag", () => {
  const source = blankPixels(8, 3);
  const options = { color: 1, secondary: 2 };
  assert.deepEqual(
    gradientPixels(source, 8, 3, [3, 1], [3, 1], options),
    source,
  );
  const clipped = gradientPixels(source, 8, 3, [0, 0], [7, 0], {
    ...options,
    selection: { x: 2, y: 1, width: 3, height: 1 },
  });
  assert.equal(clipped.filter((value) => value >= 0).length, 3);
  for (const start of [0, 7]) {
    const mirrored = gradientPixels(source, 8, 3, [start, 0], [3, 0], {
      ...options,
      mirrorX: true,
    });
    assert.deepEqual(flipPixels(mirrored, 8, 3, "horizontal"), mirrored);
    assert.equal(mirrored[start], 1);
  }
});

test("shading follows a ramp and stops at its ends", () => {
  const ramp = PALETTES.GameBoy;
  assert.deepEqual(shadeTable(ramp, "lighten"), [1, 2, 3, 3]);
  assert.deepEqual(shadeTable(ramp, "darken"), [0, 0, 1, 2]);
  const colors = PALETTES["PICO-8"],
    lighter = (hex) =>
      colors[shadeTable(colors, "lighten")[colors.indexOf(hex)]],
    darker = (hex) => colors[shadeTable(colors, "darken")[colors.indexOf(hex)]];
  assert.equal(lighter("#008751"), "#00e436");
  assert.equal(darker("#00e436"), "#008751");
  assert.equal(lighter("#ff004d"), "#ff77a8");
  // Grays step through grays, and a color without a similar hue stays as it is.
  assert.equal(lighter("#000000"), "#5f574f");
  assert.equal(lighter("#5f574f"), "#c2c3c7");
  assert.equal(lighter("#29adff"), "#29adff");
  assert.deepEqual(shadeTable(["#ff0000"], "lighten"), [0]);
  assert.deepEqual(shadeTable(["#ff0000", "#ff0000"], "lighten"), [0, 1]);
  for (const palette of Object.values(PALETTES))
    for (const direction of ["lighten", "darken"])
      for (const index of shadeTable(palette, direction))
        assert.ok(
          Number.isInteger(index) && index >= 0 && index < palette.length,
        );
});

test("one stroke shades a pixel once, however often it crosses it", () => {
  const source = Object.freeze(grid("000.", "0000"));
  const table = shadeTable(PALETTES.GameBoy, "lighten");
  const mask = blankPixels(4, 2);
  const stroke = { color: 0, selection: { x: 0, y: 0, width: 4, height: 1 } };
  for (const points of [
    linePoints([0, 0], [3, 0]),
    linePoints([3, 0], [1, 0]),
    linePoints([1, 0], [1, 1]),
  ])
    paint(mask, 4, 2, points, stroke);
  assert.deepEqual(show(shadePixels(source, mask, table), 4), ["111.", "0000"]);
});

test("every operation returns valid palette indices for the project format", () => {
  const project = createProject({ width: 7, height: 4, sample: true });
  const colors = project.palette.length;
  const pixels = Array.from({ length: 28 }, (_, i) => (i % (colors + 1)) - 1);
  const selection = { x: 4, y: -1, width: 5, height: 3 };
  const { base, content } = liftSelection(pixels, 7, 4, selection);
  const turned = rotateSelection(selection);
  const results = {
    base,
    stamp: stampPixels(base, 7, 4, content, selection),
    turn: stampPixels(
      base,
      7,
      4,
      rotatePixels(content, 5, 3, "right"),
      turned,
    ),
    flip: flipPixels(pixels, 7, 4, "vertical"),
    shift: shiftPixels(pixels, 7, 4, -9, 5),
    outline: outlinePixels(pixels, 7, 4, 3, { selection }),
    replace: replaceColor(pixels, 7, 2, 1, selection),
    gradient: gradientPixels(pixels, 7, 4, [6, 3], [-20, 1], {
      color: 1,
      secondary: 2,
      selection,
    }),
    shade: shadePixels(
      pixels,
      Array(28).fill(1),
      shadeTable(project.palette, "darken"),
    ),
  };
  for (const [name, result] of Object.entries(results)) {
    project.frames[0].cels[project.layers[0].id].pixels = result;
    assert.equal(result.length, 28, name);
    assert.doesNotThrow(() => validateProject(project), name);
  }
});
