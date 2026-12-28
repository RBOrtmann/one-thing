import { useLayoutEffect } from "react";

/**
 * An open page covers the window, so nothing behind it can be reached. This has to be undone before the focus
 * returns to what opened it, so it can't wait for useEffect.
 */
export function useInertRoot(isCovered: boolean): void {
  useLayoutEffect(() => {
    const root = document.getElementById("root");
    if (root === null || !isCovered) return;
    root.inert = true;
    return () => {
      root.inert = false;
    };
  }, [isCovered]);
}
