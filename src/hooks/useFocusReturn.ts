import { useRef } from 'react';

/**
 * Sends focus back to whatever opened a dialog. Radix does this only for its own trigger
 * component, and dialogs here are opened from the address. If the opener is gone, focus goes to
 * the page content instead of being lost.
 */
export function useFocusReturn() {
  const opener = useRef<Element | null>(null);
  return {
    onOpenAutoFocus: () => {
      opener.current = document.activeElement;
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      const usable = opener.current instanceof HTMLElement && opener.current.isConnected && opener.current !== document.body;
      const target = usable ? opener.current : document.getElementById('main-content');
      if (target instanceof HTMLElement) target.focus({ preventScroll: true });
    },
  };
}
