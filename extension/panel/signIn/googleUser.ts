/** The signed-in Google user and Sign out, from GoogleSignInGate (BomHeader shows them). null outside the gate. */
import { createContext, useContext } from "react";
import type { GoogleSession } from "../../common/googleSession";

export const GoogleUserContext = createContext<{ user: GoogleSession["user"]; signOut: () => void } | null>(null);
export const useGoogleUser = () => useContext(GoogleUserContext);
