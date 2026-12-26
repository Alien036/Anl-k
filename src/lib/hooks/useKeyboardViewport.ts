"use client";

import { useEffect, useState, type RefObject } from "react";

export interface KeyboardViewportState {
  viewportHeight: number | null;
  keyboardHeight: number;
  keyboardOffset: number;
  isKeyboardOpen: boolean;
}

export interface UseKeyboardViewportOptions {
  scrollContainerRef?: RefObject<HTMLElement | null>;
}

export function useKeyboardViewport(
  options?: UseKeyboardViewportOptions
): KeyboardViewportState {
  const scrollContainerRef = options?.scrollContainerRef;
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

    let prevVisualHeight: number | null = null;
    let wasKeyboardOpen = false;
    let rafId: number | null = null;
    let delayTimerId: number | null = null;

    const scheduleScrollToBottom = (el: HTMLElement) => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (delayTimerId !== null) window.clearTimeout(delayTimerId);

      rafId = window.requestAnimationFrame(() => {
        el.scrollTop = el.scrollHeight;
        rafId = null;
      });
      delayTimerId = window.setTimeout(() => {
        el.scrollTop = el.scrollHeight;
        delayTimerId = null;
      }, 120);
    };

    const update = () => {
      const visualHeight = vv ? Math.round(vv.height) : window.innerHeight;
      const offsetTop = vv ? vv.offsetTop : 0;
      const keyboardHeight = vv
        ? Math.max(0, Math.round(window.innerHeight - vv.height - offsetTop))
        : 0;
      const nextIsKeyboardOpen = keyboardHeight > 100;

      root.style.setProperty("--app-height", `${visualHeight}px`);

      // Prevent iOS Safari from scrolling the fixed header out of view when keyboard slides up
      if (offsetTop > 0 && window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }

      const shrunk =
        prevVisualHeight !== null && visualHeight < prevVisualHeight - 20;
      const keyboardJustOpened = !wasKeyboardOpen && nextIsKeyboardOpen;

      if (shrunk && scrollContainerRef?.current) {
        const el = scrollContainerRef.current;
        const distanceFromBottom =
          el.scrollHeight - el.scrollTop - el.clientHeight;
        if (keyboardJustOpened || distanceFromBottom <= 150) {
          scheduleScrollToBottom(el);
        }
      }

      prevVisualHeight = visualHeight;
      wasKeyboardOpen = nextIsKeyboardOpen;

      setState({
        viewportHeight: visualHeight,
        keyboardHeight,
        keyboardOffset: keyboardHeight,
        isKeyboardOpen: nextIsKeyboardOpen,
      });
    };

    update();

    if (vv) {
      vv.addEventListener("resize", update, { passive: true });
      vv.addEventListener("scroll", update, { passive: true });
    }
    window.addEventListener("resize", update, { passive: true });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (delayTimerId !== null) window.clearTimeout(delayTimerId);
      if (vv) {
        vv.removeEventListener("resize", update);
        vv.removeEventListener("scroll", update);
      }
      window.removeEventListener("resize", update);
      root.style.removeProperty("--app-height");
    };
  }, [scrollContainerRef]);

  return state;
}
