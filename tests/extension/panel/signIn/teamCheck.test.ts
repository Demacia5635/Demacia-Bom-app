import { beforeEach, describe, expect, it, vi } from "vitest";

const onshapeJson = vi.fn();
vi.mock("../../../../extension/panel/onshape/onshapeDirect", () => ({ onshapeJson: (path: string) => onshapeJson(path) }));

const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});

const { DEMACIA_TEAM_ID, isDemaciaTeamMember, memberRemembered, nextPath } = await import("../../../../extension/panel/signIn/teamCheck");

describe("the Onshape-team check", () => {
  beforeEach(() => {
    onshapeJson.mockReset();
    store.clear();
  });

  it("lets in a member of Demacia's team, and remembers it for a day for that user", async () => {
    onshapeJson.mockResolvedValue({ items: [{ id: "other" }, { id: DEMACIA_TEAM_ID }] });
    expect(await isDemaciaTeamMember("u1")).toBe(true);
    expect(onshapeJson).toHaveBeenCalledWith("/teams?limit=100");
    // Remembered: no Onshape call the next time.
    expect(await isDemaciaTeamMember("u1")).toBe(true);
    expect(onshapeJson).toHaveBeenCalledTimes(1);
    expect(memberRemembered("u1", Date.now() + 23 * 3600_000)).toBe(true);
    expect(memberRemembered("u1", Date.now() + 25 * 3600_000)).toBe(false);
    // Another Onshape user is checked again.
    expect(memberRemembered("u2")).toBe(false);
  });

  it("blocks someone outside the team, and asks again on every open", async () => {
    onshapeJson.mockResolvedValue({ items: [{ id: "other" }] });
    expect(await isDemaciaTeamMember("u1")).toBe(false);
    expect(await isDemaciaTeamMember("u1")).toBe(false);
    expect(onshapeJson).toHaveBeenCalledTimes(2);
  });

  it("reads further pages of teams", async () => {
    onshapeJson
      .mockResolvedValueOnce({ items: [{ id: "a" }], next: "https://cad.onshape.com/api/v6/teams?offset=100&limit=100" })
      .mockResolvedValueOnce({ items: [{ id: DEMACIA_TEAM_ID }] });
    expect(await isDemaciaTeamMember("u1")).toBe(true);
    expect(onshapeJson).toHaveBeenLastCalledWith("/v6/teams?offset=100&limit=100");
  });

  it("lets Onshape's failure through as an error (nothing is let in)", async () => {
    onshapeJson.mockRejectedValue({ message: "Onshape request failed (500)" });
    await expect(isDemaciaTeamMember("u1")).rejects.toMatchObject({ message: "Onshape request failed (500)" });
    expect(memberRemembered("u1")).toBe(false);
  });

  it("turns Onshape's next link into a path", () => {
    expect(nextPath("https://cad.onshape.com/api/teams?offset=20")).toBe("/teams?offset=20");
    expect(nextPath("not a url")).toBeNull();
  });
});
