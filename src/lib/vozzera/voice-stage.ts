import type { ConnectionState, VoiceStatus } from "@/lib/vozzera/useVoice";

export type StageMode = "shares" | "joining" | "join-failed" | "exit-notice" | "tiles";

export type StageInputs = {
  status: VoiceStatus;
  hasScreenShares: boolean;
  hasExitNotice: boolean;
  hasJoinFailure: boolean;
};

export type CallLinkInputs = {
  status: VoiceStatus;
  connectionState: ConnectionState;
};

export type CallViewReconnectInputs = CallLinkInputs & {
  callViewVisible: boolean;
};

const WIDE_GRID_FROM = 5;
const ORPHAN_TILE_COUNT = 3;
const ORPHAN_TILE_CLASS = "col-span-2 w-[calc(50%-0.375rem)] justify-self-center";

export function stageModeFor(inputs: StageInputs): StageMode {
  if (inputs.hasScreenShares) return "shares";
  if (inputs.status === "connecting") return "joining";
  if (inputs.status !== "idle") return "tiles";
  if (inputs.hasJoinFailure) return "join-failed";
  if (inputs.hasExitNotice) return "exit-notice";
  return "tiles";
}

export function callIsReconnecting(inputs: CallLinkInputs): boolean {
  if (inputs.connectionState !== "reconnecting") return false;
  return inputs.status === "connected" || inputs.status === "away";
}

export function callViewReportsReconnect(inputs: CallViewReconnectInputs): boolean {
  if (!inputs.callViewVisible) return false;
  return callIsReconnecting(inputs);
}

export function callHeadcountTextFor(tiles: readonly { isLocal: boolean }[]): string | null {
  if (tiles.length === 0) return null;
  if (tiles.length === 1 && tiles[0]?.isLocal) return "Só você na chamada";
  if (tiles.length === 1) return "1 pessoa na chamada";
  return `${tiles.length} pessoas na chamada`;
}

export function isWideStageGrid(participantCount: number): boolean {
  return participantCount >= WIDE_GRID_FROM;
}

export function stageGridClassFor(participantCount: number): string {
  if (isWideStageGrid(participantCount)) return "max-w-4xl grid-cols-2 lg:max-w-6xl lg:grid-cols-3";
  if (participantCount > 1) return "max-w-4xl grid-cols-2";
  return "max-w-2xl grid-cols-1";
}

export function stageTileClassFor(participantCount: number, index: number): string {
  if (participantCount !== ORPHAN_TILE_COUNT) return "";
  if (index !== participantCount - 1) return "";
  return ORPHAN_TILE_CLASS;
}
