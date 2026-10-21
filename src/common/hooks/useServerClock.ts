const nowInSeconds = () => Math.floor(Date.now() / 1000);

/** Server clock minus device clock, in seconds; kept for the session so client navigations reuse it. */
let serverClockOffset: number | undefined;
/** The serverTime the offset was taken from; a page re-render with the same props must not reset it. */
let offsetSource: number | undefined;

/**
 * Current unix time (seconds) by the patient server's clock, without calling any web service.
 *
 * `serverTime` comes from the page's own getServerSideProps, so it is only present when the page
 * document is rendered on the server. On a client navigation (`withCSR` returns immutable,
 * cached props) the offset from an earlier server render of this session is reused; with none,
 * the result is `undefined` and callers must hide whatever depends on the time.
 */
export const useServerClock = (serverTime?: number): number | undefined => {
  if (typeof serverTime === 'number' && Number.isFinite(serverTime) && serverTime !== offsetSource) {
    offsetSource = serverTime;
    serverClockOffset = serverTime - nowInSeconds();
  }
  // computed per render from the offset, so the clock keeps moving while the page stays open
  return serverClockOffset === undefined ? undefined : nowInSeconds() + serverClockOffset;
};

export const resetServerClockForTests = () => {
  serverClockOffset = undefined;
  offsetSource = undefined;
};
