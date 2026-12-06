import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { useThemeClasses } from "../hooks/useThemeClasses";
import { adminSecretError, enterTabSecret, useAdminAccess, useHasTabSecret } from "./adminUnlock";
import { useSession } from "./auth";
import { GOOGLE_SIGNIN_CLIENT_ID } from "./googleSignIn";
import { SignInButton } from "../layout/AccountButton";
import EnglishOnly from "../components/EnglishOnly";

/**
 * An admin page (the sidebar's ADMIN section): for the admin account (signed
 * in, no secret needed). Anyone else sees why not: signed out, a sign-in card;
 * a member, "Only the admin account can open this page." The backup: a
 * browser unlocked with the admin secret at #/admin opens it too, and when
 * the page's data is admin-only (`needsSecret`, adminFetch), a tab without
 * the secret asks for it first. In English, left to right, in any language.
 */
export default function AdminGate(props: { children: ReactNode; needsSecret?: boolean }) {
  return (
    <EnglishOnly>
      <AdminGateBody {...props} />
    </EnglishOnly>
  );
}

function AdminGateBody({ children, needsSecret = false }: { children: ReactNode; needsSecret?: boolean }) {
  const theme = useThemeClasses();
  const session = useSession();
  const { admin, unlocked } = useAdminAccess();
  const hasSecret = useHasTabSecret();
  if (admin) return <>{children}</>;
  if (!unlocked) {
    return (
      <GateCard>
        {session ? (
          <p className="text-sm">Only the admin account can open this page.</p>
        ) : (
          <>
            <p className="text-sm">Sign in with the admin account to open this page.</p>
            {GOOGLE_SIGNIN_CLIENT_ID && <SignInButton wide />}
          </>
        )}
        <Link to="/admin" className={`inline-block text-xs hover:underline ${theme.textMuted}`}>
          Have the admin secret? Unlock this browser at #/admin ›
        </Link>
      </GateCard>
    );
  }
  if (needsSecret && !hasSecret) return <SecretForm />;
  return <>{children}</>;
}

function GateCard({ children }: { children: ReactNode }) {
  const theme = useThemeClasses();
  return (
    <div className={`min-h-screen p-4 sm:p-6 ${theme.page}`}>
      <div className={`max-w-md mx-auto mt-8 border rounded-xl p-5 sm:p-6 space-y-3 ${theme.cardWithText}`}>
        <h1 className="text-lg font-bold flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-blue-500" aria-hidden="true" />
          Admin page
        </h1>
        {children}
      </div>
    </div>
  );
}

/** This tab has no admin secret yet: checked by the server, then kept for the tab. */
function SecretForm() {
  const theme = useThemeClasses();
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <GateCard>
      <p className={`text-sm ${theme.textLabel}`}>Enter the admin secret to see this page (kept for this tab only).</p>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!secret.trim() || busy) return;
          setBusy(true);
          setError(null);
          try {
            await enterTabSecret(secret.trim());
          } catch (err) {
            setError(adminSecretError(err));
            setBusy(false);
          }
        }}
      >
        <input
          type="password"
          autoComplete="off"
          autoFocus
          aria-label="Admin secret"
          value={secret}
          onChange={(e) => setSecret(e.target.value)}
          disabled={busy}
          className={`w-full border rounded-lg px-3 py-2 text-sm ${theme.input}`}
        />
        {error && <p className="text-sm text-red-500">{error}</p>}
        <button
          type="submit"
          disabled={!secret.trim() || busy}
          className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold"
        >
          {busy ? "Checking…" : "Continue"}
        </button>
      </form>
    </GateCard>
  );
}
