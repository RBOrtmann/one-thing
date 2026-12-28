import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { circleFrom, ended, prefersStill, type Point } from "../motion.ts";
import type { Print } from "@one-thing/api/prints";
import { Button } from "./button.tsx";
import { Drawing, groundLook } from "./drawing.tsx";

type Props = {
  readonly title: string;
  readonly subtitle: string;
  /** The big number behind the drawing, if it belongs to a week. */
  readonly week: number | null;
  readonly print: Print;
  readonly isOpen: boolean;
  /** Where its circle grows from and shrinks back to. Without one, the page is simply there or gone. */
  readonly origin: Point | null;
  readonly onClose: () => void;
  readonly children: ReactNode;
};

/**
 * An objective, opened over the whole window. It stays in the document while closed, so files and text that were
 * added are still there when it is opened again.
 */
export function ObjectivePage({ title, subtitle, week, print, isOpen, origin, onClose, children }: Props) {
  const page = useRef<HTMLDivElement>(null);
  const [isShown, setIsShown] = useState(isOpen);
  if (isOpen && !isShown) setIsShown(true);

  useLayoutEffect(() => {
    const node = page.current;
    if (node === null || !isShown) return;
    if (origin === null || prefersStill()) {
      if (!isOpen) setIsShown(false);
      return;
    }
    const animations = isOpen ? arrive(node, origin) : leave(node, origin);
    let isCurrent = true;
    if (!isOpen) {
      void Promise.all(animations.map(ended)).then(() => {
        if (isCurrent) setIsShown(false);
      });
    }
    return () => {
      isCurrent = false;
      for (const animation of animations) animation.cancel();
    };
  }, [isOpen, isShown, origin]);

  useEffect(() => {
    if (isOpen) page.current?.focus({ preventScroll: true });
  }, [isOpen]);

  // On the document, because the focus leaves the page when the button that had it is removed or switched off.
  useEffect(() => {
    if (!isOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      // A dialog on top of the page handles the key itself.
      if (event.key === "Escape" && !event.defaultPrevented) onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen, onClose]);

  return createPortal(
    <div
      ref={page}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      hidden={!isShown}
      inert={!isOpen}
      data-objective={isOpen ? "open" : "closed"}
      className={`on-print fixed inset-0 z-10 overflow-x-hidden overflow-y-auto overscroll-contain outline-none ${groundLook[print.ground]}`}
    >
      <div className="relative mx-auto flex min-h-full max-w-[1280px] flex-col gap-4 px-5 pt-3 pb-14 sm:px-14 sm:pt-6 lg:grid lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:gap-x-14">
        {week !== null && (
          <p
            aria-hidden="true"
            className="headline pointer-events-none absolute top-20 left-4 text-[110px] opacity-15 sm:left-12 sm:text-[clamp(110px,17vw,220px)]"
          >
            {week}
          </p>
        )}
        <Button data-rise className="relative inline-flex items-center gap-2.5 self-start justify-self-start lg:col-span-2" onClick={onClose}>
          <svg width="18" height="16" viewBox="0 0 18 16" aria-hidden="true" className="fill-none stroke-current stroke-[2.4]">
            <path d="M17 8H3M8 2.5 2.5 8 8 13.5" />
          </svg>
          Back to the week
        </Button>
        <div data-art className="relative w-[min(58vw,34vh)] self-center sm:w-[min(44vw,40vh)] lg:w-[min(100%,62vh,520px)] lg:justify-self-center">
          <Drawing name={print.drawing} />
        </div>
        <div className="relative max-w-xl self-center max-lg:w-full max-lg:self-start sm:max-lg:self-center">
          <p data-rise>{subtitle}</p>
          <h2 data-rise className="headline mt-2 text-[36px] leading-none text-balance sm:text-[clamp(36px,4.2vw,56px)]">
            {title}
          </h2>
          <div data-rise>{children}</div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function arrive(page: HTMLElement, origin: Point): Animation[] {
  const rising = [...page.querySelectorAll("[data-rise]")].map((part, index) =>
    part.animate([{ opacity: 0, transform: "translateY(22px)" }, { opacity: 1, transform: "none" }], {
      duration: 460, delay: 330 + index * 70, easing: "cubic-bezier(.22,.85,.25,1)", fill: "backwards",
    }),
  );
  const art = [...page.querySelectorAll("[data-art]")].map((part) =>
    part.animate(
      [
        { opacity: 0, transform: "scale(.72) rotate(-9deg)" },
        { opacity: 1, transform: "scale(1.04) rotate(2deg)", offset: 0.7 },
        { opacity: 1, transform: "none" },
      ],
      { duration: 620, delay: 200, easing: "ease-out", fill: "backwards" },
    ),
  );
  return [page.animate(circleFrom(origin), { duration: 640, easing: "cubic-bezier(.55,0,.2,1)" }), ...rising, ...art];
}

function leave(page: HTMLElement, origin: Point): Animation[] {
  const fading = [...page.querySelectorAll("[data-rise], [data-art]")].map((part) =>
    part.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, fill: "forwards" }),
  );
  const shrinking = page.animate(circleFrom(origin).reverse(), {
    duration: 560, easing: "cubic-bezier(.6,0,.2,1)", fill: "forwards",
  });
  return [shrinking, ...fading];
}
