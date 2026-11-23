import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { DoctorCardV2 } from './doctorCardV2';
import {
  ONLINE_CHANNELS_MAX_FAILURES,
  ONLINE_CHANNELS_MAX_IN_FLIGHT,
  ONLINE_CHANNELS_WAIT_MS,
  __resetOnlineChannels,
  fetchPhoneCall,
} from './onlineChannels';

afterEach(() => __resetOnlineChannels());

// The real shared reader (getDoctorOnlineChannels + its normalizer) runs; only drProfileClient's network hop is replaced by
// `global.fetch` stubs below, with axios's behaviour: a non-2xx answer rejects with `response.status`.
jest.mock('@/common/apis/client', () => ({
  drProfileClient: {
    get: (url: string) =>
      Promise.resolve((global as unknown as { fetch: (u: string) => unknown }).fetch(url)).then(async (r: unknown) => {
        const res = r as { ok?: boolean; status?: number; json?: () => Promise<unknown> } | undefined;
        if (!res) throw new Error('no response');
        if (!res.ok) throw Object.assign(new Error(`status ${res.status}`), { response: { status: res.status } });
        return { data: await res.json!() };
      }),
  },
}));
jest.mock('next/dynamic', () => ({ __esModule: true, default: () => () => null }));

const online = { title: 'ویزیت آنلاین', top_title: '', url: '/factor/v2/x/1' };
const office = { title: 'نوبت‌دهی', outline: true, top_title: '<span>اولین نوبت: <b>فردا</b></span>', url: '/dr/x/' };
const card = (slug: string, extra: Record<string, unknown> = {}) => (
  <DoctorCardV2
    variant="text"
    kind="both"
    slug={slug}
    title="دکتر"
    url={{ destination: `/dr/${slug}/`, title: 'دکتر' } as never}
    actionButtons={[online, office] as never}
    presence={{ resolved: true, presence: null }}
    live
    {...(extra as object)}
  />
);
const answer = (body: unknown, ok = true) => jest.fn().mockResolvedValue({ ok, status: ok ? 200 : 500, json: async () => body });

beforeEach(() => __resetOnlineChannels());

describe('«متنی» always, «تلفنی» only when the doctor takes calls (Mohammad 2026-11-10)', () => {
  it('a doctor with secure_call: «تلفنی» appears', async () => {
    (global as unknown as { fetch: unknown }).fetch = answer(['whatsapp', 'secure_call']);
    render(card('dr-phone'));
    expect(screen.getByText('متنی')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('تلفنی')).toBeInTheDocument());
  });

  it('a doctor without secure_call: never «تلفنی»', async () => {
    const f = answer(['whatsapp', 'eitaa']);
    (global as unknown as { fetch: unknown }).fetch = f;
    render(card('dr-text'));
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1));
    await new Promise(r => setTimeout(r, 20));
    expect(screen.getByText('متنی')).toBeInTheDocument();
    expect(screen.queryByText('تلفنی')).toBeNull();
  });

  it('unreadable answer, 5xx or network error: no «تلفنی» (never a false claim); 5xx and network errors are asked again', async () => {
    for (const f of [answer({ weird: 1 }), answer({ message: 'x' }, false), jest.fn().mockRejectedValue(new Error('net'))]) {
      __resetOnlineChannels();
      (global as unknown as { fetch: unknown }).fetch = f;
      const { unmount } = render(card('dr-x'));
      await waitFor(() => expect(f).toHaveBeenCalled());
      await new Promise(r => setTimeout(r, 20));
      expect(screen.queryByText('تلفنی')).toBeNull();
      unmount();
    }
    // a failure is not remembered: the same doctor is asked again and the real answer shows
    for (const fail of [answer({ message: 'x' }, false), jest.fn().mockRejectedValue(new Error('net'))]) {
      __resetOnlineChannels();
      (global as unknown as { fetch: unknown }).fetch = fail;
      expect(await fetchPhoneCall('dr-y')).toBeNull();
      const ok = answer(['secure_call']);
      (global as unknown as { fetch: unknown }).fetch = ok;
      expect(await fetchPhoneCall('dr-y')).toBe(true);
      expect(ok).toHaveBeenCalledTimes(1);
    }
  });

  it('one request per doctor per page load, however many cards and re-renders', async () => {
    const f = answer({ data: ['secure_call'] });
    (global as unknown as { fetch: unknown }).fetch = f;
    render(
      <>
        {card('dr-same')}
        {card('dr-same')}
      </>,
    );
    await waitFor(() => expect(screen.getAllByText('تلفنی')).toHaveLength(2));
    render(card('dr-same'));
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('three failures in a row: no more requests in this page load (protects drprofile if the edge cache is ever off)', async () => {
    const f = jest.fn().mockRejectedValue(new Error('down'));
    (global as unknown as { fetch: unknown }).fetch = f;
    for (let i = 0; i < ONLINE_CHANNELS_MAX_FAILURES; i++) expect(await fetchPhoneCall(`dr-${i}`)).toBeNull();
    expect(await fetchPhoneCall('dr-next')).toBeNull();
    expect(f).toHaveBeenCalledTimes(ONLINE_CHANNELS_MAX_FAILURES);
  });

  it('a success resets the count (an occasional failure does not stop it)', async () => {
    let n = 0;
    (global as unknown as { fetch: unknown }).fetch = jest.fn().mockImplementation(() =>
      ++n % 2 ? Promise.reject(new Error('blip')) : Promise.resolve({ ok: true, status: 200, json: async () => ['secure_call'] }),
    );
    for (let i = 0; i < 8; i++) await fetchPhoneCall(`dr-${i}`);
    expect(n).toBe(8);
  });

  it('a card reused for another doctor never keeps the previous doctor’s «تلفنی»', async () => {
    (global as unknown as { fetch: unknown }).fetch = jest.fn().mockImplementation((url: string) =>
      Promise.resolve({ ok: true, status: 200, json: async () => (url.includes('dr-a') ? ['secure_call'] : ['whatsapp']) }),
    );
    const { rerender } = render(card('dr-a'));
    await waitFor(() => expect(screen.getByText('تلفنی')).toBeInTheDocument());
    rerender(card('dr-b'));
    expect(screen.queryByText('تلفنی')).toBeNull(); // not even for one frame
    await new Promise(r => setTimeout(r, 30));
    expect(screen.queryByText('تلفنی')).toBeNull();
  });

  it('404 for a doctor (not found) is not a service failure: the breaker stays closed', async () => {
    const f = jest.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({ error: 'User not found' }) });
    (global as unknown as { fetch: unknown }).fetch = f;
    for (let i = 0; i < 5; i++) expect(await fetchPhoneCall(`dr-404-${i}`)).toBe(false);
    expect(f).toHaveBeenCalledTimes(5);
    // remembered: 404s are not edge-cached, so a second card for the same doctor must not reach drprofile again
    expect(await fetchPhoneCall('dr-404-0')).toBe(false);
    expect(f).toHaveBeenCalledTimes(5);
  });

  it('the same doctor encoded and plain is one request', async () => {
    const f = answer(['secure_call']);
    (global as unknown as { fetch: unknown }).fetch = f;
    await Promise.all([fetchPhoneCall('دکتر-ب'), fetchPhoneCall(encodeURIComponent('دکتر-ب'))]);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('a hung drprofile: never more than 3 connections at once, 3 requests in all, the rest answered at once', async () => {
    jest.useFakeTimers();
    try {
      let open = 0;
      let maxOpen = 0;
      // like axios with its own 5s limit: the connection stays open 5s, then fails
      const f = jest.fn().mockImplementation(
        () =>
          new Promise((_, reject) => {
            open++;
            maxOpen = Math.max(maxOpen, open);
            setTimeout(() => {
              open--;
              reject(new Error('timeout of 5000ms exceeded'));
            }, 5000);
          }),
      );
      (global as unknown as { fetch: unknown }).fetch = f;
      const all = Array.from({ length: 12 }, (_, i) => fetchPhoneCall(`dr-hang-${i}`));
      await jest.advanceTimersByTimeAsync(1); // let the lazily loaded reader start
      expect(f).toHaveBeenCalledTimes(ONLINE_CHANNELS_MAX_IN_FLIGHT);
      await jest.advanceTimersByTimeAsync(ONLINE_CHANNELS_WAIT_MS + 10);
      // the card stopped waiting at 3s; the three failures opened the breaker and the queue got its answer
      expect(await Promise.all(all)).toEqual(Array(12).fill(null));
      await jest.advanceTimersByTimeAsync(5000);
      expect(maxOpen).toBe(ONLINE_CHANNELS_MAX_IN_FLIGHT);
      expect(f).toHaveBeenCalledTimes(ONLINE_CHANNELS_MAX_FAILURES);
      expect(await fetchPhoneCall('dr-after')).toBeNull();
      expect(f).toHaveBeenCalledTimes(ONLINE_CHANNELS_MAX_FAILURES);
    } finally {
      jest.useRealTimers();
    }
  });

  it('slow but working drprofile: the queue moves on as each real request ends', async () => {
    jest.useFakeTimers();
    try {
      let open = 0;
      let maxOpen = 0;
      const f = jest.fn().mockImplementation(
        () =>
          new Promise(resolve => {
            open++;
            maxOpen = Math.max(maxOpen, open);
            setTimeout(() => {
              open--;
              resolve({ ok: true, status: 200, json: async () => ['secure_call'] });
            }, 500);
          }),
      );
      (global as unknown as { fetch: unknown }).fetch = f;
      const all = Array.from({ length: 7 }, (_, i) => fetchPhoneCall(`dr-slow-${i}`));
      await jest.advanceTimersByTimeAsync(3000);
      expect(await Promise.all(all)).toEqual(Array(7).fill(true));
      expect(maxOpen).toBe(ONLINE_CHANNELS_MAX_IN_FLIGHT);
      expect(f).toHaveBeenCalledTimes(7);
    } finally {
      jest.useRealTimers();
    }
  });

  it('a request that hangs: the card stops waiting after 3 seconds', async () => {
    jest.useFakeTimers();
    try {
      (global as unknown as { fetch: unknown }).fetch = jest.fn().mockImplementation(() => new Promise(() => undefined));
      const p = fetchPhoneCall('dr-slow');
      await jest.advanceTimersByTimeAsync(ONLINE_CHANNELS_WAIT_MS + 10);
      expect(await p).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('with IntersectionObserver: nothing is asked until the card nears the screen', async () => {
    const f = answer(['secure_call']);
    (global as unknown as { fetch: unknown }).fetch = f;
    let fire: ((e: { isIntersecting: boolean }[]) => void) | null = null;
    const disconnect = jest.fn();
    (global as unknown as { IntersectionObserver: unknown }).IntersectionObserver = jest.fn().mockImplementation(cb => {
      fire = cb;
      return { observe: jest.fn(), disconnect };
    });
    try {
      render(card('dr-io'));
      await new Promise(r => setTimeout(r, 20));
      expect(f).not.toHaveBeenCalled();
      expect(screen.queryByText('تلفنی')).toBeNull();
      fire!([{ isIntersecting: true }]);
      await waitFor(() => expect(screen.getByText('تلفنی')).toBeInTheDocument());
      expect(f).toHaveBeenCalledTimes(1);
      expect(disconnect).toHaveBeenCalled();
    } finally {
      delete (global as unknown as { IntersectionObserver?: unknown }).IntersectionObserver;
    }
  });

  it('a slug already percent-encoded is encoded once', async () => {
    const f = answer(['secure_call']);
    (global as unknown as { fetch: unknown }).fetch = f;
    await fetchPhoneCall(encodeURIComponent('دکتر-الف'));
    expect(String(f.mock.calls[0][0])).toContain(`/api/doctors/${encodeURIComponent('دکتر-الف')}/online-channels`);
  });

  it('a card with no online visit asks nothing', async () => {
    const f = answer(['secure_call']);
    (global as unknown as { fetch: unknown }).fetch = f;
    render(card('dr-office', { kind: 'clinic', actionButtons: [office] }));
    await new Promise(r => setTimeout(r, 20));
    expect(f).not.toHaveBeenCalled();
  });
});
