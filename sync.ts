// At most one pass runs. Requests during a pass share a single follow-up.
export function coalesce(work: () => Promise<void>) {
  let running: Promise<void> | undefined;
  let dirty = false;
  async function drain() {
    try {
      while (dirty) {
        dirty = false;
        await work();
      }
    } finally {
      running = undefined;
    }
  }
  return function request() {
    dirty = true;
    return (running ??= Promise.resolve().then(drain));
  };
}
