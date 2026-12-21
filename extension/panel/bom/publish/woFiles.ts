/**
 * Work-order files on Publish BOM (#40, local/WO_FILES.md).
 *
 * File states (the user's rule, 2026-12-21): nothing is set automatically.
 * After the saves, Publish asks the server which of the parts it just saved
 * have work-order files or a drawing ("pending files"), and doesn't finish
 * until the user has picked Up to date / Old / Obsolete for each part; the
 * choices then go to the server (the extension's session only).
 *
 * The server calls come in through `WoFilesApi` (Serv's routes), so the step
 * and its rules don't depend on their exact shape.
 */

/** What a part's files are now (the user's meanings: Old can still be made; Obsolete, nothing should be). */
export const FILE_STATES = ["upToDate", "old", "obsolete"] as const;
export type FileState = (typeof FILE_STATES)[number];

/** One changed part with work-order files or a drawing. */
export interface PendingPartFiles {
  partId: string;
  name: string;
  catalogNumber: string;
  /** The files' names, as shown. */
  files: string[];
}

/** The answers, by part ID. */
export type FileStateChoices = Record<string, FileState>;

/** Serv's routes: which saved parts need an answer, and saving the answers. */
export interface WoFilesApi {
  pendingFiles(partIds: string[]): Promise<PendingPartFiles[]>;
  saveFileStates(choices: FileStateChoices): Promise<void>;
}

/** Parts still without an answer. */
export function partsLeft(pending: PendingPartFiles[], choices: FileStateChoices): PendingPartFiles[] {
  return pending.filter((p) => !FILE_STATES.includes(choices[p.partId]));
}

/** "Apply to all": every part gets `state` (each can still be changed after). */
export function applyToAll(pending: PendingPartFiles[], state: FileState): FileStateChoices {
  return Object.fromEntries(pending.map((p) => [p.partId, state]));
}

/** Only the answers for these parts (nothing else is sent). */
export function choicesToSend(pending: PendingPartFiles[], choices: FileStateChoices): FileStateChoices {
  return Object.fromEntries(pending.filter((p) => FILE_STATES.includes(choices[p.partId])).map((p) => [p.partId, choices[p.partId]]));
}
