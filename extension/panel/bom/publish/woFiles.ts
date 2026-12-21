/**
 * Work-order files on Publish BOM (#40, local/WO_FILES.md).
 *
 * File states (the user's rule, 2026-12-21): nothing is set automatically.
 * After the saves, Publish asks the server which of the parts it just saved
 * have files waiting for a decision ("pending": the part changed, or a newer
 * drawing was exported), and doesn't finish until the user has picked Up to
 * date / Old / Obsolete for each of those parts; the choices then go to the
 * server (the extension's session only). Both calls send this BOM's record
 * ID, so only files in its scope (its work orders, its parts' drawings) are
 * listed and decided.
 *
 * The server calls come in through `WoFilesApi` (Serv's routes:
 * POST /db/part/files/pending and /files/states, woFilesApi.ts).
 */

/** What a part's files are now (the server's names; Old can still be made, Obsolete nothing should be). */
export const FILE_STATES = ["current", "old", "obsolete"] as const;
export type FileState = (typeof FILE_STATES)[number];

/** One file waiting for a decision, as the server lists it (the fields shown). */
export interface PendingFile {
  id: string;
  label?: string;
  name?: string;
}

/** One saved part with files waiting for a decision. */
export interface PendingPartFiles {
  partID: string;
  name: string;
  catalogNumber: string;
  files: PendingFile[];
}

/** The answers, by part ID. */
export type FileStateChoices = Record<string, FileState>;

/** Serv's routes: which saved parts need an answer, and saving the answers (in this BOM's scope). */
export interface WoFilesApi {
  pendingFiles(partIDs: string[], bomID: string): Promise<PendingPartFiles[]>;
  saveFileStates(choices: FileStateChoices, bomID: string): Promise<void>;
}

/** A file as the step shows it: its label, else its Drive name. */
export const fileText = (f: PendingFile): string => f.label || f.name || f.id;

/** Parts still without an answer. */
export function partsLeft(pending: PendingPartFiles[], choices: FileStateChoices): PendingPartFiles[] {
  return pending.filter((p) => !FILE_STATES.includes(choices[p.partID]));
}

/** "Apply to all": every part gets `state` (each can still be changed after). */
export function applyToAll(pending: PendingPartFiles[], state: FileState): FileStateChoices {
  return Object.fromEntries(pending.map((p) => [p.partID, state]));
}

/** Only the answers for the listed parts (nothing else is sent). */
export function choicesToSend(pending: PendingPartFiles[], choices: FileStateChoices): FileStateChoices {
  return Object.fromEntries(pending.filter((p) => FILE_STATES.includes(choices[p.partID])).map((p) => [p.partID, choices[p.partID]]));
}

/** How many files the answers send to Drive's trash (Obsolete; the admin can restore them for 30 days). */
export function filesToTrash(pending: PendingPartFiles[], choices: FileStateChoices): number {
  return pending.filter((p) => choices[p.partID] === "obsolete").reduce((n, p) => n + p.files.length, 0);
}

/** The server's refusal when a part has nothing pending (any more, or not in this BOM): nothing was changed. */
export interface NothingPendingError {
  code: "NOTHING_PENDING";
  partIDs?: string[];
}

export const isNothingPending = (err: unknown): err is NothingPendingError =>
  !!err && typeof err === "object" && (err as { code?: unknown }).code === "NOTHING_PENDING";

/**
 * Saves the answers. When the server refuses them because some part has
 * nothing pending (decided elsewhere meanwhile, or not in this BOM's scope),
 * nothing was changed: the list is read again, without the refused parts,
 * for the user to check and save again (none left: done).
 */
export async function decideFiles(
  api: WoFilesApi,
  pending: PendingPartFiles[],
  choices: FileStateChoices,
  bomID: string
): Promise<{ done: true } | { done: false; pending: PendingPartFiles[] }> {
  try {
    await api.saveFileStates(choicesToSend(pending, choices), bomID);
    return { done: true };
  } catch (err) {
    if (!isNothingPending(err)) throw err;
    const refused = new Set(Array.isArray(err.partIDs) ? err.partIDs : []);
    const fresh = (await api.pendingFiles(pending.map((p) => p.partID), bomID)).filter((p) => !refused.has(p.partID));
    return fresh.length === 0 ? { done: true } : { done: false, pending: fresh };
  }
}
