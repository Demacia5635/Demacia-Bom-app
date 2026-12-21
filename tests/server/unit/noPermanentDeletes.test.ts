/**
 * Security review D2: Drive files go to the trash (files.update trashed:true),
 * never files.delete or emptyTrash, anywhere in the server.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function sources(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return name === "node_modules" ? [] : sources(path);
        return /\.(ts|js|mjs|cjs)$/.test(name) ? [path] : [];
    });
}

describe("no permanent Drive deletes", () => {
    it("the server never calls files.delete or emptyTrash", () => {
        const all = sources(join(__dirname, "../../../server"));
        expect(all.length).toBeGreaterThan(50);
        expect(all.filter((file) => /files\s*\.\s*delete\s*\(|emptyTrash/.test(readFileSync(file, "utf8")))).toEqual([]);
    });
});
