/**
 * Google Identity Services for the "Sign in with Google" button: Google's
 * script (https://accounts.google.com/gsi/client, loaded once, when the
 * button first shows; no npm package) and its button. No One Tap popup.
 * The client ID (VITE_GOOGLE_SIGNIN_CLIENT_ID) isn't secret; its allowed
 * origins are the GitHub Pages site and http://localhost:5173.
 */

interface GoogleCredentialResponse {
  credential: string;
}

interface GoogleAccountsId {
  initialize(options: { client_id: string; callback: (r: GoogleCredentialResponse) => void; auto_select?: boolean; cancel_on_tap_outside?: boolean; ux_mode?: "popup" | "redirect" }): void;
  renderButton(parent: HTMLElement, options: Record<string, unknown>): void;
  disableAutoSelect(): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleAccountsId } };
  }
}

export const GOOGLE_SIGNIN_CLIENT_ID: string = import.meta.env.VITE_GOOGLE_SIGNIN_CLIENT_ID ?? "";

const SCRIPT_URL = "https://accounts.google.com/gsi/client";
let loading: Promise<GoogleAccountsId> | null = null;

/** Google's script, loaded once. */
export function loadGoogleIdentity(): Promise<GoogleAccountsId> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  if (!loading) {
    loading = new Promise<GoogleAccountsId>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SCRIPT_URL;
      script.async = true;
      script.defer = true;
      script.onload = () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error("Google sign-in didn't load")));
      script.onerror = () => {
        loading = null; // try again next time
        reject(new Error("Couldn't load Google sign-in (offline, or blocked by the browser)"));
      };
      document.head.appendChild(script);
    });
  }
  return loading;
}

/** The latest button's handler: Google's `initialize` takes one callback for the page. */
let onCredential: ((credential: string) => void) | null = null;
let initializedFor: string | null = null;

/**
 * Draws Google's "Sign in with Google" button in `parent`; `handler` gets the
 * ID token after the visitor picks an account.
 */
export async function renderGoogleButton(parent: HTMLElement, handler: (credential: string) => void, options: { compact?: boolean; dark?: boolean } = {}): Promise<void> {
  if (!GOOGLE_SIGNIN_CLIENT_ID) throw new Error("Google sign-in isn't set up for this build (VITE_GOOGLE_SIGNIN_CLIENT_ID).");
  const id = await loadGoogleIdentity();
  onCredential = handler;
  if (initializedFor !== GOOGLE_SIGNIN_CLIENT_ID) {
    id.initialize({
      client_id: GOOGLE_SIGNIN_CLIENT_ID,
      callback: (r) => onCredential?.(r.credential),
      auto_select: false,
      cancel_on_tap_outside: true,
      ux_mode: "popup",
    });
    initializedFor = GOOGLE_SIGNIN_CLIENT_ID;
  }
  parent.replaceChildren();
  id.renderButton(parent, {
    type: options.compact ? "icon" : "standard",
    theme: options.dark ? "filled_black" : "outline",
    size: "medium",
    text: "signin_with",
    shape: "pill",
    logo_alignment: "left",
  });
}
