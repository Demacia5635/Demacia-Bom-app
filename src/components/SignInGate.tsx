import type { ReactNode } from "react";
import { LogIn } from "lucide-react";
import { useThemeClasses } from "../util/misc/useThemeClasses";
import { useSession } from "../util/auth";
import { GOOGLE_SIGNIN_CLIENT_ID } from "../util/googleSignIn";
import { SignInButton } from "./AccountButton";

/**
 * A page for signed-in team members only (work orders, data health): signed
 * out, a card with "Sign in with Google" takes its place, and the page opens
 * as soon as the visitor signs in (the address stays the same).
 */
export default function SignInGate({ children, what = "this page" }: { children: ReactNode; what?: string }) {
  const session = useSession();
  if (session) return <>{children}</>;
  return <SignInCard message={`Sign in with your team Google account to see ${what}.`} />;
}

export function SignInCard({ message, showButton = true }: { message: string; showButton?: boolean }) {
  const theme = useThemeClasses();
  return (
    <div className={`min-h-screen p-4 sm:p-6 ${theme.page}`}>
      <div className={`max-w-md mx-auto mt-8 border rounded-xl p-5 sm:p-6 space-y-4 ${theme.cardWithText}`}>
        <h1 className="text-lg font-bold flex items-center gap-2">
          <LogIn className="w-5 h-5 text-blue-500" aria-hidden="true" />
          Team members only
        </h1>
        <p className="text-sm">{message}</p>
        {showButton && (GOOGLE_SIGNIN_CLIENT_ID ? <SignInButton wide /> : <p className={`text-xs ${theme.textMuted}`}>Sign-in isn&apos;t set up for this build.</p>)}
      </div>
    </div>
  );
}
