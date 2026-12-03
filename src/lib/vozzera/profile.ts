export type ProfileFields = {
  display_name: string;
  bio: string;
  status_text: string;
};

export const PROFILE_LIMITS = { displayName: 32, bio: 160, statusText: 60 } as const;

export function characterCount(value: string): number {
  return Array.from(value).length;
}

const FIELD_LIMITS: Record<keyof ProfileFields, number> = {
  display_name: PROFILE_LIMITS.displayName,
  bio: PROFILE_LIMITS.bio,
  status_text: PROFILE_LIMITS.statusText,
};

export type LimitState = "within" | "full" | "over";

export function limitState(value: string, limit: number): LimitState {
  const count = characterCount(value);
  if (count > limit) return "over";
  if (count === limit) return "full";
  return "within";
}

export function clampCharacters(value: string, limit: number): string {
  const characters = Array.from(value);
  if (characters.length <= limit) return value;
  return characters.slice(0, limit).join("");
}

export function clampProfileField(field: keyof ProfileFields, value: string): string {
  return clampCharacters(value, FIELD_LIMITS[field]);
}

export const DISPLAY_NAME_TAKEN_MESSAGE = "Esse nome pertence a outra pessoa. Escolha outro.";

export function profileError(profile: ProfileFields): string | null {
  if (characterCount(profile.display_name.trim()) > PROFILE_LIMITS.displayName)
    return "O nome de exibição deve ter até 32 caracteres.";
  if (characterCount(profile.bio) > PROFILE_LIMITS.bio)
    return "O Sobre mim deve ter até 160 caracteres.";
  if (characterCount(profile.status_text.trim()) > PROFILE_LIMITS.statusText)
    return "O status deve ter até 60 caracteres.";
  return null;
}

export function squareCrop(width: number, height: number) {
  const size = Math.min(width, height);
  return { x: (width - size) / 2, y: (height - size) / 2, size };
}

export type UserProfile = ProfileFields & {
  id: string;
  username: string;
  avatar_url: string;
};
