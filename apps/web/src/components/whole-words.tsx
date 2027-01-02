import { useLayoutEffect, useRef } from "react";

type Props = { readonly text: string; readonly className: string };

/** The smallest the letters get, in pixels. After that they get narrower, as a percentage of the typeface's normal width. */
const smallest = 13;
const widest = 125;
const narrowest = 62;

const widthOf = (node: HTMLElement): number => node.getBoundingClientRect().width;

/**
 * A title whose letters get smaller when one of its words, such as a track's name, is wider than the space it has.
 * It never has a transition, not even the tiny one that reduced motion gives everything, or it would measure the old size.
 */
export function WholeWords({ text, className }: Props) {
  const element = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const node = element.current;
    if (node === null) return;
    let isShown = true;
    const fit = () => {
      if (!isShown) return;
      node.style.fontSize = node.style.fontStretch = "";
      const room = widthOf(node);
      let size = Number.parseFloat(getComputedStyle(node).fontSize);
      // For a moment no word is cut, and it is as narrow as its widest word.
      node.style.overflowWrap = "normal";
      node.style.width = "min-content";
      // Some systems round the width of each letter, so smaller letters have to be measured, not calculated.
      for (let width = widthOf(node); width > room && size > smallest; width = widthOf(node)) {
        size = Math.max(smallest, Math.min(size - 0.5, Math.floor((size * room * 2) / width) / 2));
        node.style.fontSize = `${size}px`;
      }
      for (let stretch = widest; widthOf(node) > room && stretch > narrowest;) {
        stretch = Math.max(narrowest, stretch - 7);
        node.style.fontStretch = `${stretch}%`;
      }
      node.style.width = node.style.overflowWrap = "";
    };
    fit();
    // The typeface can arrive later, and has wider letters than the one shown until then.
    document.fonts.addEventListener("loadingdone", fit);
    // In the next frame, because new letters change its height, which the browser reports as a loop when done at once.
    let width = node.clientWidth;
    const observer = new ResizeObserver(() => {
      if (node.clientWidth === width) return;
      width = node.clientWidth;
      requestAnimationFrame(fit);
    });
    observer.observe(node);
    return () => {
      isShown = false;
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", fit);
    };
  }, [text]);
  return (
    <span ref={element} className={`block transition-none ${className}`}>
      {text}
    </span>
  );
}
