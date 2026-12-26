"use client";

import { useEffect, useState } from "react";

export interface KeyboardViewportState {
  viewportHeight: number | null;
  keyboardHeight: number;
  keyboardOffset: number;
  isKeyboardOpen: boolean;
}

export function useKeyboardViewport(): KeyboardViewportState {
  const [state, setState] = useState<KeyboardViewportState>({
    viewportHeight: null,
    keyboardHeight: 0,
    keyboardOffset: 0,
    isKeyboardOpen: false,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const vv = window.visualViewport;
    const root = document.documentElement;

    const update = () => {
      const visualHeight = vv ? Math.round(vv.height) : window.innerHeight;
      const offsetTop = vv ? vv.offsetTop : 0;
      const keyboardHeight = vv
        ? Math.max(0, Math.round(window.innerHeight - vv.height - offsetTop))
        : 0;

      root.style.setProperty("--app-height", `${visualHeight}px`);

      // Prevent iOS Safari from scrolling the fixed header out of view when keyboard slides up
      if (offsetTop > 0 && window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }

      setState({
        viewportHeight: visualHeight,
        keyboardHeight,
        keyboardOffset: keyboardHeight,
        isKeyboardOpen: keyboardHeight > 100,
      });
    };

    update();

    if (vv) {
      vv.addEventListener("resize", update, { passive: true });
      vv.addEventListener("scroll", update, { passive: true });
    }
    window.addEventListener("resize", update, { passive: true });

    return () => {
      if (vv) {
        vv.removeEventListener("resize", update);
        vv.removeEventListener("scroll", update);
      }
      window.removeEventListener("resize", update);
      root.style.removeProperty("--app-height");
    };
  }, []);

  return state;
}
