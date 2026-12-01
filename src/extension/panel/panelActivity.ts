/**
 * What the panel is in the middle of, for the new-version check
 * (panelUpdate.ts): it reloads itself quietly only when nothing would be
 * interrupted. AssemblyBomPage reports its unpublished edits and busy work.
 */
let unpublishedEdits = 0;
let busy = false;
const listeners = new Set<() => void>();

export function setPanelActivity(activity: { unpublishedEdits: number; busy: boolean }): void {
  unpublishedEdits = activity.unpublishedEdits;
  busy = activity.busy;
  listeners.forEach((l) => l());
}

/** Unpublished edits or busy work (loading, publishing): don't reload by itself. */
export const panelHasWorkInProgress = (): boolean => unpublishedEdits > 0 || busy;

export function onPanelActivity(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
