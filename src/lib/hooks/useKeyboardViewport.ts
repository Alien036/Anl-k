"use client";

import { useEffect, useState } from "react";

export interface KeyboardViewportState {
  viewportHeight: number | null;
  keyboardOffset: number;
  isKeyboardOpen: boolean;
}

export function useKeyboardViewport(): KeyboardViewportState {
  const [state, setState] = useState<KeyboardViewportState>({
    viewportHeight: null,
    keyboardOffset: 0,
    isKeyboardOpen: false,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const vv = window.visualViewport;
    if (!vv) return;

    const update = () => {
      const height = Math.round(vv.height);
      const layoutHeight = window.innerHeight;
      const offset = Math.max(0, Math.round(layoutHeight - vv.height - vv.offsetTop));
      setState({
        viewportHeight: height,
        keyboardOffset: offset,
        isKeyboardOpen: offset > 120,
      });
    };

    update();
    vv.addEventListener("resize", update, { passive: true });
    vv.addEventListener("scroll", update, { passive: true });

    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  return state;
}
