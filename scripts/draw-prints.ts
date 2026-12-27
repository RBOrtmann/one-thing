// Draws the cut-paper prints for apps/web/src/prints.svg, and the app's icons. Change a drawing here, then run `npm run prints`.
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { usualGround, type Drawing } from "../apps/api/src/prints.ts";

type Point = readonly [x: number, y: number];
type Shape = readonly Point[];

const cream = "#f4ead6";
const shade = "#dccdb0";
const ink = "#17140f";
const flame = "#f0481e";
const teal = "#3f8fa3";
const olive = "#8c9636";
const marigold = "#e9a820";
const pink = "#ef9bb5";

// A fixed sequence, so drawing again without a change gives the same file.
let seed = 5;
function random(from = 0, to = 1): number {
  seed = (seed + 0x6d2b79f5) | 0;
  let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
  return from + (((value ^ (value >>> 14)) >>> 0) / 4_294_967_296) * (to - from);
}

const round = (value: number): string => String(Math.round(value));

/** A flat piece of paper. */
const cut = (shape: Shape, color: string): string =>
  `<polygon points="${shape.map(([x, y]) => `${round(x)},${round(y)}`).join(" ")}" fill="${color}"/>`;

/** A strip of paper that follows a path. */
const strip = (path: string, color: string, width: number): string =>
  `<path d="${path}" fill="none" stroke="${color}" stroke-width="${width}"/>`;

/** A circle cut by hand, with a few straight sides. */
const blob = (x: number, y: number, radius: number, sides = 11, wobble = 0.05): Shape =>
  Array.from({ length: sides }, (_, index) => {
    const angle = (2 * Math.PI * index) / sides;
    return [
      x + radius * random(1 - wobble, 1 + wobble) * Math.cos(angle),
      y + radius * random(1 - wobble, 1 + wobble) * Math.sin(angle),
    ];
  });

const outline = (shape: Shape): string => `M${shape.map(([x, y]) => `${round(x)} ${round(y)}`).join(" ")}Z`;

function isInside(shape: Shape, x: number, y: number): boolean {
  let inside = false;
  let previous = shape.at(-1);
  for (const point of shape) {
    if (previous !== undefined && point[1] > y !== previous[1] > y) {
      const crossing = ((previous[0] - point[0]) * (y - point[1])) / (previous[1] - point[1]) + point[0];
      if (x < crossing) inside = !inside;
    }
    previous = point;
  }
  return inside;
}

/** Ink speckles that get denser toward one side. The angle points at the dark side. */
function speckle(shape: Shape, count: number, angle: number, falloff = 2.4): string {
  const toward = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)] as const;
  const depths = shape.map(([x, y]) => x * toward[0] + y * toward[1]);
  const [near, far] = [Math.min(...depths), Math.max(...depths)];
  const xs = shape.map(([x]) => x);
  const ys = shape.map(([, y]) => y);
  const small: string[] = [];
  const large: string[] = [];
  for (let attempt = 0; attempt < count * 60 && small.length + large.length < count; attempt += 1) {
    const x = random(Math.min(...xs), Math.max(...xs));
    const y = random(Math.min(...ys), Math.max(...ys));
    const depth = (x * toward[0] + y * toward[1] - near) / (far - near);
    if (!isInside(shape, x, y) || random() >= depth ** falloff) continue;
    (random() < depth * 0.6 ? large : small).push(`M${round(x)} ${round(y)}h.1`);
  }
  return ([[small, 2.2], [large, 3.6]] as const)
    .filter(([dots]) => dots.length > 0)
    .map(([dots, width]) => `<path d="${dots.join("")}" stroke="${ink}" stroke-width="${width}" stroke-linecap="round" fill="none"/>`)
    .join("");
}

const speckled = (shape: Shape, color: string, count: number, angle: number, falloff?: number): string =>
  cut(shape, color) + speckle(shape, count, angle, falloff);

const turned = (degrees: number, ...parts: readonly string[]): string =>
  `<g transform="rotate(${degrees} 200 240)">${parts.join("")}</g>`;

function cassette(): string {
  const reel = (x: number) => [
    speckled(blob(x, 244, 25, 9), cream, 45, 60, 2), cut(blob(x, 244, 10, 6), ink),
  ];
  return turned(
    -9,
    speckled([[44, 148], [352, 140], [360, 332], [50, 340]], cream, 620, 55, 3.2),
    cut([[68, 166], [334, 160], [338, 272], [72, 277]], ink),
    cut([[68, 166], [334, 160], [335, 180], [69, 185]], flame),
    cut([[69, 185], [335, 180], [335, 197], [70, 202]], pink),
    cut([[70, 202], [335, 197], [336, 213], [70, 218]], marigold),
    ...reel(136), ...reel(268),
    cut([[172, 232], [232, 230], [233, 257], [173, 259]], teal),
    speckled([[108, 340], [124, 294], [288, 290], [306, 334]], shade, 170, 70, 2),
    cut(blob(150, 322, 7, 6), ink), cut(blob(264, 318, 7, 6), ink),
  );
}

function plug(): string {
  return [
    strip("M203 318 196 372 236 404 292 388 306 340 274 314 238 336 246 384 214 436 120 440 40 470", ink, 17),
    cut([[150, 62], [174, 58], [178, 140], [153, 142]], ink), cut([[226, 60], [250, 63], [248, 142], [223, 140]], ink),
    strip("M158 72 161 128", cream, 4), strip("M233 72 232 128", cream, 4),
    speckled([[112, 136], [288, 130], [296, 214], [258, 284], [238, 322], [166, 324], [144, 288], [106, 218]], cream, 760, 35, 2.8),
    cut([[107, 190], [294, 184], [296, 214], [290, 226], [112, 231], [106, 218]], teal),
    cut([[166, 324], [238, 322], [232, 346], [174, 348]], flame),
    cut([[188, 152], [212, 151], [205, 168], [219, 168], [192, 180], [199, 166], [184, 167]], flame),
  ].join("");
}

function module(): string {
  const knob = (x: number, y: number, color: string, angle: number) => {
    const shape = blob(x, y, 37);
    const end = `${round(x + 30 * Math.cos(angle))} ${round(y + 30 * Math.sin(angle))}`;
    return [
      cut(shape.map(([left, top]) => [left + 7, top + 8]), ink), speckled(shape, color, 110, 50, 2),
      strip(`M${x} ${y} ${end}`, cream, 8),
    ];
  };
  const socket = ([x, y]: Point) => [cut(blob(x, y, 22, 8), ink), cut(blob(x, y, 12, 7), shade), cut(blob(x, y, 7, 6), ink)];
  const jack = (color: string) => ([x, y]: Point) => [cut(blob(x, y, 14, 7), color), cut(blob(x, y, 6, 6), cream)];
  const sockets: Shape = [[138, 264], [202, 262], [264, 260], [140, 342], [204, 340], [268, 338]];
  return [
    speckled([[96, 72], [300, 64], [308, 404], [92, 410]], cream, 760, 40, 3),
    cut([[96, 72], [300, 64], [301, 102], [95, 108]], ink), cut([[116, 82], [196, 79], [196, 91], [116, 94]], flame),
    ...knob(148, 166, teal, -2.3), ...knob(252, 162, flame, -0.7),
    ...sockets.flatMap(socket),
    strip("M138 264 118 330 50 372 58 440 160 446 212 402 204 340", marigold, 17),
    strip("M264 260 330 232 362 290 334 372 268 338", ink, 17),
    ...([[138, 264], [204, 340]] satisfies Shape).flatMap(jack(marigold)),
    ...([[264, 260], [268, 338]] satisfies Shape).flatMap(jack(ink)),
  ].join("");
}

function lens(): string {
  const grip: Shape = [[292, 322], [314, 302], [384, 392], [350, 424]];
  const eye: Shape = [[82, 204], [122, 160], [178, 142], [236, 158], [276, 200], [232, 240], [178, 254], [120, 240]];
  return [
    cut([[258, 300], [290, 272], [384, 392], [350, 424]], ink), speckled(grip, flame, 150, 60, 2),
    cut(blob(178, 200, 138, 14, 0.03), ink), speckled(blob(178, 200, 110, 13, 0.03), cream, 520, 50, 3.4),
    cut(eye, "#fffaf0"), strip(outline(eye), ink, 8),
    speckled(blob(180, 198, 44), teal, 190, 70, 1.6), cut(blob(180, 198, 21, 8), ink),
    cut([[188, 180], [200, 184], [196, 196], [185, 192]], cream),
    ...["M112 146 98 118", "M146 130 138 102", "M182 122 184 94", "M220 130 232 104"].map((lash) => strip(lash, ink, 8)),
  ].join("");
}

function metronome(): string {
  const base: Shape = [[86, 374], [318, 369], [326, 408], [330, 428], [72, 434], [78, 414]];
  return [
    speckled([[152, 66], [248, 62], [326, 408], [78, 414]], cream, 820, 30, 2.8),
    cut([[172, 110], [228, 108], [264, 318], [138, 321]], ink),
    ...Array.from({ length: 6 }, (_, index) =>
      strip(`M${186 - index * 2} ${142 + index * 28} ${214 + index * 2} ${141 + index * 28}`, shade, 4),
    ),
    speckled(base, flame, 220, 20, 2),
    strip("M200 330 300 74", ink, 11), strip("M200 330 300 74", cream, 4),
    speckled([[248, 150], [292, 168], [276, 206], [236, 190]], teal, 60, 60, 1.6), cut(blob(200, 330, 14, 8), cream),
  ].join("");
}

function keys(): string {
  const white = (index: number) => {
    const left = 62 + index * 56;
    const key: Shape = [[left, 150], [left + 51, 149], [left + 52, 356], [left + 1, 358]];
    return index === 3 ? speckled(key, flame, 130, 90, 2) : speckled(key, cream, 150, 80, 2.6);
  };
  const black = (left: number) => [
    cut([[left, 148], [left + 32, 147], [left + 31, 272], [left + 2, 274]], ink), strip(`M${left + 8} 158v98`, "#5a5142", 4),
  ];
  return turned(
    -8,
    cut([[40, 92], [362, 86], [368, 372], [44, 380]], ink), cut([[58, 106], [346, 101], [347, 134], [59, 138]], teal),
    ...[78, 112, 146].map((x) => cut(blob(x, 121, 10, 7), marigold)), strip("M196 120 326 118", cream, 8),
    ...Array.from({ length: 5 }, (_, index) => white(index)),
    ...[100, 156, 268].flatMap(black),
  );
}

function headphones(): string {
  const cup = (side: 1 | -1) => {
    const place = (points: Shape): Shape => points.map(([x, y]) => [200 + side * x, y]);
    return [
      speckled(place([[92, 236], [128, 226], [156, 256], [160, 330], [134, 366], [96, 360]]), flame, 240, side === 1 ? 40 : 60, 2),
      cut(place([[70, 232], [98, 226], [102, 366], [74, 362]]), ink),
      cut(place([[54, 246], [72, 240], [76, 352], [58, 346]]), marigold),
    ];
  };
  return turned(
    7,
    strip("M80 262 76 190 104 122 160 82 236 80 296 120 324 190 320 262", ink, 34),
    strip("M96 172 118 132 166 100 232 98 282 132 304 172", cream, 11),
    ...cup(-1), ...cup(1),
    strip("M296 364 300 410 250 436 178 424 130 446", ink, 9),
  );
}

function scissors(): string {
  const handle = (x: number, y: number, color: string) => [
    speckled(blob(x, y, 56, 11, 0.04), color, 180, 60, 2), cut(blob(x, y, 28, 9), ink),
  ];
  return [
    cut([[30, 156], [372, 122], [376, 182], [34, 216]], ink),
    ...Array.from({ length: 13 }, (_, index) => {
      const x = 54 + index * 25;
      const middle = 187 - index * 2.5;
      const reach = [9, 16, 22, 13, 19, 24, 10, 18, 23, 14, 20, 11, 16][index] ?? 12;
      return strip(`M${x} ${round(middle - reach)}V${round(middle + reach)}`, pink, 9);
    }),
    speckled([[196, 58], [222, 74], [232, 262], [206, 300], [184, 282]], cream, 230, 50, 2),
    speckled([[288, 78], [266, 74], [178, 262], [190, 300], [218, 286]], cream, 230, 50, 2),
    ...handle(138, 368, flame), ...handle(262, 370, teal),
    strip("M192 288 162 326", ink, 22), strip("M212 288 240 326", ink, 22),
    cut(blob(202, 268, 13, 8), ink), cut(blob(202, 268, 5, 6), cream),
  ].join("");
}

function faders(): string {
  const channel = (x: number, y: number, color: string) => {
    const cap: Shape = [[x - 34, y - 21], [x + 33, y - 23], [x + 34, y + 20], [x - 33, y + 22]];
    return [
      strip(`M${x} 134V374`, ink, 12),
      ...Array.from({ length: 7 }, (_, index) => strip(`M${x + 15} ${148 + index * 35}h13`, ink, 4)),
      cut(cap.map(([left, top]) => [left + 6, top + 8]), ink), speckled(cap, color, 90, 70, 2), strip(`M${x - 28} ${y}h56`, cream, 6),
    ];
  };
  return turned(
    5,
    speckled([[62, 68], [340, 62], [346, 414], [58, 420]], cream, 900, 45, 3),
    ...[118, 202, 286].map((x, index) => cut(blob(x, 100, 13, 8), [flame, marigold, shade][index] ?? shade)),
    ...channel(118, 208, flame), ...channel(202, 304, teal), ...channel(286, 176, marigold),
  );
}

function record(): string {
  const grooves = [128, 108, 88].map((radius) => strip(outline(blob(186, 252, radius, 20, 0.015)), "#5a5142", 2.4));
  return [
    cut(blob(186, 252, 152, 22, 0.015), ink), ...grooves,
    strip("M94 178 130 208", cream, 6), strip("M80 206 118 226", cream, 6),
    speckled(blob(186, 252, 58, 11, 0.03), flame, 210, 50, 2), cut(blob(186, 252, 9, 7), cream),
    strip("M340 88 352 236 266 322", cream, 14), strip("M340 88 352 236 266 322", ink, 4),
    speckled([[312, 66], [366, 62], [370, 114], [316, 118]], marigold, 90, 50, 2),
    cut([[276, 296], [294, 314], [256, 352], [238, 334]], pink),
  ].join("");
}

function screwdriver(): string {
  return [
    `<g transform="rotate(38 200 240)">`,
    speckled([[158, 34], [242, 30], [254, 70], [248, 206], [226, 226], [174, 228], [150, 206], [146, 72]], flame, 460, 25, 2.2),
    ...[174, 200, 225].map((x) => strip(`M${x} 62V186`, ink, 7)),
    cut([[176, 226], [225, 225], [221, 252], [180, 253]], ink),
    speckled([[189, 252], [212, 251], [212, 400], [190, 401]], cream, 150, 20, 2), cut([[180, 398], [221, 396], [212, 446], [190, 447]], ink),
    "</g>",
    speckled(blob(98, 116, 44, 10, 0.04), cream, 150, 55, 2), strip("M74 98 122 134", ink, 11), strip("M80 138 116 94", ink, 11),
    speckled(blob(330, 366, 30, 9, 0.04), cream, 80, 55, 2), strip("M312 366h36", ink, 9),
  ].join("");
}

function brush(): string {
  const swatch = (x: number, y: number, color: string) => [
    cut([[x + 6, y + 8], [x + 82, y + 3], [x + 86, y + 80], [x + 9, y + 84]], ink),
    speckled([[x, y], [x + 76, y - 5], [x + 80, y + 72], [x + 3, y + 76]], color, 100, 50, 2.2),
  ];
  return [
    ...swatch(44, 72, flame), ...swatch(56, 170, teal), ...swatch(48, 268, marigold),
    `<g transform="rotate(24 250 240)">`,
    speckled([[232, 28], [262, 26], [274, 214], [226, 216]], cream, 260, 20, 2.2),
    cut([[222, 212], [278, 210], [282, 274], [218, 276]], ink), strip("M224 232h52M222 252h56", shade, 5),
    speckled([[216, 274], [284, 272], [294, 338], [262, 380], [248, 426], [236, 378], [206, 340]], pink, 260, 40, 2),
    cut([[212, 350], [288, 346], [262, 380], [248, 426], [236, 378]], flame),
    "</g>",
  ].join("");
}

function pen(): string {
  const line = (y: number, end: number) => strip(`M88 ${y} ${end} ${y - 5}`, ink, 7);
  return [
    turned(
      -5,
      cut([[62, 76], [316, 72], [322, 420], [66, 424]], ink),
      speckled([[52, 66], [306, 62], [312, 410], [56, 414]], cream, 620, 50, 3.2),
      cut([[76, 92], [176, 90], [176, 118], [77, 120]], teal), line(158, 276), line(192, 262), line(226, 280), line(260, 214),
      strip("M84 366 112 338 124 372 150 336 164 368 196 352", flame, 9),
    ),
    `<g transform="rotate(38 270 250)">`,
    speckled([[248, 40], [296, 38], [302, 250], [244, 252]], flame, 330, 15, 2.2), cut([[243, 216], [301, 214], [302, 250], [244, 252]], marigold),
    cut([[246, 252], [300, 250], [274, 346]], ink), strip("M273 268V318", cream, 5),
    "</g>",
  ].join("");
}

function megaphone(): string {
  return turned(
    -12,
    cut([[142, 270], [200, 262], [222, 384], [168, 394]], ink),
    speckled([[96, 188], [300, 82], [312, 366], [104, 292]], cream, 760, 60, 2.6),
    cut([[196, 136], [246, 110], [254, 346], [204, 328]], flame),
    speckled([[60, 196], [100, 186], [106, 294], [64, 290]], teal, 90, 60, 2),
    cut([[294, 70], [324, 66], [336, 376], [306, 380]], ink),
    strip("M350 150 386 124", ink, 12), strip("M356 216 396 212", ink, 12), strip("M354 280 390 300", ink, 12),
  );
}

/** The record that slides out of a sleeve in the history. */
function disc(): string {
  return [
    cut(blob(100, 100, 97, 22, 0.015), ink),
    ...[82, 70, 58, 47].map((radius) => strip(outline(blob(100, 100, radius, 20, 0.015)), "#5a5142", 1.6)),
    cut(blob(100, 100, 35, 10, 0.03), flame), cut(blob(100, 100, 6, 6), cream), strip("M100 71V84", cream, 5),
  ].join("");
}

/** The wheel that turns on the Spin page. Its slices are equal, so it can stop on any of them. */
function wheel(): string {
  const slices = 12;
  const rim = (index: number, radius: number): Point => {
    const angle = (2 * Math.PI * (index - 0.5)) / slices - Math.PI / 2;
    return [200 + radius * Math.cos(angle), 200 + radius * Math.sin(angle)];
  };
  return [
    cut(blob(200, 200, 196, 24, 0.012), ink),
    ...Array.from({ length: slices }, (_, index) =>
      speckled([[200, 200], rim(index, 181), rim(index + 1, 181)], [cream, flame, pink, teal][index % 4] ?? cream, 90, (index * 360) / slices - 90, 2.2),
    ),
    ...Array.from({ length: slices }, (_, index) => strip(outline([[200, 200], rim(index, 181)]), ink, 4)),
    cut(blob(200, 200, 38, 10, 0.04), ink), speckled(blob(200, 200, 24, 9, 0.04), marigold, 40, 50, 2),
  ].join("");
}

const drawings: Readonly<Record<Drawing, () => string>> = {
  cassette, plug, module, lens, metronome, keys, headphones, scissors, faders, record, screwdriver, brush, pen, megaphone,
};
const symbols = Object.entries(drawings).map(
  ([name, draw]) => `<symbol id="${name}" viewBox="0 0 400 480" overflow="visible">${draw()}</symbol>`,
);
const plate = disc();

/** The app's mark: a number 1 cut out of one piece of orange paper. Phones round the corners of the icon themselves. */
const mark: Shape = [[112, 60], [290, 82], [352, 206], [274, 338], [124, 346], [50, 196]];
const one: Shape = [[192, 100], [251, 96], [245, 308], [178, 310], [182, 175], [135, 191], [126, 142]];
const moved = (shape: Shape, right: number, down: number): Shape => shape.map(([x, y]) => [x + right, y + down]);
const paper = "#ebe0cc";
/** The ink edge around the 1 is the shadow that the orange paper drops into the hole. */
const hole = cut(one, ink) + cut(moved(one, 6, 7), paper);
const shadow = cut(moved(mark, 10, 13), ink);
const icon = [
  cut([[0, 0], [400, 0], [400, 400], [0, 400]], paper),
  shadow,
  speckled(mark, flame, 900, 50, 2.6),
  hole,
].join("");
// The wheel comes after the icon, because each drawing continues the random sequence of the one before.
writeFileSync(
  join(import.meta.dirname, "../apps/web/src/prints.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg">\n${symbols.join("\n")}\n<symbol id="disc" viewBox="0 0 200 200">${plate}</symbol>\n<symbol id="wheel" viewBox="0 0 400 400">${wheel()}</symbol>\n<symbol id="mark" viewBox="0 0 332 319"><g transform="translate(-40 -50)">${shadow}${cut(mark, flame)}${hole}</g></symbol>\n</svg>\n`,
);
const browser = await chromium.launch();
for (const size of [180, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block}</style><svg width="${size}" height="${size}" viewBox="0 0 400 400">${icon}</svg>`);
  await page.screenshot({ path: join(import.meta.dirname, `../apps/web/public/mark-${size}.png`) });
}
/** What Messages shows above a link to a shared achievement. It has no words, because the preview's title is under it. */
const art = join(import.meta.dirname, "../apps/web/public/share/art");
mkdirSync(art, { recursive: true });
const grounds = { teal, marigold, pink, olive };
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const [name, ground] of Object.entries(usualGround)) {
  await page.setContent(`<style>body{margin:0;background:${grounds[ground]}}svg{display:block;margin:15px auto}</style><svg width="500" height="600" viewBox="0 0 400 480">${symbols.join("")}<use href="#${name}"/></svg>`);
  await page.screenshot({ path: join(art, `${name}.png`) });
}
copyFileSync(join(import.meta.dirname, "../apps/web/public/mark-180.png"), join(art, "icon.png"));
await browser.close();
