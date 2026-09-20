import { loadHamdastAppPageProps } from './loadHamdastAppPageProps';

jest.mock('@/modules/dashboard/apis/one-app', () => ({
  oneApp: jest.fn(),
}));

const { oneApp } = jest.requireMock('@/modules/dashboard/apis/one-app') as { oneApp: jest.Mock };

describe('loadHamdastAppPageProps', () => {
  beforeEach(() => {
    oneApp.mockReset();
  });

  it('returns notFound for the observed POST /_/undefined/gozargah/... without calling hamdast', async () => {
    const result = await loadHamdastAppPageProps('undefined', ['gozargah', 'v1', 'token', 'upgrade']);
    expect(result).toEqual({ notFound: true });
    expect(oneApp).not.toHaveBeenCalled();
  });

  it('returns notFound when hamdast 404s instead of throwing a 500', async () => {
    oneApp.mockRejectedValue({ response: { status: 404 } });
    await expect(loadHamdastAppPageProps('khedmat', ['missing-page'])).resolves.toEqual({ notFound: true });
  });

  it('returns app/page props when hamdast succeeds', async () => {
    const app = {
      fragments: [{ type: 'pages', options: [{ key: 'launcher', parameters: [], embed_src: 'https://example.com' }] }],
    };
    oneApp.mockResolvedValue({ data: app });
    await expect(loadHamdastAppPageProps('khedmat', ['launcher'])).resolves.toEqual({
      props: { app, page: app.fragments[0].options[0] },
    });
  });
});
