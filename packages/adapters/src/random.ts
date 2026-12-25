import type { Random } from "@one-thing/domain";

export const systemRandom: Random = { below: (count) => Math.floor(Math.random() * count) };
