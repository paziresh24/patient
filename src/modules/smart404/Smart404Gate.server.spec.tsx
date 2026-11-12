/**
 * @jest-environment node
 */
import { renderToString } from 'react-dom/server';
import { Smart404Gate } from './Smart404Gate';

jest.mock('next/dynamic', () => () => () => <div data-testid="smart404-preview" />);

const Today = () => <div>404 | This page could not be found.</div>;

describe('Smart404Gate on the server', () => {
  it('renders today’s error page byte for byte: the flag never reaches the server', () => {
    for (const status of [404, 410, 500]) {
      const html = renderToString(
        <Smart404Gate statusCode={status} withLayout>
          <Today />
        </Smart404Gate>,
      );
      expect(html).toBe(renderToString(<Today />));
    }
  });
});
