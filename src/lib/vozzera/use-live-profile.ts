import { createContext, createElement, useContext } from "react";
import type { ReactNode } from "react";

import type { LiveProfile, LiveProfiles } from "@/lib/vozzera/live-profiles";

const NO_PROFILES: LiveProfiles = {};

const LiveProfilesContext = createContext<LiveProfiles>(NO_PROFILES);

type ProviderProps = { profiles: LiveProfiles; children?: ReactNode };

export function LiveProfilesProvider({ profiles, children }: Readonly<ProviderProps>) {
  return createElement(LiveProfilesContext.Provider, { value: profiles }, children);
}

export function useLiveProfile(userId: string): LiveProfile | undefined {
  return useContext(LiveProfilesContext)[userId];
}
