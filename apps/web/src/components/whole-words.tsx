import { useLayoutEffect, useRef } from "react";

type Props = { readonly text: string; readonly className: string };

/** The smallest the letters get. A word that is still too wide then is cut in two. */
const smallest = 11;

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
      node.style.fontSize = "";
      const size = Number.parseFloat(getComputedStyle(node).fontSize);
      const room = node.getBoundingClientRect().width;
      // For a moment no word is cut, and it is as narrow as its widest word.
      node.style.overflowWrap = "normal";
      node.style.width = "min-content";
      const share = room / node.getBoundingClientRect().width;
      node.style.width = node.style.overflowWrap = "";
      if (share < 1) node.style.fontSize = `${Math.max(smallest, Math.floor(size * share * 2) / 2)}px`;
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
