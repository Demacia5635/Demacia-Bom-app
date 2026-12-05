/**
 * Google sign-in windows opened for the hosted panel (Sec's L12): at most one
 * at a time (a second request joins the one already open) and none within
 * `cooldownMs` after one closed, so the website can't keep opening windows.
 */
export class SignInBusyError extends Error {}

export function createSignInGate<T>(open: () => Promise<T>, cooldownMs: number, now: () => number = Date.now) {
  let running: Promise<T> | null = null;
  let lastEnded = -Infinity;
  return function signInOnce(): Promise<T> {
    if (running) return running;
    if (now() - lastEnded < cooldownMs) return Promise.reject(new SignInBusyError("Wait a moment before signing in again"));
    running = open().finally(() => {
      running = null;
      lastEnded = now();
    });
    return running;
  };
}
