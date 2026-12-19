import { DEFAULT_KIT, kitById, kitTracks } from "../audio/kits";
import type { Pattern } from "./pattern";

export function createKitPattern(kitId: string): Pattern {
  const kit = kitById(kitId);
  return { kit: kit.id, tracks: kitTracks(kit) };
}

export function createDefaultPattern(): Pattern {
  return createKitPattern(DEFAULT_KIT.id);
}
