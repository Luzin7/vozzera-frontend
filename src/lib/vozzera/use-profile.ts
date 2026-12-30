import { useCallback, useEffect, useRef, useState } from "react";

import {
  API_BASE,
  deleteAvatar,
  getCurrentUser,
  isDisplayNameTaken,
  updateProfile,
  uploadAvatar,
} from "@/lib/vozzera/api";
import { avatarErrorMessage, avatarFileError, prepareAvatar } from "@/lib/vozzera/avatar-upload";
import type { ProfileChanges } from "@/lib/vozzera/live-profiles";
import {
  clampProfileField,
  DISPLAY_NAME_TAKEN_MESSAGE,
  profileError,
  type ProfileFields,
} from "@/lib/vozzera/profile";

export type AvatarPhase = "idle" | "removing";

const emptyProfile: ProfileFields = { display_name: "", bio: "", status_text: "" };

type SavedListener = (changes: ProfileChanges) => void;

type PendingAvatar = { promise: Promise<Blob | null> };

export function useProfile(open: boolean, onSaved?: SavedListener) {
  const [profile, setProfile] = useState<ProfileFields>(emptyProfile);
  const [avatarURL, setAvatarURL] = useState("");
  const [username, setUsername] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [available, setAvailable] = useState(false);
  const [avatarPhase, setAvatarPhase] = useState<AvatarPhase>("idle");
  const [avatarPreview, setAvatarPreview] = useState("");
  const [avatarError, setAvatarError] = useState("");
  const [error, setError] = useState("");
  const [displayNameError, setDisplayNameError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const preparedRef = useRef<Blob | null>(null);
  const previewRef = useRef("");
  const pendingRef = useRef<PendingAvatar | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const savingRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setAvailable(false);
    setAvatarPreview("");
    setAvatarError("");
    setError("");
    setDisplayNameError("");
    setSaved(false);
    getCurrentUser()
      .then((user) => {
        if (!active) return;
        setAvailable(true);
        setUsername(user.username);
        setProfile({
          display_name: user.display_name ?? "",
          bio: user.bio ?? "",
          status_text: user.status_text ?? "",
        });
        setAvatarURL(user.avatar_url ?? "");
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError("Não foi possível carregar o perfil.");
        setLoading(false);
      });
    return () => {
      active = false;
      controllerRef.current?.abort();
      controllerRef.current = null;
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      previewRef.current = "";
      preparedRef.current = null;
      pendingRef.current = null;
    };
  }, [open, loadAttempt]);

  const reload = useCallback(() => setLoadAttempt((attempt) => attempt + 1), []);

  const failForm = useCallback((message: string) => {
    setError(message);
    setSaved(false);
  }, []);

  const failAvatar = useCallback((message: string) => {
    setAvatarError(message);
    setSaved(false);
  }, []);

  const failDisplayName = useCallback((message: string) => {
    setDisplayNameError(message);
    setSaved(false);
  }, []);

  const change = useCallback((field: keyof ProfileFields, value: string) => {
    setProfile((previous) => ({ ...previous, [field]: clampProfileField(field, value) }));
    setError("");
    setSaved(false);
    if (field === "display_name") setDisplayNameError("");
  }, []);

  const discardPreview = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    pendingRef.current = null;
    preparedRef.current = null;
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = "";
    setAvatarPreview("");
  }, []);

  const persistAvatar = useCallback(
    async (blob: Blob): Promise<boolean> => {
      const controller = new AbortController();
      controllerRef.current = controller;
      try {
        const result = await uploadAvatar(blob, controller.signal, () => undefined);
        if (controller.signal.aborted) return false;
        setAvatarURL(result.avatar_url);
        discardPreview();
        onSaved?.({ avatarURL: result.avatar_url });
        return true;
      } catch (cause) {
        if (controller.signal.aborted) return false;
        failAvatar(avatarErrorMessage(cause));
        return false;
      } finally {
        if (controllerRef.current === controller) controllerRef.current = null;
      }
    },
    [discardPreview, failAvatar, onSaved],
  );

  const save = useCallback(async () => {
    if (savingRef.current) return;
    const invalid = profileError(profile);
    if (invalid) {
      failForm(invalid);
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError("");
    setDisplayNameError("");
    setAvatarError("");
    setSaved(false);
    try {
      const pending = pendingRef.current;
      if (pending) {
        const prepared = await pending.promise;
        if (!prepared) return;
      }
      const blob = preparedRef.current;
      if (blob && !(await persistAvatar(blob))) return;
      const result = await updateProfile(profile);
      setProfile({
        display_name: result.display_name,
        bio: result.bio,
        status_text: result.status_text,
      });
      setSaved(true);
      onSaved?.({
        displayName: result.display_name,
        statusText: result.status_text,
        bio: result.bio,
      });
    } catch (cause) {
      if (isDisplayNameTaken(cause)) {
        failDisplayName(DISPLAY_NAME_TAKEN_MESSAGE);
        return;
      }
      failForm("Não foi possível salvar o perfil. Tente de novo.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [profile, persistAvatar, failDisplayName, failForm, onSaved]);

  const cancelAvatar = useCallback(() => {
    discardPreview();
    setAvatarError("");
  }, [discardPreview]);

  const changeAvatar = useCallback(
    async (file: File) => {
      discardPreview();
      setSaved(false);
      setAvatarError("");
      const invalid = avatarFileError(file);
      if (invalid) {
        failAvatar(invalid.message);
        return;
      }
      const controller = new AbortController();
      controllerRef.current = controller;
      const localUrl = URL.createObjectURL(file);
      previewRef.current = localUrl;
      setAvatarPreview(localUrl);
      const promise = prepareAvatar(file)
        .then((blob) => {
          if (controllerRef.current !== controller || controller.signal.aborted) return null;
          preparedRef.current = blob;
          return blob;
        })
        .catch((cause) => {
          if (controllerRef.current !== controller || controller.signal.aborted) return null;
          discardPreview();
          failAvatar(avatarErrorMessage(cause));
          return null;
        })
        .finally(() => {
          if (controllerRef.current === controller) {
            controllerRef.current = null;
            pendingRef.current = null;
          }
        });
      pendingRef.current = { promise };
      await promise;
    },
    [discardPreview, failAvatar],
  );

  const removeAvatar = useCallback(async () => {
    discardPreview();
    setAvatarPhase("removing");
    setAvatarError("");
    setSaved(false);
    try {
      await deleteAvatar();
      setAvatarURL("");
      onSaved?.({ avatarURL: "" });
    } catch {
      failAvatar("Não foi possível remover a foto. Tente de novo.");
    } finally {
      setAvatarPhase("idle");
    }
  }, [discardPreview, failAvatar, onSaved]);

  return {
    profile,
    avatarURL: avatarURL ? `${API_BASE}${avatarURL}` : "",
    username,
    loading,
    available,
    saving,
    avatarPhase,
    avatarPreview,
    avatarError,
    error,
    displayNameError,
    saved,
    change,
    save,
    reload,
    changeAvatar,
    removeAvatar,
    cancelAvatar,
  };
}
