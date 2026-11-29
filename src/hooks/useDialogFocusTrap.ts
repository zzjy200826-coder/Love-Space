import { useEffect, type RefObject } from "react";

const focusableSelector = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])"
].join(",");

const isUsableFocusTarget = (element: HTMLElement) => {
  const style = window.getComputedStyle(element);
  const rect = element.getBoundingClientRect();
  return (
    !element.hasAttribute("disabled") &&
    element.getAttribute("aria-hidden") !== "true" &&
    style.display !== "none" &&
    style.visibility !== "hidden" &&
    rect.width > 0 &&
    rect.height > 0
  );
};

const getFocusable = (container: HTMLElement | null) =>
  Array.from(container?.querySelectorAll<HTMLElement>(focusableSelector) ?? []).filter(isUsableFocusTarget);

let scrollLockCount = 0;
let previousBodyOverflow = "";

export function useBodyScrollLock(active = true) {
  useEffect(() => {
    if (!active) {
      return undefined;
    }

    if (scrollLockCount === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    scrollLockCount += 1;

    return () => {
      scrollLockCount = Math.max(0, scrollLockCount - 1);
      if (scrollLockCount === 0) {
        document.body.style.overflow = previousBodyOverflow;
      }
    };
  }, [active]);
}

export function useDialogFocusTrap<T extends HTMLElement>(
  containerRef: RefObject<T | null>,
  {
    active = true,
    onEscape,
    restoreFocus = true
  }: {
    active?: boolean;
    onEscape?: () => void;
    restoreFocus?: boolean;
  } = {}
) {
  useEffect(() => {
    if (!active) {
      return undefined;
    }

    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusFirst = () => {
      const container = containerRef.current;
      const target = getFocusable(container)[0] ?? container;
      target?.focus({ preventScroll: true });
    };

    window.requestAnimationFrame(focusFirst);

    const onKeyDown = (event: KeyboardEvent) => {
      const container = containerRef.current;
      if (!container) {
        return;
      }

      if (event.key === "Escape") {
        onEscape?.();
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const focusable = getFocusable(container);
      if (!focusable.length) {
        event.preventDefault();
        container.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const activeElement = document.activeElement;

      if (!activeElement || !container.contains(activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus({ preventScroll: true });
        return;
      }

      if (event.shiftKey && activeElement === first) {
        event.preventDefault();
        last?.focus({ preventScroll: true });
      } else if (!event.shiftKey && activeElement === last) {
        event.preventDefault();
        first?.focus({ preventScroll: true });
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (restoreFocus) {
        previouslyFocused?.focus({ preventScroll: true });
      }
    };
  }, [active, containerRef, onEscape, restoreFocus]);
}
