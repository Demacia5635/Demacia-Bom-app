import { describe, expect, it, vi } from "vitest";
import { createRunGate } from "../../../../extension/panel/partStudio/runGate";

describe("the publish gate", () => {
  it("a second press while one runs does nothing (a double click or a double Ctrl+Enter)", async () => {
    const gate = createRunGate();
    let finish!: () => void;
    const publish = vi.fn(() => new Promise<string>((r) => (finish = () => r("done"))));
    const first = gate.run(publish);
    const second = gate.run(publish);
    expect(publish).toHaveBeenCalledTimes(1);
    await expect(second).resolves.toBeUndefined();
    finish();
    await expect(first).resolves.toBe("done");
  });

  it("opens again when the run ends, also after a failure", async () => {
    const gate = createRunGate();
    await expect(gate.run(() => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    const again = vi.fn(async () => 1);
    await expect(gate.run(again)).resolves.toBe(1);
    await gate.run(again);
    expect(again).toHaveBeenCalledTimes(2);
  });
});
