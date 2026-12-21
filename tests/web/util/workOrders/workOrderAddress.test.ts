import { describe, expect, it } from "vitest";
import {
  knownIdForSerial,
  rememberSerial,
  SERIAL_IN_ADDRESS,
  serialOf,
  workOrderPath,
  workOrderTitle,
} from "../../../../web/util/workOrders/workOrderAddress";

describe("work-order numbers (#50)", () => {
  it("reads only whole positive numbers", () => {
    expect(serialOf({ serialNumber: 1042 })).toBe(1042);
    for (const bad of [undefined, null, 0, -3, 1.5, "1042", NaN]) expect(serialOf({ serialNumber: bad })).toBeUndefined();
    expect(serialOf(null)).toBeUndefined();
  });

  it("addresses by number, else by the (encoded) id", () => {
    expect(workOrderPath({ id: "a-b", serialNumber: 1042 })).toBe("/workOrder/1042");
    expect(workOrderPath({ id: "a b/c" })).toBe("/workOrder/a%20b%2Fc");
  });

  it("parses an address number strictly: 1-9 digits", () => {
    for (const ok of ["1", "1042", "123456789"]) expect(SERIAL_IN_ADDRESS.test(ok)).toBe(true);
    for (const bad of ["", "1234567890", "10a", " 1042", "1042 ", "-1", "1e3", "0x10", "١٠٤٢"]) expect(SERIAL_IN_ADDRESS.test(bad)).toBe(false);
  });

  it("calls a work order by its number; the old name only before it has one", () => {
    expect(workOrderTitle({ serialNumber: 1042, name: "Old name" }, true)).toBe("Work order 1042");
    expect(workOrderTitle({ name: " Old name " }, true)).toBe("Old name");
    expect(workOrderTitle({ name: "" }, true)).toBe("Work order (no number yet)");
    expect(workOrderTitle(null, true)).toBe("Work order (no number yet)");
  });

  it("remembers the id of a number it has seen", () => {
    expect(knownIdForSerial(5001)).toBeUndefined();
    rememberSerial({ id: "wo-x", serialNumber: 5001 });
    rememberSerial({ id: "wo-y" });
    expect(knownIdForSerial(5001)).toBe("wo-x");
  });
});
