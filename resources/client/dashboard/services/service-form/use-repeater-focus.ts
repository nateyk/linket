import {useEffect, useRef} from 'react';

/** Focus the new/remaining control after a repeater changes length. */
export function useRepeaterFocus(length: number) {
  const pendingFocus = useRef<string | null>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const id = pendingFocus.current;
    if (id === null) return;
    pendingFocus.current = null;

    const findTarget = () =>
      id ? document.getElementById(id) : addButtonRef.current;
    const target = findTarget();
    if (target) {
      target.focus();
      return;
    }

    // Base UI Field registers its input ID after the repeater's first commit.
    // Re-query after registration rather than retaining a missing element.
    const previousFocus = document.activeElement;
    let frame = 0;
    let attempts = 0;
    const focusRegisteredControl = () => {
      if (
        document.activeElement !== previousFocus &&
        document.activeElement !== document.body
      ) {
        return;
      }
      const control = findTarget();
      if (control) {
        control.focus();
      } else if (++attempts < 4) {
        frame = requestAnimationFrame(focusRegisteredControl);
      }
    };
    frame = requestAnimationFrame(focusRegisteredControl);
    return () => cancelAnimationFrame(frame);
  }, [length]);

  return {
    addButtonRef,
    focusNext: (id: string) => {
      pendingFocus.current = id;
    },
  };
}
