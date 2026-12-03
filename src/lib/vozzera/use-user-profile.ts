import { useEffect, useState } from "react";

import { getUserProfile } from "@/lib/vozzera/api";
import { withLiveProfile } from "@/lib/vozzera/live-profiles";
import type { LiveProfile } from "@/lib/vozzera/live-profiles";
import type { UserProfile } from "@/lib/vozzera/profile";
import { useLiveProfile } from "@/lib/vozzera/use-live-profile";

type Baseline = { loadedFor: string | null; known: LiveProfile | undefined };

export function useUserProfile(userId: string, open: boolean) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const live = useLiveProfile(userId);
  const loadedFor = open ? userId : null;
  const [baseline, setBaseline] = useState<Baseline>({ loadedFor, known: live });
  if (baseline.loadedFor !== loadedFor) setBaseline({ loadedFor, known: live });
  const changedSinceLoad = baseline.loadedFor === loadedFor && live !== baseline.known;
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    setProfile(null);
    getUserProfile(userId, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setProfile(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [userId, open]);
  if (!profile || !live || !changedSinceLoad) return { profile, error, loading };
  return { profile: withLiveProfile(profile, live), error, loading };
}
