/**
 * The extension's shared-account picks (models/SharedPick.ts): who was picked
 * on a Google sign-in of the shared account, so POST /auth/refresh with any
 * token of that sign-in gives that member's session. Lost (a database
 * problem, or MongoDB removed it): refresh falls back to the name-pending
 * session and the panel asks for the name again.
 */
import { isConnected } from "../../db/connection";
import SharedPick from "../../models/SharedPick";
import { SHARED_SESSION_MS } from "./sharedAccount";
import type { SharedSignIn } from "./session";

/** Stores the pick for this sign-in (replacing an earlier one). False when it couldn't be saved. */
export async function savePick(signIn: SharedSignIn, member: { email: string; name: string }): Promise<boolean> {
    if (!isConnected()) return false;
    try {
        await SharedPick.updateOne(
            { _id: signIn.sid },
            { $set: { sub: signIn.sub, authAt: signIn.authAt, email: member.email, name: member.name, at: new Date(), expireAt: new Date(signIn.authAt + SHARED_SESSION_MS) } },
            { upsert: true },
        );
        return true;
    } catch (err) {
        console.error("[shared pick] not saved:", (err as Error).message);
        return false;
    }
}

/** The member picked on this sign-in, or null (none, another account's or sign-in's record, or the database can't be read). */
export async function pickOf(signIn: SharedSignIn): Promise<{ email: string; name: string } | null> {
    if (!isConnected()) return null;
    try {
        const pick: Record<string, unknown> | null = await SharedPick.findOne({ _id: signIn.sid }).lean();
        if (!pick || pick.sub !== signIn.sub || pick.authAt !== signIn.authAt) return null;
        if (typeof pick.email !== "string" || typeof pick.name !== "string") return null;
        return { email: pick.email, name: pick.name };
    } catch (err) {
        console.error("[shared pick] not read:", (err as Error).message);
        return null;
    }
}
