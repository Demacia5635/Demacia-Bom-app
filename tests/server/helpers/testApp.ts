/**
 * Shared setup for the server's tests.
 *
 * serverMongoose: the mongoose the server itself loads. A machine that ran
 * `npm install` in server/ has a second copy in server/node_modules, and a
 * test under tests/ would otherwise get the root copy, so stubbing its
 * connection (readyState) wouldn't reach the app. (Render installs the root
 * only, so it has one copy.)
 */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import type mongooseType from "mongoose";

const requireFromServer = createRequire(new URL("../../../server/app.ts", import.meta.url));

export async function serverMongoose(): Promise<typeof mongooseType> {
    const entry = pathToFileURL(requireFromServer.resolve("mongoose")).href;
    return (await import(/* @vite-ignore */ entry)).default;
}
