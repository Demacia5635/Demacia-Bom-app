/**
 * Lets only one publish run at a time. The page's `publishing` state only
 * changes on the next render, so a fast double click or a double Ctrl+Enter
 * got past it and started a second publish loop (Monitor's review of 6.1.3).
 * The gate closes before the first await, so the second press finds it shut.
 */
export function createRunGate() {
  let running = false;
  return {
    /** Runs `fn` unless a run is already going (then resolves undefined without calling it). */
    async run<T>(fn: () => Promise<T>): Promise<T | undefined> {
      if (running) return undefined;
      running = true;
      try {
        return await fn();
      } finally {
        running = false;
      }
    },
  };
}
