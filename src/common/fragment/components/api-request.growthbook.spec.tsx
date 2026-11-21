import { render, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import axios from 'axios';
import { ApiRequest } from './api-request';

let mockGrowthbook: { isReady: boolean } = { isReady: false };
jest.mock('@plasmicapp/host', () => ({
  useSelector: (name: string) => (name === 'Growthbook' ? mockGrowthbook : undefined),
}));
jest.mock('axios', () => ({
  __esModule: true,
  default: { get: jest.fn(() => Promise.resolve({ data: {} })), post: jest.fn(() => Promise.resolve({ data: {} })), isAxiosError: () => false },
}));
const post = (axios as any).post as jest.Mock;

const tree = (client: QueryClient) => (
  <QueryClientProvider client={client}>
    <ApiRequest url="https://www.paziresh24.com/api/isBookmark" method="POST" params={undefined as any} body={{ slug: 'dr-x' }} loadingDisplay={null} errorDisplay={null}>
      <span>ok</span>
    </ApiRequest>
  </QueryClientProvider>
);

it('GrowthBook becoming ready after mount does not send the request a second time', async () => {
  post.mockClear();
  mockGrowthbook = { isReady: false };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(tree(client));
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  mockGrowthbook = { isReady: true };
  await act(async () => {
    view.rerender(tree(client));
  });
  await act(async () => {});
  expect(post).toHaveBeenCalledTimes(1);
});
