/** AbortSignal.timeout is missing from this project's TS lib, so build the signal by hand. */
export const timeoutSignal = (ms: number): AbortSignal => {
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms).unref?.();
  return controller.signal;
};
