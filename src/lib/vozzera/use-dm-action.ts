import { createContext, useContext } from "react";

export type DMActionValue = {
  currentUserId: string | null;
  onOpenDM: (userId: string) => void;
};

const DMActionContext = createContext<DMActionValue | null>(null);

export const DMActionProvider = DMActionContext.Provider;

export function useDMAction(): DMActionValue | null {
  return useContext(DMActionContext);
}
