export type VoiceChatPlacement = "main" | "aside" | null;

export type VoiceChatPlacementInputs = {
  isMobile: boolean;
  voiceChatOpen: boolean;
  hasVoiceRoom: boolean;
  stageHasNotice: boolean;
};

export function voiceChatPlacement({
  isMobile,
  voiceChatOpen,
  hasVoiceRoom,
  stageHasNotice,
}: VoiceChatPlacementInputs): VoiceChatPlacement {
  if (!voiceChatOpen) return null;
  if (!hasVoiceRoom) return null;
  if (!isMobile) return "aside";
  if (stageHasNotice) return null;
  return "main";
}
