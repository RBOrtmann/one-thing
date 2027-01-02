// Draws the readouts for apps/web/src/readouts.svg, and the app's icons. Change a drawing here, then run `npm run readouts`.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { usualFinish, type Drawing, type Finish } from "../apps/api/src/readouts.ts";

const width = 220;
const height = 104;

// The accent is the color of the text around a drawing, so one sheet works for orange and for lime.
const accent = "currentColor";
const white = "#ffffff";
const line = "#b9bfd6";
const shape = "#3a3f4e";
const faint = "#2b2e38";
const glass = "#0a0b0e";

const round = (value: number): string => String(Math.round(value * 10) / 10);

type Stroke = { readonly width?: number; readonly dash?: string; readonly opacity?: number };

const path = (d: string, color: string, { width = 3, dash, opacity }: Stroke = {}): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${dash === undefined ? "" : ` stroke-dasharray="${dash}"`}${opacity === undefined ? "" : ` opacity="${opacity}"`}/>`;
const box = (x: number, y: number, w: number, h: number, color: string, radius = 4): string =>
  `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" rx="${radius}" fill="${color}"/>`;
const dot = (x: number, y: number, radius: number, color: string): string =>
  `<circle cx="${round(x)}" cy="${round(y)}" r="${radius}" fill="${color}"/>`;
const ring = (x: number, y: number, radius: number, color: string, strokeWidth = 2.4, fill = "none"): string =>
  `<circle cx="${round(x)}" cy="${round(y)}" r="${radius}" fill="${fill}" stroke="${color}" stroke-width="${strokeWidth}"/>`;
const times = (count: number, draw: (index: number) => string): string => Array.from({ length: count }, (_, index) => draw(index)).join("");

/** The loudness of an imagined sound, from 0 to 1. */
const loudness = (place: number, seed: number): number =>
  0.18 + 0.82 * Math.abs(Math.sin(place * 7 + seed) * Math.cos(place * 3.1 + seed * 2)) * (0.55 + 0.45 * Math.abs(Math.sin(place * 61 + seed)));

/** Upright bars around a middle line. */
const wave = (from: number, to: number, middle: number, reach: number, seed: number, color: (x: number) => string, step = 6): string =>
  times(Math.floor((to - from) / step), (index) => {
    const x = from + (index + 0.5) * step;
    const half = Math.max(1.5, reach * loudness((x - from) / (to - from), seed));
    return path(`M${round(x)} ${round(middle - half)}V${round(middle + half)}`, color(x), { width: 2.6 });
  });

/** A small knob that points somewhere, in degrees from the top. */
function knob(x: number, y: number, radius: number, angle: number, color: string): string {
  const turn = (degrees: number, reach: number) =>
    `${round(x + reach * Math.sin((degrees * Math.PI) / 180))} ${round(y - reach * Math.cos((degrees * Math.PI) / 180))}`;
  const arc = (to: number) => `M${turn(-135, radius)}A${radius} ${radius} 0 ${to > 45 ? 1 : 0} 1 ${turn(to, radius)}`;
  return path(arc(135), shape, { width: 4 }) + path(arc(angle), color, { width: 4 }) + path(`M${x} ${y}L${turn(angle, radius * 0.55)}`, white, { width: 2.6 });
}

const drawings: Readonly<Record<Drawing, () => string>> = {
  /** Clips on a timeline. */
  arrange: () => {
    const rows = [
      [[0, 40], [44, 60], [108, 108, true]], [[28, 76], [108, 52], [164, 52]], [[44, 60, true], [108, 80]], [[0, 24], [76, 28], [108, 108]],
    ] as const;
    return rows.map((row, y) => row.map(([x, w, isLit = false]) =>
      box(x + 2, 8 + y * 24, w - 2, 18, isLit ? accent : shape) + (isLit ? "" : path(`M${x + 9} ${17 + y * 24}h${w - 16}`, line, { width: 2, dash: "0.1 6", opacity: 0.7 })),
    ).join("")).join("") + path("M107 3v98", white, { width: 1.6 });
  },
  /** A signal going out. */
  broadcast: () =>
    times(4, (index) => {
      const radius = 20 + index * 15;
      const reach = radius * 0.72;
      const color = index < 2 ? accent : shape;
      const side = (x: -1 | 1) => `M${round(110 + x * (radius * 0.69))} ${round(52 - reach)}A${radius} ${radius} 0 0 ${x === 1 ? 1 : 0} ${round(110 + x * (radius * 0.69))} ${round(52 + reach)}`;
      return path(side(-1) + side(1), color, { width: 4 });
    }) + dot(110, 52, 9, white),
  /** One thing in a finished sound, picked out to fix. */
  fix: () =>
    wave(4, 216, 52, 40, 1.4, (x) => (x > 92 && x < 140 ? accent : shape)) +
    path("M98 6H90V98H98M134 6H142V98H134", white, { width: 2.4 }),
  /** A form with the line that is being filled in. */
  form: () =>
    times(4, (index) => path(`M8 ${16 + index * 24}H${[34, 46, 30, 40][index] ?? 34}`, line, { width: 3, opacity: 0.7 }) +
      box(62, 6 + index * 24, 150, 18, index === 2 ? glass : faint) + (index < 2 ? path(`M72 ${15 + index * 24}h${[96, 64][index] ?? 64}`, line, { width: 3 }) : "")) +
    `<rect x="62" y="54" width="150" height="18" rx="4" fill="none" stroke="${accent}" stroke-width="2.4"/>` + path("M72 63h44", accent) + path("M124 58v10", white, { width: 2 }),
  /** Two level meters, close to the top. */
  master: () =>
    times(2, (row) => times(22, (index) => {
      const isLit = index < (row === 0 ? 18 : 16);
      return box(4 + index * 9.7, 18 + row * 32, 6.4, 24, isLit ? (index > 15 ? white : accent) : faint, 2);
    })) + times(6, (index) => path(`M${round(7 + index * 41)} 88v5`, line, { width: 2, opacity: 0.7 })),
  /** A sound laid over the one it copies. */
  match: () =>
    wave(4, 216, 29, 24, 2.2, () => shape) + wave(4, 216, 77, 24, 2.2, (x) => (x < 140 ? accent : shape)) + path("M140 4V100", white, { width: 1.6 }),
  /** Faders on a mixer. */
  mix: () =>
    times(7, (index) => {
      const x = 15 + index * 31.6;
      const level = [0.62, 0.8, 0.45, 0.7, 0.34, 0.55, 0.86][index] ?? 0.5;
      const y = 94 - 82 * level;
      const tracks = (top: number) => `M${round(x - 3.5)} 94V${round(top)}M${round(x + 3.5)} 94V${round(top + 5)}`;
      return path(tracks(10), faint) + path(tracks(y + 7), accent) + box(x - 10, y - 5, 20, 10, "#dfe2ee") + path(`M${round(x - 4)} ${round(y)}h8`, glass, { width: 2 });
    }),
  /** A filter with its peak pulled up. */
  patch: () =>
    path("M2 84h216M2 58h216M2 32h216", "#22252e", { width: 1.4 }) +
    `<path d="M2 92V60C30 58 62 60 92 56C112 53 118 16 132 16C146 16 148 74 170 92Z" fill="${accent}" opacity=".2"/>` +
    path("M2 60C30 58 62 60 92 56C112 53 118 16 132 16C146 16 148 74 170 92H218", accent) + ring(132, 16, 6.5, white, 2.6, glass),
  /** The knobs of one plugin. */
  plugin: () =>
    times(3, (index) => knob(38 + index * 72, 46, 26, [-60, 70, 10][index] ?? 0, index === 1 ? accent : line) + path(`M${26 + index * 72} 92h24`, shape, { width: 4 })),
  /** Names in a list of dots, under a magnifying glass. */
  search: () =>
    times(7, (y) => times(16, (x) => {
      const [left, top] = [8 + x * 13.6, 10 + y * 14];
      const isNear = Math.hypot(left - 144, top - 52) < 29;
      return dot(left, top, isNear ? 4.4 : 2.3, isNear ? accent : "#4b5060");
    })) + ring(144, 52, 38, white) + path("M171 79l18 18", white, { width: 5 }),
  /** A sound cut in pieces. */
  slice: () =>
    wave(4, 216, 54, 38, 0.6, (x) => ((x > 56 && x < 110) || x > 164 ? accent : line)) +
    times(3, (index) => path(`M${57 + index * 54} 8V98`, white, { width: 1.6 }) + `<path d="M${51 + index * 54} 2h12l-6 9z" fill="${white}"/>`),
  /** A pattern of steps. */
  steps: () => {
    const lit = [[0, 4, 8, 12], [4, 12], [2, 6, 10, 11, 14]];
    return times(3, (row) => times(16, (index) =>
      box(3 + index * 13.5, 10 + row * 31, 10, 22, lit[row]?.includes(index) === true ? accent : index % 8 < 4 ? shape : faint, 2.5),
    )) + path("M62 3v98", white, { width: 1.6 });
  },
  /** Colors to choose from. */
  swatches: () =>
    times(5, (index) => box(6 + index * 43.5, 14, 32, 76, [shape, accent, "#dfe2ee", faint, "#6e7280"][index] ?? shape, 7)) +
    `<rect x="43.5" y="8.5" width="44" height="87" rx="12" fill="none" stroke="${white}" stroke-width="2.4"/>`,
  /** Two reels. */
  tape: () =>
    times(2, (index) => {
      const x = 62 + index * 96;
      return ring(x, 46, 33, index === 0 ? accent : line, 4) +
        times(3, (spoke) => {
          const angle = ((spoke * 120 + 20) * Math.PI) / 180;
          return path(`M${round(x + 9 * Math.sin(angle))} ${round(46 - 9 * Math.cos(angle))}L${round(x + 22 * Math.sin(angle))} ${round(46 - 22 * Math.cos(angle))}`, index === 0 ? accent : line, { width: 5 });
        }) + dot(x, 46, 4, white);
    }) + path("M36 68L78 98H142L184 68", shape, { width: 3 }),
};

const web = join(import.meta.dirname, "../apps/web");
const symbols = Object.entries(drawings).map(([name, draw]) => `<symbol id="${name}" viewBox="0 0 ${width} ${height}">${draw()}</symbol>`);
writeFileSync(join(web, "src/readouts.svg"), `<svg xmlns="http://www.w3.org/2000/svg">\n${symbols.join("\n")}\n</svg>\n`);

const font = readFileSync(join(import.meta.dirname, "../node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2")).toString("base64");
const styles = `
  @font-face { font-family: Archivo; src: url(data:font/woff2;base64,${font}); font-weight: 100 900; font-stretch: 62% 125%; }
  body { margin: 0; display: grid; place-items: center; height: 100vh; }
  svg { display: block; width: 100%; }`;
const browser = await chromium.launch();

/** The app's mark: a lit orange button with a 1 on it. Phones round the corners of the icon themselves. */
for (const size of [180, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>${styles}
    body { background: linear-gradient(178deg, #4a505e, #262a33 50%, #14161b); font-size: ${size / 100}px; }
    .well { padding: 4.5em; border-radius: 50%; background: #050608; box-shadow: 0 .6em 0 rgb(200 206 226 / .2), inset 0 1em 2em #000; }
    .button { width: 62em; height: 62em; border-radius: 50%; display: grid; place-items: center; background: linear-gradient(#ff8b5c, #f5531f 55%, #d8420f); box-shadow: inset 0 1em 0 #ffd3bd, inset 0 -.6em 0 rgb(255 171 135 / .5), 0 0 12em rgb(255 93 42 / .55); }
    b { font: 800 44em/1 Archivo; font-stretch: 125%; color: #240b02; }
  </style><div class="well"><div class="button"><b>1</b></div></div>`);
  await page.evaluate("document.fonts.ready");
  await page.screenshot({ path: join(web, `public/mark-${size}.png`) });
}

/** What Messages shows above a link to a shared achievement. It has no words, because the preview's title is under it. */
const art = join(web, "public/share/art");
mkdirSync(art, { recursive: true });
const bodies: Readonly<Record<Finish, readonly [body: string, accent: string]>> = {
  case: ["#3d4351, #2b2f39 50%, #171b20", "#ff5d2a"],
  olive: ["#4c5828, #333c1a 50%, #1a1f0d", "#b9d23f"],
  metal: ["#adb0b7, #92959d 50%, #74777f", "#ff5d2a"],
  clay: ["#a5431f, #7a2d12 50%, #431507", "#ff5d2a"],
};
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const [name, finish] of Object.entries(usualFinish)) {
  const [body, color] = bodies[finish];
  await page.setContent(`<style>${styles}
    body { background: linear-gradient(178deg, ${body}); }
    div { box-sizing: border-box; width: 1080px; height: 510px; padding: 50px 130px; display: grid; align-items: center; border-radius: 64px; color: ${color}; background: linear-gradient(#0b0c10, #07080a); box-shadow: inset 0 14px 34px #000, 0 2px 0 rgb(255 255 255 / .3), 0 -2px 3px rgb(0 0 0 / .5); }
  </style><div><svg viewBox="0 0 ${width} ${height}">${symbols.join("")}<use href="#${name}"/></svg></div>`);
  await page.screenshot({ path: join(art, `${name}.png`) });
}
copyFileSync(join(web, "public/mark-180.png"), join(art, "icon.png"));
await browser.close();
