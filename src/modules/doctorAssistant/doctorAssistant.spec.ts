jest.mock('next/config', () => () => ({ publicRuntimeConfig: { DOCTOR_ASSISTANT_USER_IDS: ' 101, 202 ,' } }));
jest.mock('@/modules/doctorPanel/apis/myPatients', () => ({ getDoctorProfile: jest.fn(async () => ({ name: 'علی', family: 'احمدی' })) }));
jest.mock('@/modules/hami/app/support/mode', () => ({ SUPPORT_API_BASE: 'https://support.example/api/external' }));

import { answersAfterLastQuestion, createAssistantTicket, fetchAssistantThread, plainText } from './api';
import { isDoctorAssistantUser } from './audience';
import { hintReason } from './DoctorAssistant';

describe('doctorAssistant audience', () => {
  it('lets in only the listed ids (env list, trimmed)', () => {
    expect(isDoctorAssistantUser(101)).toBe(true);
    expect(isDoctorAssistantUser('202')).toBe(true);
    expect(isDoctorAssistantUser(303)).toBe(false);
    expect(isDoctorAssistantUser(undefined)).toBe(false);
    expect(isDoctorAssistantUser('')).toBe(false);
  });
});

describe('doctorAssistant thread', () => {
  const m = (id: number, mine: boolean) => ({ id, body: `m${id}`, createdAt: '', mine });

  it('shows only the answers after the last question', () => {
    expect(answersAfterLastQuestion([m(1, true), m(2, false), m(3, true), m(4, false), m(5, false)]).map(a => a.id)).toEqual([4, 5]);
    expect(answersAfterLastQuestion([m(1, true)])).toEqual([]);
  });

  it('turns the support HTML body into plain text', () => {
    expect(plainText('<p>سلام</p><p>مرخصی&nbsp;ثبت شد</p>')).toBe('سلام\nمرخصی ثبت شد');
    expect(plainText('خط اول<br/>خط دوم')).toBe('خط اول\nخط دوم');
  });

  it('drops private notes and system lines, follows a merged ticket', async () => {
    const responses: Record<string, unknown> = {
      'https://support.example/api/external/tickets/7': { status: 'MERGED', data: { merged_into_ticket_id: 9 } },
      'https://support.example/api/external/tickets/9': {
        status: 'OK',
        data: {
          contents: [
            { id: 1, body: 'مرخصی بزن', owner: true },
            { id: 2, body: 'یادداشت داخلی', owner: false, private: true },
            { id: 3, body: 'ارجاع شد', owner: false, system: 'assign' },
            { id: 4, body: '<p>ثبت شد</p>', owner: false },
          ],
        },
      },
    };
    global.fetch = jest.fn(async (url: string) => ({
      ok: true,
      json: async () => responses[url],
    })) as unknown as typeof fetch;

    const { ticketId, messages } = await fetchAssistantThread('7');
    expect(ticketId).toBe('9');
    expect(messages.map(x => [x.id, x.body, x.mine])).toEqual([
      [1, 'مرخصی بزن', true],
      [4, 'ثبت شد', false],
    ]);
  });
});

describe('doctorAssistant attachments', () => {
  it('keeps the voice notes and photos that came with a message', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        status: 'OK',
        data: {
          contents: [
            { id: 1, body: 'پیام صوتی', owner: true, attachments: [{ id: 9, name: 'voice-1.webm', url: 'https://s3/v.webm?sig=1', mimetype: 'audio/webm' }] },
            { id: 2, body: '', owner: false, attachments: [{ id: 10, name: 'a.jpg', url: 'https://s3/a.jpg?sig=2', thumbnail_url: 'https://s3/a_t.jpg', mimetype: 'image/jpeg' }] },
            { id: 3, body: '', owner: false, attachments: [] },
          ],
        },
      }),
    })) as unknown as typeof fetch;
    const { messages } = await fetchAssistantThread('5');
    expect(messages.map(m => [m.id, m.body, m.attachments])).toEqual([
      [1, 'پیام صوتی', [{ url: 'https://s3/v.webm?sig=1', mimetype: 'audio/webm', name: 'voice-1.webm' }]],
      [2, '', [{ url: 'https://s3/a.jpg?sig=2', mimetype: 'image/jpeg', name: 'a.jpg', thumb: 'https://s3/a_t.jpg' }]],
    ]);
  });
});

describe('doctorAssistant requests', () => {
  const { statusOf } = jest.requireActual('./api') as typeof import('./api');
  const msg = (id: number, body: string, mine: boolean) => ({ id, body, createdAt: '', mine });

  it('reads the state of a request from its thread', () => {
    expect(statusOf([msg(1, 'مرخصی بزن', true)]).status).toBe('working');
    expect(statusOf([msg(1, 'مرخصی بزن', true), msg(2, 'مرخصی ثبت شد.', false)]).status).toBe('done');
    expect(statusOf([msg(1, 'مرخصی بزن', true), msg(2, 'ثبت شد\nبه بیماران پیامک بدهم؟', false)]).status).toBe('needs_you');
    // the doctor answered the question: back to work
    expect(statusOf([msg(1, 'x', true), msg(2, 'بفرستم؟', false), msg(3, 'بله', true)]).status).toBe('working');
  });

  it('files a request, then tells the doctor when the answer comes', async () => {
    const { useDoctorAssistant } = jest.requireActual('./store') as typeof import('./store');
    let thread: unknown[] = [{ id: 1, body: 'پنجشنبه مرخصی بزن', owner: true }];
    global.fetch = jest.fn(async (url: string, init?: { method?: string }) => {
      if (init?.method === 'POST') return { ok: true, json: async () => ({ data: { id: 55 } }) };
      expect(url).toBe('https://support.example/api/external/tickets/55');
      return { ok: true, json: async () => ({ status: 'OK', data: { contents: thread } }) };
    }) as unknown as typeof fetch;

    const store = useDoctorAssistant.getState();
    store.hydrate('101');
    store.openBar();
    store.setDraft('پنجشنبه مرخصی بزن');
    await expect(useDoctorAssistant.getState().submit()).resolves.toBe(true);
    let state = useDoctorAssistant.getState();
    // the bar stays open on the conversation, with the doctor's message in it
    expect(state.open).toBe(true);
    expect(state.thread?.messages.map(m => [m.body, m.mine])).toEqual([['پنجشنبه مرخصی بزن', true]]);
    expect(state.requests[0]).toMatchObject({ id: '55', title: 'پنجشنبه مرخصی بزن', status: 'working' });
    useDoctorAssistant.getState().closeBar();
    expect(JSON.parse(localStorage.getItem('doctor-assistant:requests:101') || '[]')[0].id).toBe('55');

    await useDoctorAssistant.getState().refreshAll();
    expect(useDoctorAssistant.getState().requests[0].status).toBe('working');

    thread = [...thread, { id: 2, body: '<p>مرخصی ثبت شد</p><p>۲ نوبت دارید؛ پیامک بدهم؟</p>', owner: false }];
    await useDoctorAssistant.getState().refreshAll();
    state = useDoctorAssistant.getState();
    expect(state.requests[0]).toMatchObject({ status: 'needs_you', answers: 1 });
    expect(state.notice).toEqual({ kind: 'answer', ticketId: '55', title: 'مرخصی ثبت شد', body: '۲ نوبت دارید؛ پیامک بدهم؟', question: true });

    // the same answer again is not news
    useDoctorAssistant.getState().dismissNotice();
    await useDoctorAssistant.getState().refreshAll();
    expect(useDoctorAssistant.getState().notice).toBeNull();
  });

  it('opens straight into the conversation next time and continues it on the same ticket', async () => {
    const { useDoctorAssistant } = jest.requireActual('./store') as typeof import('./store');
    const posts: string[] = [];
    let thread: unknown[] = [
      { id: 1, body: 'پنجشنبه مرخصی بزن\n\n(از صفحهٔ «خانهٔ پنل» در پنل)', owner: true },
      { id: 2, body: '<p>مرخصی ثبت شد.</p>', owner: false },
    ];
    global.fetch = jest.fn(async (url: string, init?: { method?: string }) => {
      if (init?.method === 'POST') {
        posts.push(url);
        thread = [...thread, { id: 3, body: 'جمعه هم', owner: true }];
        return { ok: true, status: 200, json: async () => ({ status: 'SUCCESS' }) };
      }
      return { ok: true, status: 200, json: async () => ({ status: 'OK', data: { contents: thread } }) };
    }) as unknown as typeof fetch;

    localStorage.setItem(
      'doctor-assistant:requests:202',
      JSON.stringify([{ id: '70', title: 'پنجشنبه مرخصی بزن', createdAt: Date.now(), status: 'done', lastAnswer: '', answers: 1 }]),
    );
    useDoctorAssistant.setState({ userId: null });
    useDoctorAssistant.getState().hydrate('202');
    // a request before: no empty composer, the conversation
    expect(useDoctorAssistant.getState().thread).not.toBeNull();

    useDoctorAssistant.getState().openBar();
    await useDoctorAssistant.getState().refreshAll();
    // the doctor sees what they wrote, not the page note added for the agent
    expect(useDoctorAssistant.getState().thread?.messages.map(m => m.body)).toEqual(['پنجشنبه مرخصی بزن', 'مرخصی ثبت شد.']);

    useDoctorAssistant.getState().setDraft('جمعه هم');
    await expect(useDoctorAssistant.getState().submit()).resolves.toBe(true);
    expect(posts).toEqual(['https://support.example/api/external/tickets/70']);
    const state = useDoctorAssistant.getState();
    expect(state.requests).toHaveLength(1);
    expect(state.requests[0]).toMatchObject({ id: '70', status: 'working' });
    expect(state.thread?.messages.map(m => m.body)).toEqual(['پنجشنبه مرخصی بزن', 'مرخصی ثبت شد.', 'جمعه هم']);
  });

  it('starts a new ticket when support refuses the reply, keeping the earlier messages in view', async () => {
    const { useDoctorAssistant } = jest.requireActual('./store') as typeof import('./store');
    global.fetch = jest.fn(async (url: string, init?: { method?: string }) => {
      if (init?.method === 'POST' && url.endsWith('/tickets/80')) {
        return { ok: false, status: 400, json: async () => ({ status: 'ERROR', message: 'این درخواست قدیمی است' }) };
      }
      if (init?.method === 'POST') return { ok: true, status: 200, json: async () => ({ data: { id: 81 } }) };
      return { ok: true, status: 200, json: async () => ({ status: 'OK', data: { contents: [] } }) };
    }) as unknown as typeof fetch;

    useDoctorAssistant.setState({
      userId: '303',
      open: true,
      error: '',
      requests: [{ id: '80', title: 'قبلی', createdAt: Date.now(), status: 'done', lastAnswer: 'انجام شد', answers: 1 }],
      thread: {
        ticketId: '80',
        earlier: [],
        messages: [
          { id: 1, body: 'قبلی', createdAt: '', mine: true },
          { id: 2, body: 'انجام شد', createdAt: '', mine: false },
        ],
      },
    });
    useDoctorAssistant.getState().setDraft('ساعت کاری شنبه را عوض کن');
    await expect(useDoctorAssistant.getState().submit()).resolves.toBe(true);
    const state = useDoctorAssistant.getState();
    expect(state.error).toBe('');
    expect(state.requests.map(r => r.id)).toEqual(['81', '80']);
    expect(state.thread?.ticketId).toBe('81');
    expect([...(state.thread?.earlier ?? []), ...(state.thread?.messages ?? [])].map(m => m.body)).toEqual([
      'قبلی',
      'انجام شد',
      'ساعت کاری شنبه را عوض کن',
    ]);
  });
});

describe('doctorAssistant hint', () => {
  const fresh = { intro: 0, last: 0, pages: [] as string[] };
  const day = 24 * 60 * 60 * 1000;
  const now = 10 * day;

  it('points at the assistant on a page done by hand, once per page', () => {
    expect(hintReason('/dashboard/apps/drapp/vacation', true, fresh, now)).toEqual({ kind: 'page', page: '/dashboard/apps/drapp/vacation' });
    expect(hintReason('/dashboard/apps/drapp/vacation', true, { ...fresh, pages: ['/dashboard/apps/drapp/vacation'] }, now)).toBeNull();
  });

  it('introduces it to a doctor who never asked: three times at most, a day apart', () => {
    expect(hintReason('/_', false, fresh, now)).toEqual({ kind: 'intro' });
    expect(hintReason('/_', false, { ...fresh, intro: 1, last: now - 2 * 60 * 60 * 1000 }, now)).toBeNull();
    expect(hintReason('/_', false, { ...fresh, intro: 1, last: now - day }, now)).toEqual({ kind: 'intro' });
    expect(hintReason('/_', false, { ...fresh, intro: 3, last: 0 }, now)).toBeNull();
    // once they have used it, only the manual-task pages
    expect(hintReason('/_', true, fresh, now)).toBeNull();
  });
});

describe('doctorAssistant badge', () => {
  const r = (over: Record<string, unknown>) => ({ id: '1', title: 't', createdAt: Date.now(), status: 'done', lastAnswer: '', answers: 0, ...over }) as any;

  it('says what waits on «دستیار»', () => {
    const { badgeOf } = jest.requireActual('./store') as typeof import('./store');
    expect(badgeOf([])).toBeNull();
    expect(badgeOf([r({ status: 'working' })])).toEqual({ kind: 'working' });
    expect(badgeOf([r({ answers: 2, seen: 0 }), r({ id: '2', answers: 1, seen: 1 })])).toEqual({ kind: 'unread', count: 2, question: false });
    expect(badgeOf([r({ status: 'needs_you', answers: 1, seen: 0 })])).toEqual({ kind: 'unread', count: 1, question: true });
    // saved before there was «seen»: nothing old turns into unread
    expect(badgeOf([r({ answers: 3 })])).toBeNull();
  });

  it('keeps an answer unread until the conversation is opened, also across a reload', async () => {
    const { useDoctorAssistant, badgeOf } = jest.requireActual('./store') as typeof import('./store');
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ status: 'OK', data: { contents: [{ id: 1, body: 'x', owner: true }, { id: 2, body: 'ساعت شنبه چند؟', owner: false }] } }),
    })) as unknown as typeof fetch;
    localStorage.setItem('doctor-assistant:requests:404', JSON.stringify([{ id: '7', title: 'x', createdAt: Date.now(), status: 'working', lastAnswer: '', answers: 0, seen: 0 }]));
    useDoctorAssistant.setState({ userId: null, open: false, notice: null });
    useDoctorAssistant.getState().hydrate('404');
    await useDoctorAssistant.getState().refreshAll();
    expect(badgeOf(useDoctorAssistant.getState().requests)).toEqual({ kind: 'unread', count: 1, question: true });
    expect(useDoctorAssistant.getState().notice).toMatchObject({ question: true });

    // reload: still unread
    useDoctorAssistant.setState({ userId: null, requests: [] });
    useDoctorAssistant.getState().hydrate('404');
    expect(badgeOf(useDoctorAssistant.getState().requests)).toEqual({ kind: 'unread', count: 1, question: true });

    useDoctorAssistant.getState().openBar();
    expect(badgeOf(useDoctorAssistant.getState().requests)).toBeNull();
    expect(JSON.parse(localStorage.getItem('doctor-assistant:requests:404') || '[]')[0].seen).toBe(1);
  });
});

describe('doctorAssistant filing', () => {
  const run = async (triage: (url: string, init: any) => any, text = 'هزینهٔ ویزیت آنلاین را ۲۵۰ هزار تومان کن') => {
    const calls: { url: string; init: any }[] = [];
    global.fetch = jest.fn(async (url: string, init: any) => {
      calls.push({ url, init });
      if (url.endsWith('/tickets/triage')) return triage(url, init);
      return { ok: true, json: async () => ({ data: { id: 77 } }) };
    }) as unknown as typeof fetch;
    await expect(createAssistantTicket(text)).resolves.toBe('77');
    const ticket = calls.find(c => c.url.endsWith('/tickets'));
    return { calls, category: (ticket?.init.body as FormData).get('ticket_category_id') };
  };

  it("files under the category support's triage picks for the doctors' department", async () => {
    const { calls, category } = await run(async () => ({ ok: true, json: async () => ({ status: 'OK', data: { category_id: 37, answer: null } }) }));
    const asked = calls.find(c => c.url.endsWith('/tickets/triage'));
    expect(JSON.parse(asked?.init.body)).toEqual({ text: 'هزینهٔ ویزیت آنلاین را ۲۵۰ هزار تومان کن', department: 'doctor' });
    expect(category).toBe('37');
  });

  it('falls back to «سایر» when triage fails, and never asks it for a voice note alone', async () => {
    expect((await run(async () => ({ ok: false, json: async () => ({}) }))).category).toBe('21');
    expect((await run(async () => Promise.reject(new Error('down')))).category).toBe('21');
    const voice = await run(async () => ({ ok: true, json: async () => ({ data: { category_id: 37 } }) }), '');
    expect(voice.calls.some(c => c.url.endsWith('/tickets/triage'))).toBe(false);
    expect(voice.category).toBe('21');
  });
});
