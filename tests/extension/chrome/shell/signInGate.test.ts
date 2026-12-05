import { describe, expect, it } from "vitest";
import { createSignInGate, SignInBusyError } from "../../../../extension/chrome/shell/signInGate";

describe("the shell's Google sign-in windows (L12)", () => {
  it("opens one window at a time: a second request joins it", async () => {
    let opened = 0;
    let finish!: (v: string) => void;
    const gate = createSignInGate(() => {
      opened++;
      return new Promise<string>((resolve) => (finish = resolve));
    }, 2000);
    const a = gate();
    const b = gate();
    expect(opened).toBe(1);
    finish("session");
    await expect(a).resolves.toBe("session");
    await expect(b).resolves.toBe("session");
  });

  it("refuses a new window right after one closed, then allows it", async () => {
    let t = 0;
    let opened = 0;
    const gate = createSignInGate(async () => {
      opened++;
      throw new Error("cancelled");
    }, 2000, () => t);
    await expect(gate()).rejects.toThrow("cancelled");
    t = 1000;
    await expect(gate()).rejects.toBeInstanceOf(SignInBusyError);
    t = 2500;
    await expect(gate()).rejects.toThrow("cancelled");
    expect(opened).toBe(2);
  });
});
