import { codename } from '../../package.json';

/**
 * Every release is named after a famous album: Late Registration, Graduation, GUTS…
 * The number stays underneath, because the updater compares numbers.
 */
export const RELEASE_NAME: string = codename;

/** The name of a newer release: the heading its notes start with (see tools/release-notes.mjs). */
export function nameFromNotes(notes?: string | null): string | null {
  return notes?.match(/^\s*#{1,6}[ \t]+(\S[^\r\n]{0,39})[ \t]*(?:\r?\n|$)/)?.[1].trim() ?? null;
}

/** "GUTS (0.6.0)", or just the number when a release has no name. */
export function releaseLabel(version: string, notes?: string | null): string {
  const name = nameFromNotes(notes);
  return name ? `${name} (${version})` : version;
}
