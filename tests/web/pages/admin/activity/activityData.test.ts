import { describe, expect, it } from "vitest";
import { KIND_LABELS, matchesEvent, mergeNewest, partLabel, readableMessage, recordLink, timeAgo, type ActivityEvent } from "../../../../../web/pages/admin/activity/activityData";

const ev = (id: string, over: Partial<ActivityEvent> = {}): ActivityEvent => ({ id, at: "2026-11-24T10:00:00Z", kind: "part.revision", message: `m${id}`, ...over });

describe("timeAgo", () => {
  const now = new Date("2026-11-24T12:00:00Z").getTime();
  it("is relative, then a date", () => {
    expect(timeAgo("2026-11-24T11:59:40Z", now)).toBe("just now");
    expect(timeAgo("2026-11-24T11:50:00Z", now)).toBe("10 min ago");
    expect(timeAgo("2026-11-24T09:00:00Z", now)).toBe("3 h ago");
    expect(timeAgo("2026-11-22T12:00:00Z", now)).toBe("2 days ago");
    expect(timeAgo("2026-11-01T12:00:00Z", now)).toBe("01/11/2026");
  });
});

describe("mergeNewest", () => {
  it("puts new events on top, each once", () => {
    expect(mergeNewest([ev("3"), ev("2")], [ev("2"), ev("1")]).map((e) => e.id)).toEqual(["3", "2", "1"]);
  });
});

describe("matchesEvent", () => {
  it("filters by person and by text in the message or record name", () => {
    const e = ev("1", { who: "Noa", message: "Noa published Chassis", record: { kind: "bom", id: "b1", name: "Chassis" } });
    expect(matchesEvent(e, "", "")).toBe(true);
    expect(matchesEvent(e, "Noa", "chassis")).toBe(true);
    expect(matchesEvent(e, "Amit", "")).toBe(false);
    expect(matchesEvent(e, "", "intake")).toBe(false);
  });
});

describe("recordLink", () => {
  it("opens parts, BOMs and work orders", () => {
    expect(recordLink({ kind: "part", id: "p 1" })).toBe("/partSearch?part=p%201");
    expect(recordLink({ kind: "bom", id: "b1" })).toBe("/bom/b1");
    expect(recordLink({ kind: "workOrder", id: "w1" })).toBe("/workOrder/w1");
    expect(recordLink(undefined)).toBeNull();
  });
});

describe("readableMessage", () => {
  const raw = {
    id: "e1", at: "2026-11-28T10:00:00Z", kind: "workOrder.part", who: "Eyal Bar",
    record: { kind: "workOrder" as const, id: "wo1", name: "2714-0000" },
    message: "Eyal Bar changed statusCode, Priority of d73d2bb7_w_R0CD in work order 2714-0000",
    details: { partID: "d73d2bb7_w_R0CD", fields: ["statusCode", "Priority"] },
  };
  const labels = (f: string) => ({ statusCode: "status", Priority: "priority" })[f] ?? f;

  it("writes a work-order line edit in words, with the part's catalog # and name", () => {
    const parts = new Map([["d73d2bb7_w_R0CD", { name: "Bracket", catalogNumber: "2714-1111" }]]);
    expect(readableMessage(raw, parts, labels)).toBe("Eyal Bar changed status, priority of 2714-1111 (Bracket) in work order 2714-0000");
  });

  it("falls back to the id until the part is known, and keeps other messages", () => {
    expect(readableMessage(raw, new Map(), labels)).toBe("Eyal Bar changed status, priority of d73d2bb7_w_R0CD in work order 2714-0000");
    expect(readableMessage({ ...raw, kind: "bom.publish", message: "Noa published Chassis" }, new Map(), labels)).toBe("Noa published Chassis");
  });

  it("keeps the server's own line for newer events (details.changes)", () => {
    const newer = { ...raw, message: "Eyal Bar changed 2714-1111 Bracket in work order 2714-0000: status In Planning → In manufacturing", details: { ...raw.details, changes: [{ field: "statusCode", label: "status", from: "In Planning", to: "In manufacturing" }] } };
    expect(readableMessage(newer, new Map(), labels)).toBe(newer.message);
  });

  it("names a part by what's known", () => {
    expect(partLabel("p1", { name: "Bracket" })).toBe("Bracket");
    expect(partLabel("p1", { catalogNumber: "2714-1111", name: "2714-1111" })).toBe("2714-1111");
    expect(partLabel("p1", undefined)).toBe("p1");
  });
});

describe("part.relink", () => {
  const relink = ev("r1", {
    kind: "part.relink", who: "Noa Levi",
    record: { kind: "part", id: "d1_w_w1_e1_OLD", name: "Gripper plate" },
    message: "Noa Levi re-linked Gripper plate to its new Onshape part ID",
    details: { from: "d1_w_w1_e1_OLD", to: "d1_w_w1_e1_NEW" },
  });

  it("has a filter label, shows the server's line and links the part (its record keeps its id)", () => {
    expect(KIND_LABELS["part.relink"]).toBe("Re-links");
    expect(readableMessage(relink, new Map(), (f) => f)).toBe("Noa Levi re-linked Gripper plate to its new Onshape part ID");
    expect(recordLink(relink.record)).toBe("/partSearch?part=d1_w_w1_e1_OLD");
  });
});

describe("part type changes (#44)", () => {
  const ev = (kind: string, details: Record<string, unknown>, message = "server line") =>
    ({ id: "1", at: "2026-12-21T10:00:00Z", kind, who: "Dana", record: { kind: kind.startsWith("bom") ? "bom" : "part", id: "k1", name: "Kraken" }, message, details }) as ActivityEvent;

  it("names the types", () => {
    expect(readableMessage(ev("part.type", { from: "regular", to: "purchased" }), new Map(), (f) => f)).toBe("Dana set Kraken to Purchased (was Regular part)");
    expect(readableMessage(ev("bom.type", { to: "standard" }), new Map(), (f) => f)).toBe("Dana set Kraken to Standard");
  });

  it("keeps the server's line when the details aren't types", () => {
    expect(readableMessage(ev("part.type", { to: "x" }), new Map(), (f) => f)).toBe("server line");
  });

  it("has a filter label", () => {
    expect(KIND_LABELS["part.type"]).toBeTruthy();
    expect(KIND_LABELS["bom.type"]).toBeTruthy();
  });
});
