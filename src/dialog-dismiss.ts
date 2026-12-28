import { useRef, type MouseEvent, type PointerEvent } from 'react';

// A backdrop gesture must originate and finish outside the dialog rectangle.
// Padding, scrolling and a drag from the content must not dismiss the dialog.
export function useBackdropDismiss(dismiss: () => void) {
  const pressed = useRef(false);
  const outside = (event: MouseEvent<HTMLDialogElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return event.target === event.currentTarget &&
      (event.clientX < rect.left || event.clientX > rect.right ||
       event.clientY < rect.top || event.clientY > rect.bottom);
  };
  return {
    onPointerDown(event: PointerEvent<HTMLDialogElement>) {
      pressed.current = event.button === 0 && outside(event);
    },
    onPointerCancel() { pressed.current = false; },
    onClick(event: MouseEvent<HTMLDialogElement>) {
      const dismissPressed = pressed.current && outside(event);
      pressed.current = false;
      if (dismissPressed) dismiss();
    },
  };
}
