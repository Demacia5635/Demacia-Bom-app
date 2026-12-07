/** The signed-in Google user and Sign out, from GoogleSignInGate (BomHeader shows them). null outside the gate. */
import { createContext, useContext } from "react";
import type { GoogleSession } from "../../common/googleSession";

/**
 * The session's user, as the server sends it (the shell keeps it as it is).
 * The team's shared account (Serv, 2026-12-08): `namePending` until a team
 * member types their name, then `actedVia` ("shared account") with that
 * member's `name` and `email`.
 */
export type PanelUser = GoogleSession["user"] & { namePending?: boolean; actedVia?: string };

/** Signed in with the shared account but no member picked yet. */
export const isNamePending = (user: PanelUser | null | undefined): boolean => !!user?.namePending;

export const GoogleUserContext = createContext<{ user: PanelUser; signOut: () => void } | null>(null);
export const useGoogleUser = () => useContext(GoogleUserContext);
