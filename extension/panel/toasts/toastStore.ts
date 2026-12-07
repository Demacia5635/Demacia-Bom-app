/**
 * The side panel's toast messages (shown by <Toasts> in toast.tsx). Stand-in
 * for Onshape's showMessageBubble, which only exists for iframe extensions.
 */

export interface Toast {
  id: number;
  message: string;
  /** Kept up (its error Details are open): closed by its own button. */
  pinned?: boolean;
}

type Listener = (toasts: Toast[]) => void;

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<Listener>();
const timers = new Map<number, ReturnType<typeof setTimeout>>();
const TOAST_MS = 5000;

function emit() {
  for (const l of listeners) l(toasts);
}

export function showToast(message: string): void {
  const id = nextId++;
  toasts = [...toasts, { id, message }];
  emit();
  timers.set(id, setTimeout(() => dismissToast(id), TOAST_MS));
}

/** Closes a toast now. */
export function dismissToast(id: number): void {
  clearTimeout(timers.get(id));
  timers.delete(id);
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

/** Keeps a toast up (its error Details were opened) until it's closed. */
export function pinToast(id: number): void {
  clearTimeout(timers.get(id));
  timers.delete(id);
  toasts = toasts.map((t) => (t.id === id ? { ...t, pinned: true } : t));
  emit();
}

/** The toasts shown now. */
export const currentToasts = (): Toast[] => toasts;

/** Calls `listener` whenever the toasts change; returns the unsubscribe. */
export function subscribeToasts(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
