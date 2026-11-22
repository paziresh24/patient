import { render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import axios from 'axios';
import { ApiRequest } from './api-request';

jest.mock('@plasmicapp/host', () => ({ useSelector: () => undefined }));
jest.mock('axios', () => ({
  __esModule: true,
  default: { get: jest.fn(() => Promise.resolve({ data: {} })), post: jest.fn(() => Promise.resolve({ data: {} })), isAxiosError: () => false },
}));
const post = (axios as any).post as jest.Mock;
const get = (axios as any).get as jest.Mock;

const request = (url: string, method: 'GET' | 'POST') => (
  <ApiRequest url={url} method={method} params={undefined as any} body={method === 'POST' ? { slug: 'dr-x' } : undefined} loadingDisplay={null} errorDisplay={null}>
    <span>ok</span>
  </ApiRequest>
);

// The search -> profile navigation preview mounts a ProfileHead, the real page mounts a second one ~0.3s later.
// The first request is already finished by then, so a second mount used to send it again.
it('a second ApiRequest mounting right after the first one finished reuses the isBookmark result', async () => {
  post.mockClear();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const first = render(<QueryClientProvider client={client}>{request('https://www.paziresh24.com/api/isBookmark', 'POST')}</QueryClientProvider>);
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  await new Promise(r => setTimeout(r, 50));
  const second = render(<QueryClientProvider client={client}>{request('https://www.paziresh24.com/api/isBookmark', 'POST')}</QueryClientProvider>);
  await new Promise(r => setTimeout(r, 50));
  expect(post).toHaveBeenCalledTimes(1);
  first.unmount();
  second.unmount();
});

it('other requests keep refetching on a later mount (behaviour unchanged)', async () => {
  get.mockClear();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const first = render(<QueryClientProvider client={client}>{request('https://www.paziresh24.com/api/other', 'GET')}</QueryClientProvider>);
  await waitFor(() => expect(get).toHaveBeenCalledTimes(1));
  await new Promise(r => setTimeout(r, 50));
  render(<QueryClientProvider client={client}>{request('https://www.paziresh24.com/api/other', 'GET')}</QueryClientProvider>);
  await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  first.unmount();
});
