import { profileLastKnown } from './lastKnown';

const answer = (status: number, body: unknown) => jest.fn(async () => ({ status, json: async () => body }) as unknown as Response);
const table = { 'دکتر-رضا-آقاجانی': 'متخصص پوست' };

describe('profileLastKnown (the profile service decides «removed»)', () => {
  it('«User not found» is a removed page: its known specialty', async () => {
    const fetcher = answer(404, { error: 'User not found' });
    await expect(profileLastKnown(fetcher, table)('دکتر-رضا-آقاجانی')).resolves.toEqual({ specialty: 'متخصص پوست' });
    expect(fetcher.mock.calls[0][0]).toBe(
      'https://drprofile.paziresh24.com/api/doctors/%D8%AF%DA%A9%D8%AA%D8%B1-%D8%B1%D8%B6%D8%A7-%D8%A2%D9%82%D8%A7%D8%AC%D8%A7%D9%86%DB%8C',
    );
  });

  it('«Slug not found» is a link that never existed: nothing', async () => {
    await expect(profileLastKnown(answer(404, { error: 'Slug not found' }), table)('دکتر-رضا-آقاجانی')).resolves.toBeUndefined();
  });

  it('a live page (200) is not removed', async () => {
    await expect(profileLastKnown(answer(200, {}), table)('دکتر-رضا-آقاجانی')).resolves.toBeUndefined();
  });

  it('a slug outside the table is never sent to the service', async () => {
    const fetcher = answer(404, { error: 'User not found' });
    await expect(profileLastKnown(fetcher, table)('دکتر-علی-محمدی')).resolves.toBeUndefined();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('a hanging service is cut at the timeout', async () => {
    const fetcher = jest.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))),
    ) as unknown as typeof fetch;
    await expect(profileLastKnown(fetcher, table, 20)('دکتر-رضا-آقاجانی')).rejects.toThrow('aborted');
  });
});
