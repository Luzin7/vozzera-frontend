import * as React from "react";
import type { DialogContentProps } from "@radix-ui/react-dialog";

type PointerDownOutsideHandler = NonNullable<DialogContentProps["onPointerDownOutside"]>;

function assignRef<T>(ref: React.ForwardedRef<T>, node: T | null) {
  if (typeof ref === "function") {
    ref(node);
    return;
  }
  if (ref) ref.current = node;
}

export function useClosingPointerGuard<T extends HTMLElement>(
  forwardedRef: React.ForwardedRef<T>,
  onPointerDownOutside?: PointerDownOutsideHandler,
) {
  const layerRef = React.useRef<T | null>(null);
  const wasClosingOnPointerDownRef = React.useRef(false);

  React.useEffect(() => {
    const recordLayerState = () => {
      wasClosingOnPointerDownRef.current =
        layerRef.current?.getAttribute("data-state") === "closed";
    };
    document.addEventListener("pointerdown", recordLayerState, true);
    return () => document.removeEventListener("pointerdown", recordLayerState, true);
  }, []);

  const ref = React.useCallback(
    (node: T | null) => {
      layerRef.current = node;
      assignRef(forwardedRef, node);
    },
    [forwardedRef],
  );

  const handlePointerDownOutside: PointerDownOutsideHandler = (event) => {
    onPointerDownOutside?.(event);
    if (wasClosingOnPointerDownRef.current) event.preventDefault();
  };

  return { ref, onPointerDownOutside: handlePointerDownOutside };
}
