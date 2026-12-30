import {useEffect, useRef} from 'react';

/** Focus the new/remaining control after a repeater changes length. */
export function useRepeaterFocus(length: number) {
  const pendingFocus = useRef<string | null>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (pendingFocus.current === null) return;
    const target = pendingFocus.current
      ? document.getElementById(pendingFocus.current)
      : addButtonRef.current;
    pendingFocus.current = null;
    target?.focus();
  }, [length]);

  return {
    addButtonRef,
    focusNext: (id: string) => {
      pendingFocus.current = id;
    },
  };
}
