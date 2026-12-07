import { errorLine } from "../util/errorToast";
import { useEffect, useRef, useState } from "react";
import { LogOut, ShieldCheck, Users } from "lucide-react";
import { useThemeSync } from "../hooks/useThemeSync";
import { isAdmin, isSharedAccount, signInWithGoogleCredential, signOut, useSession } from "../auth/auth";
import { openSwitchPrompt } from "../auth/sharedAccount";
import { strings as authStrings } from "../auth/auth.strings";
import { GOOGLE_SIGNIN_CLIENT_ID, renderGoogleButton } from "../auth/googleSignIn";
import { fillInNodes } from "../components/fillInNodes";
import { strings } from "./layout.strings";

/** Under Tailwind's `sm`: Google's button shrinks to its icon. */
const NARROW = "(max-width: 639px)";

/**
 * The top bar's account control: Google's "Sign in with Google" button when
 * signed out (with a note when the account isn't on the team list), the
 * signed-in person's picture and first name otherwise, opening a menu with
 * their email and "Sign out".
 */
export default function AccountButton() {
  const session = useSession();
  if (!GOOGLE_SIGNIN_CLIENT_ID) return null; // a build without sign-in set up
  return session ? <AccountMenu /> : <SignInButton />;
}

/** "Sign in with Google" (Google's own button), for the top bar and the sign-in cards. */
export function SignInButton({ wide = false }: { wide?: boolean }) {
  const t = strings.useT();
  const { isLight } = useThemeSync();
  const holder = useRef<HTMLDivElement>(null);
  const [note, setNote] = useState<{ kind: "not-allowed"; email: string } | { kind: "error"; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [compact, setCompact] = useState(() => !wide && !!window.matchMedia?.(NARROW).matches);
  const [redraws, setRedraws] = useState(0);

  useEffect(() => {
    if (wide) return;
    const q = window.matchMedia?.(NARROW);
    if (!q) return;
    const onChange = () => setCompact(q.matches);
    q.addEventListener("change", onChange);
    return () => q.removeEventListener("change", onChange);
  }, [wide]);

  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    renderGoogleButton(
      el,
      async (credential) => {
        setBusy(true);
        setNote(null);
        const result = await signInWithGoogleCredential(credential);
        setBusy(false);
        if (result.ok === true) return;
        if (result.reason === "name-required") return; // the name prompt is open (SharedNamePrompt)
        if (result.reason === "not-allowed") setNote({ kind: "not-allowed", email: result.email });
        else setNote({ kind: "error", message: result.message });
      },
      { compact, dark: !isLight },
    ).catch((err) => setNote({ kind: "error", message: errorLine(err, "Showing the Google sign-in") }));
  }, [compact, isLight, redraws]);

  return (
    <div className="relative">
      <div ref={holder} className={busy ? "opacity-50 pointer-events-none" : ""} aria-busy={busy} />
      {note && (
        <div
          role="alert"
          className={`absolute ${wide ? "start-0" : "end-0"} top-full mt-2 w-64 rounded-lg border p-3 text-xs shadow-xl z-50 ${
            isLight ? "bg-white border-zinc-200 text-zinc-800" : "bg-gray-900 border-gray-700 text-gray-100"
          }`}
        >
          {note.kind === "not-allowed" ? (
            <>
              <p className="text-red-500 font-semibold break-words">{fillInNodes(t("notOnTeamList"), { email: <bdi dir="ltr">{note.email}</bdi> })}</p>
              <button
                type="button"
                onClick={() => {
                  setNote(null);
                  signOut(); // forget Google's pick, so its chooser asks again
                  setRedraws((n) => n + 1);
                }}
                className="mt-2 font-semibold text-blue-500 hover:underline"
              >
                {t("useAnotherAccount")}
              </button>
            </>
          ) : (
            <>
              <p className="text-red-500 break-words">{t("couldNotSignIn", { message: note.message })}</p>
              <button type="button" onClick={() => setNote(null)} className="mt-2 font-semibold text-blue-500 hover:underline">
                {t("close")}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function AccountMenu() {
  const t = strings.useT();
  const session = useSession();
  const { isLight } = useThemeSync();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!session) return null;
  const { user } = session;
  // The team list's name ("Noa Levi" → "Noa"); the email's name part if there's none.
  const firstName = user.name.trim().split(/\s+/)[0] || user.email.split("@")[0];
  const initial = (user.name || user.email).trim().charAt(0).toUpperCase();
  const hover = isLight ? "hover:bg-zinc-100" : "hover:bg-gray-800";
  // Signed in with the team's shared Google account, acting as this member.
  const shared = isSharedAccount(session);
  const a = authStrings.t;

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={shared ? a("sharedHello", { name: user.name }) : `${user.name} (${user.email})`}
        // Its text is a person's name: the Details trail gets this instead.
        data-trail-label="Account menu"
        className={`flex items-center gap-2 rounded-full ps-0.5 pe-0.5 sm:pe-2.5 py-0.5 transition-colors ${hover}`}
      >
        {user.picture ? (
          <img src={user.picture} alt="" referrerPolicy="no-referrer" className="w-7 h-7 rounded-full object-cover" />
        ) : (
          <span className="w-7 h-7 rounded-full bg-blue-600 text-white text-sm font-bold flex items-center justify-center">{initial}</span>
        )}
        {/* "Hello, Noa"; phones keep just the picture. */}
        <span className={`hidden sm:inline text-sm font-medium truncate ${shared ? "max-w-[18rem]" : "max-w-[12rem]"}`}>
          {fillInNodes(shared ? a("sharedHello") : t("hello"), { name: <bdi>{firstName}</bdi> })}
        </span>
      </button>
      {open && (
        <div
          role="menu"
          className={`absolute end-0 top-full mt-2 w-60 rounded-lg border p-1 shadow-xl z-50 ${
            isLight ? "bg-white border-zinc-200 text-zinc-900" : "bg-gray-900 border-gray-700 text-gray-100"
          }`}
        >
          <div className="px-3 py-2">
            <div className="text-sm font-semibold truncate"><bdi>{user.name}</bdi></div>
            <div className={`text-xs truncate ${isLight ? "text-zinc-500" : "text-gray-400"}`}><bdi dir="ltr">{user.email}</bdi></div>
            {shared && <div className="mt-1 text-xs font-semibold text-amber-500">{a("sharedBadge")}</div>}
            {isAdmin(session) && (
              <div className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-blue-500">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" /> {t("admin")}
              </div>
            )}
          </div>
          {shared && (
            <button
              type="button"
              role="menuitem"
              data-trail-label="Switch person"
              onClick={() => {
                setOpen(false);
                openSwitchPrompt();
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-start ${hover}`}
            >
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>
                {fillInNodes(a("sharedNotYou"), { name: <bdi>{firstName}</bdi> })} <span className="font-semibold">{a("sharedSwitch")}</span>
              </span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              signOut();
            }}
            className={`w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-start ${hover}`}
          >
            <LogOut className="w-4 h-4" aria-hidden="true" /> {t("signOut")}
          </button>
        </div>
      )}
    </div>
  );
}
