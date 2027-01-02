import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { circleFrom, ended, prefersStill, type Point } from "../motion.ts";
import type { Readout } from "@one-thing/api/readouts";
import { Button } from "./button.tsx";
import { useIsNarrow } from "../is-narrow.ts";
import { Drawing } from "./drawing.tsx";
import { Device, Icon } from "./hardware.tsx";
import { WholeWords } from "./whole-words.tsx";

type Props = {
  readonly title: string;
  readonly subtitle: string;
  readonly readout: Readout;
  readonly isOpen: boolean;
  /** Where its circle grows from and shrinks back to. Without one, the page is simply there or gone. */
  readonly origin: Point | null;
  readonly onClose: () => void;
  /** Its own screens and buttons, beside the one with the title. */
  readonly children: ReactNode;
};

/**
 * An objective, opened over the whole window. It stays in the document while closed, so files and text that were
 * added are still there when it is opened again.
 */
export function ObjectivePage({ title, subtitle, readout, isOpen, origin, onClose, children }: Props) {
  const page = useRef<HTMLDivElement>(null);
  const isNarrow = useIsNarrow();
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
      className="wall finish finish-case fixed inset-0 z-10 overflow-x-hidden overflow-y-auto overscroll-contain bg-wall outline-none"
    >
      <div className="mx-auto flex min-h-full max-w-[1400px] flex-col gap-7 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(3rem,env(safe-area-inset-bottom))] sm:px-[clamp(20px,4.4vw,64px)] sm:pt-7">
        <div data-rise>
          <Button onClick={onClose}>
            <Icon name="back" />
            Back to the week
          </Button>
        </div>
        <div data-rise>
          <Device finish={readout.finish} radius={isNarrow ? 38 : 54} pad={isNarrow ? 18 : 30} bolts={isNarrow ? 15 : 22} bodyClassName="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-7.5">
            <div className="screen flex flex-col gap-8 px-6 py-8 sm:px-10 lg:min-h-[500px]">
              <div data-art className="w-full max-w-[250px] sm:max-w-[420px] lg:my-auto">
                <Drawing name={readout.drawing} />
              </div>
              <div>
                <h2>
                  <WholeWords text={title} className="title text-[23px] sm:text-[clamp(25px,2.6vw,33px)]" />
                </h2>
                <p className="mt-3 text-sub">{subtitle}</p>
              </div>
            </div>
            {children}
          </Device>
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
        { opacity: 0, filter: "brightness(3)" },
        { opacity: 1, filter: "none" },
      ],
      { duration: 620, delay: 560, easing: "ease-out", fill: "backwards" },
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
