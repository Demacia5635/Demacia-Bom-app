/**
 * The website's toast messages: short notes at the bottom right that don't
 * block the page (instead of the browser's alert()). Shown by <Toasts> in
 * MainLayout. The extension panel has its own (extension/panel/toasts/toastStore.ts).
 */

type ToastKind = "error" | "info" | "success";

interface Toast {
  id: number;
  message: string;
  kind: ToastKind;
  /** A small technical line under the message (an unexpected error's, friendlyError.ts). */
  detail?: string;
  /** Stays until clicked (its details were opened). */
  pinned?: boolean;
}

type Listener = () => void;

const TOAST_MS = 5000;
let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) l();
}

/** Removes a toast (a click on it, or its time ran out). */
export function dismissToast(id: number): void {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

/** Keeps a toast up until it's clicked (e.g. while its error details are read). */
export function pinToast(id: number): void {
  toasts = toasts.map((t) => (t.id === id ? { ...t, pinned: true } : t));
  emit();
}

/** Shows a toast for about 5 seconds (one with a technical line stays 15 s: time to screenshot it). */
export function showToast(message: string, kind: ToastKind = "info", detail?: string): void {
  const id = nextId++;
  toasts = [...toasts, { id, message, kind, ...(detail ? { detail } : {}) }];
  emit();
  setTimeout(() => {
    if (!toasts.find((t) => t.id === id)?.pinned) dismissToast(id);
  }, detail ? 3 * TOAST_MS : TOAST_MS);
}

/** The toasts shown now (a new array whenever they change). */
export const currentToasts = (): Toast[] => toasts;

export function subscribeToasts(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
