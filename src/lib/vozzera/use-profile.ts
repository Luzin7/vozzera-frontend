import { useCallback, useEffect, useRef, useState } from "react";

import {
  API_BASE,
  deleteAvatar,
  getCurrentUser,
  isDisplayNameTaken,
  updateProfile,
  uploadAvatar,
} from "@/lib/vozzera/api";
import { avatarErrorMessage, prepareAvatar } from "@/lib/vozzera/avatar-upload";
import type { ProfileChanges } from "@/lib/vozzera/live-profiles";
import {
  clampProfileField,
  DISPLAY_NAME_TAKEN_MESSAGE,
  profileError,
  type ProfileFields,
} from "@/lib/vozzera/profile";

export type AvatarPhase = "idle" | "preparing" | "uploading" | "removing";

const emptyProfile: ProfileFields = { display_name: "", bio: "", status_text: "" };

type SavedListener = (changes: ProfileChanges) => void;

export function useProfile(open: boolean, onSaved?: SavedListener) {
  const [profile, setProfile] = useState<ProfileFields>(emptyProfile);
  const [avatarURL, setAvatarURL] = useState("");
  const [username, setUsername] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [available, setAvailable] = useState(false);
  const [avatarPhase, setAvatarPhase] = useState<AvatarPhase>("idle");
  const [avatarPreview, setAvatarPreview] = useState("");
  const [avatarProgress, setAvatarProgress] = useState(0);
  const [avatarError, setAvatarError] = useState("");
  const preparedRef = useRef<Blob | null>(null);
  const previewRef = useRef("");
  const [error, setError] = useState("");
  const [displayNameError, setDisplayNameError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setAvailable(false);
    setAvatarPreview("");
    setAvatarProgress(0);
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
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      previewRef.current = "";
      preparedRef.current = null;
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

  const save = useCallback(async () => {
    const invalid = profileError(profile);
    if (invalid) {
      failForm(invalid);
      return;
    }
    setSaving(true);
    setError("");
    setDisplayNameError("");
    setSaved(false);
    try {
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
      setSaving(false);
    }
  }, [profile, failDisplayName, failForm, onSaved]);

  const cancelAvatar = useCallback(() => {
    controllerRef.current?.abort();
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = "";
    preparedRef.current = null;
    setAvatarPreview("");
    setAvatarProgress(0);
    setAvatarError("");
  }, []);

  const changeAvatar = useCallback(
    async (file: File) => {
      cancelAvatar();
      const controller = new AbortController();
      controllerRef.current = controller;
      setAvatarPhase("preparing");
      setSaved(false);
      try {
        const blob = await prepareAvatar(file);
        if (controller.signal.aborted) return;
        preparedRef.current = blob;
        previewRef.current = URL.createObjectURL(blob);
        setAvatarPreview(previewRef.current);
      } catch (cause) {
        if (!controller.signal.aborted) failAvatar(avatarErrorMessage(cause));
      } finally {
        if (controllerRef.current === controller) {
          controllerRef.current = null;
          setAvatarPhase("idle");
        }
      }
    },
    [cancelAvatar, failAvatar],
  );

  const saveAvatar = useCallback(async () => {
    const blob = preparedRef.current;
    if (!blob) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    setAvatarPhase("uploading");
    setAvatarProgress(0);
    setAvatarError("");
    setSaved(false);
    try {
      const result = await uploadAvatar(blob, controller.signal, setAvatarProgress);
      if (controller.signal.aborted) return;
      setAvatarURL(result.avatar_url);
      cancelAvatar();
      onSaved?.({ avatarURL: result.avatar_url });
    } catch (cause) {
      if (!controller.signal.aborted) failAvatar(avatarErrorMessage(cause));
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setAvatarPhase("idle");
      }
    }
  }, [cancelAvatar, failAvatar, onSaved]);

  const removeAvatar = useCallback(async () => {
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
  }, [failAvatar, onSaved]);

  return {
    profile,
    avatarURL: avatarURL ? `${API_BASE}${avatarURL}` : "",
    username,
    loading,
    available,
    saving,
    avatarPhase,
    avatarBusy: avatarPhase !== "idle",
    avatarCancelable: avatarPhase === "preparing" || avatarPhase === "uploading",
    avatarPreview,
    avatarProgress,
    avatarError,
    error,
    displayNameError,
    saved,
    change,
    save,
    reload,
    changeAvatar,
    saveAvatar,
    removeAvatar,
    cancelAvatar,
  };
}
