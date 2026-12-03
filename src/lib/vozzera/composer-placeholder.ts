export function composerPlaceholder({
  roomName,
  disabled,
}: Readonly<{ roomName: string; disabled: boolean }>): string {
  if (disabled) return "Conexão perdida...";

  return `Conversar em #${roomName}`;
}
