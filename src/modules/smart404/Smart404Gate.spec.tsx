import { render, screen, waitFor } from '@testing-library/react';
import { Smart404Gate } from './Smart404Gate';

jest.mock('next/dynamic', () => () => {
  const Preview = ({ statusCode, withLayout }: { statusCode: number; withLayout: boolean }) => (
    <div data-testid="smart404-preview">{`${statusCode}:${withLayout}`}</div>
  );
  return Preview;
});

const Today = () => <div data-testid="today">404 | This page could not be found.</div>;

describe('Smart404Gate', () => {
  beforeEach(() => window.localStorage.clear());

  it('without the flag: today’s error page, nothing else', async () => {
    render(
      <Smart404Gate statusCode={404} withLayout>
        <Today />
      </Smart404Gate>,
    );
    await waitFor(() => expect(screen.getByTestId('today')).toBeInTheDocument());
    expect(screen.queryByTestId('smart404-preview')).toBeNull();
  });

  it('with the flag, after mount: the preview replaces a 404 and a 410', async () => {
    window.localStorage.setItem('p24_smart404', '1');
    const { rerender } = render(
      <Smart404Gate statusCode={404} withLayout>
        <Today />
      </Smart404Gate>,
    );
    await waitFor(() => expect(screen.getByTestId('smart404-preview')).toHaveTextContent('404:true'));
    expect(screen.queryByTestId('today')).toBeNull();
    rerender(
      <Smart404Gate statusCode={410} withLayout={false}>
        <Today />
      </Smart404Gate>,
    );
    expect(screen.getByTestId('smart404-preview')).toHaveTextContent('410:false');
  });

  it('with the flag, other errors (500, 503) keep today’s page', async () => {
    window.localStorage.setItem('p24_smart404', '1');
    for (const status of [500, 503, undefined]) {
      const { unmount } = render(
        <Smart404Gate statusCode={status} withLayout>
          <Today />
        </Smart404Gate>,
      );
      await waitFor(() => expect(screen.getByTestId('today')).toBeInTheDocument());
      expect(screen.queryByTestId('smart404-preview')).toBeNull();
      unmount();
    }
  });
});
