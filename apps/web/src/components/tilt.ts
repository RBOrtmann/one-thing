import type { PointerEvent } from "react";
import { prefersStill } from "../motion.ts";

const properties = ["--tilt-x", "--tilt-y", "--turn", "--zoom"];

/** Turns the print inside a card toward the mouse. Fingers don't hover, so they are ignored. */
export const tilt = {
  onPointerMove: (event: PointerEvent<HTMLElement>) => {
    const print = event.currentTarget.querySelector<HTMLElement>(".print");
    if (print === null || event.pointerType !== "mouse" || prefersStill()) return;
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    const values = [
      `${((0.4 - (event.clientY - top) / height) * 20).toFixed(1)}deg`,
      `${(((event.clientX - left) / width - 0.5) * 26).toFixed(1)}deg`,
      "0deg",
      "1.05",
    ];
    for (const [index, property] of properties.entries()) print.style.setProperty(property, values[index] ?? null);
  },
  onPointerLeave: (event: PointerEvent<HTMLElement>) => {
    const print = event.currentTarget.querySelector<HTMLElement>(".print");
    for (const property of properties) print?.style.removeProperty(property);
  },
};
