import type { PlayerData, PlayerSettings } from '../player/data';

export const MAX_PLAYER_BYTES: number;
export function verifyNoExternalReferences(html: string): void;
export function buildDevPage(
  lessonPath: string,
  settings?: Partial<PlayerSettings>,
  options?: { skipSizeCheck?: boolean },
): Promise<{ html: string; data: PlayerData; bytes: number }>;
