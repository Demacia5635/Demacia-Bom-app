import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../../src/util/ApiService";
import { acceptDelete, acceptedToast, deleteWorkOrder, deletedLine, deletionBanner, deletionDate, denyDelete, isWorkOrderDeletedError, loadDeletes } from "../../../../src/website/util/workOrders/workOrderDeletion";

describe("deletionBanner", () => {
  it("is null for a normal work order", () => {
    expect(deletionBanner(undefined)).toBeNull();
  });

  it("says a waiting one waits for the admin", () => {
    expect(deletionBanner({ state: "pending", requestedAt: "2026-12-03T10:00:00Z", requestedBy: "Noa" })).toBe(
      "This work order is waiting for the admin to approve its deletion.",
    );
  });

  it("gives a deleted one's purge date", () => {
    expect(deletionBanner({ state: "deleted", requestedAt: "x", requestedBy: "", purgeAt: "2027-01-02T09:00:00Z" })).toBe(
      "This work order was deleted. The admin can bring it back until 2 Jan 2027.",
    );
    expect(deletionBanner({ state: "deleted", requestedAt: "x", requestedBy: "" })).toBe("This work order was deleted.");
  });
});

describe("deletionDate", () => {
  it("is the Israel date, or empty", () => {
    expect(deletionDate("2026-12-31T23:30:00Z")).toBe("1 Jan 2027");
    expect(deletionDate("nonsense")).toBe("");
    expect(deletionDate(undefined)).toBe("");
  });
});

describe("isWorkOrderDeletedError", () => {
  it("is only a 409 with WORK_ORDER_DELETED", () => {
    expect(isWorkOrderDeletedError(new ApiRequestError("gone", 409, { code: "WORK_ORDER_DELETED" }))).toBe(true);
    expect(isWorkOrderDeletedError(new ApiRequestError("edited", 409, { code: "CONFLICT" }))).toBe(false);
    expect(isWorkOrderDeletedError(new Error("x"))).toBe(false);
  });
});

describe("the deletion requests", () => {
  const calls: { url: string; method: string }[] = [];
  beforeEach(() => {
    calls.length = 0;
    vi.stubEnv("VITE_CLIENT_SECRET", "test-secret");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push({ url: String(url), method: init.method ?? "GET" });
        const body = String(url).includes("/admin/deletes?") ? { items: [{ id: "w 1", deletion: { state: "pending" } }] } : { id: "w 1" };
        return new Response(JSON.stringify(body), { status: String(url).endsWith("/w%201") ? 202 : 200 });
      }),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("calls the routes with encoded ids", async () => {
    await deleteWorkOrder("w 1");
    expect((await loadDeletes("pending")).map((i) => i.id)).toEqual(["w 1"]);
    await acceptDelete("w 1");
    await denyDelete("w 1");
    expect(calls.map((c) => `${c.method} ${c.url.replace(/^.*\/api/, "")}`)).toEqual([
      "DELETE /db/workOrder/id/w%201",
      "GET /admin/deletes?state=pending",
      "POST /admin/deletes/w%201/accept",
      "POST /admin/deletes/w%201/deny",
    ]);
  });
});

describe("deletedLine", () => {
  const base = { state: "deleted" as const, requestedAt: "2026-12-03T10:00:00Z", purgeAt: "2027-01-02T10:00:00Z" };
  it("names who asked and who accepted", () => {
    expect(deletedLine({ ...base, requestedBy: "Noa Levi", decidedBy: "Eyal" })).toBe("Asked by Noa Levi · accepted by Eyal · removed for good on 2 Jan 2027");
  });
  it("says Deleted by when the admin deleted it directly", () => {
    expect(deletedLine({ ...base, requestedBy: "Eyal", decidedBy: "Eyal" })).toBe("Deleted by Eyal · removed for good on 2 Jan 2027");
  });
  it("copes with unknown names", () => {
    expect(deletedLine({ ...base, requestedBy: "" })).toBe("Asked by someone · accepted by the admin · removed for good on 2 Jan 2027");
  });
});

describe("acceptedToast", () => {
  it("gives the restore deadline", () => {
    expect(acceptedToast("Robot arm", "2027-01-02T10:00:00Z")).toBe("“Robot arm” deleted. It can be restored until 2 Jan 2027.");
  });
});
