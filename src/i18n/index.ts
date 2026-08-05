import type { Locale } from '@/domain/time';

import { en, type Dictionary } from './en';
import { uk } from './uk';

export type { Dictionary } from './en';
export type { Locale } from '@/domain/time';

const DICTIONARIES: Record<Locale, Dictionary> = { en, uk };

export function getDictionary(locale: Locale): Dictionary {
  return DICTIONARIES[locale];
}

/** A room's own name in the reader's locale (§9.1: never English UI over a Ukrainian-only name, or the reverse). */
export function localizedRoomName(
  room: { readonly nameEn: string; readonly nameUk: string },
  locale: Locale,
): string {
  return locale === 'uk' ? room.nameUk : room.nameEn;
}
