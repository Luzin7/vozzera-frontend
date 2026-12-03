import * as React from "react";
import { createPortal } from "react-dom";

const subscribeToBody = () => () => undefined;

const getBody = () => document.body;

const getServerBody = () => null;

const LayerPortal = ({ children }: { children: React.ReactNode }) => {
  const body = React.useSyncExternalStore(subscribeToBody, getBody, getServerBody);
  if (!body) return null;
  return createPortal(children, body);
};

export { LayerPortal };
