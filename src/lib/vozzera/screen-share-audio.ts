export type RestrictOwnAudioConstraints = MediaTrackSupportedConstraints & {
  restrictOwnAudio?: boolean | undefined;
};

export type RestrictOwnAudioSettings = MediaTrackSettings & {
  restrictOwnAudio?: boolean | undefined;
};

export type DisplaySurfaceSettings = MediaTrackSettings & {
  displaySurface?: string | undefined;
};

export type ScreenShareMediaDevices = {
  getSupportedConstraints?: () => RestrictOwnAudioConstraints;
} | null;

export type ScreenShareAudioTrackLike = {
  getSettings?: () => RestrictOwnAudioSettings;
} | null;

export type ScreenShareVideoTrackLike = {
  getSettings?: () => DisplaySurfaceSettings;
} | null;

export const SCREEN_SHARE_ECHO_DIALOG_WARNING =
  "Compartilhar a tela inteira pode gerar eco da chamada neste navegador. Prefira compartilhar uma aba específica.";

export const SCREEN_SHARE_ECHO_ACTIVE_WARNING =
  "O áudio da chamada pode dar eco neste compartilhamento. Para evitar, compartilhe uma aba específica em vez da tela inteira.";

export function isRestrictOwnAudioSupported(
  mediaDevices: ScreenShareMediaDevices | undefined,
): boolean {
  if (typeof mediaDevices?.getSupportedConstraints !== "function") return false;
  return mediaDevices.getSupportedConstraints().restrictOwnAudio === true;
}

export function isRestrictOwnAudioApplied(
  audioTrack: ScreenShareAudioTrackLike | undefined,
): boolean {
  if (typeof audioTrack?.getSettings !== "function") return false;
  return audioTrack.getSettings().restrictOwnAudio === true;
}

export function shouldShowScreenShareEchoWarning({
  mediaDevices,
  audioTrack,
  videoTrack,
}: {
  mediaDevices: ScreenShareMediaDevices | undefined;
  audioTrack: ScreenShareAudioTrackLike | undefined;
  videoTrack?: ScreenShareVideoTrackLike | undefined;
}): boolean {
  if (!audioTrack) return false;
  if (videoTrack?.getSettings?.().displaySurface === "browser") return false;
  if (isRestrictOwnAudioApplied(audioTrack)) return false;
  if (!isRestrictOwnAudioSupported(mediaDevices)) return true;
  return !isRestrictOwnAudioApplied(audioTrack);
}
