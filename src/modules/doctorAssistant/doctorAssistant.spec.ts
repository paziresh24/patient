jest.mock('next/config', () => () => ({ publicRuntimeConfig: { DOCTOR_ASSISTANT_USER_IDS: ' 101, 202 ,' } }));
jest.mock('@/modules/doctorPanel/apis/myPatients', () => ({ getDoctorProfile: jest.fn(async () => ({ name: 'علی', family: 'احمدی' })) }));
jest.mock('@/modules/hami/app/support/mode', () => ({ SUPPORT_API_BASE: 'https://support.example/api/external' }));

import { answersAfterLastQuestion, fetchAssistantThread, plainText } from './api';
import { isDoctorAssistantUser } from './audience';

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
    expect(state.open).toBe(false);
    expect(state.notice).toEqual({ kind: 'sent' });
    expect(state.requests[0]).toMatchObject({ id: '55', title: 'پنجشنبه مرخصی بزن', status: 'working' });
    expect(JSON.parse(localStorage.getItem('doctor-assistant:requests:101') || '[]')[0].id).toBe('55');

    await useDoctorAssistant.getState().refreshAll();
    expect(useDoctorAssistant.getState().requests[0].status).toBe('working');

    thread = [...thread, { id: 2, body: '<p>مرخصی ثبت شد</p><p>۲ نوبت دارید؛ پیامک بدهم؟</p>', owner: false }];
    await useDoctorAssistant.getState().refreshAll();
    state = useDoctorAssistant.getState();
    expect(state.requests[0]).toMatchObject({ status: 'needs_you', answers: 1 });
    expect(state.notice).toEqual({ kind: 'answer', ticketId: '55', title: 'مرخصی ثبت شد', body: '۲ نوبت دارید؛ پیامک بدهم؟' });

    // the same answer again is not news
    useDoctorAssistant.getState().dismissNotice();
    await useDoctorAssistant.getState().refreshAll();
    expect(useDoctorAssistant.getState().notice).toBeNull();
  });
});
