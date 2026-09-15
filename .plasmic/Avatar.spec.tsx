import { render } from '@testing-library/react';
import * as React from 'react';
import Avatar from './Avatar';

jest.mock('next/router', () => ({
  useRouter: () => ({ pathname: '/dr/[slug]', asPath: '/dr/test-doctor' }),
}));

jest.mock('./plasmic/fragment_design_system/PlasmicAvatar', () => ({
  __esModule: true,
  PlasmicAvatar: (props: any) => <div data-testid="img-props">{JSON.stringify({ loading: props.img?.loading, hasOnError: typeof props.img?.onError === 'function' })}</div>,
}));

describe('Avatar — doctor profile image fallback', () => {
  it('forwards onImageError to the inner img and keeps eager LCP attrs', () => {
    const onImageError = jest.fn();
    const { getByTestId } = render(
      <Avatar src="https://pic.paziresh24.com/api/image/1" alt="دکتر تست" onImageError={onImageError} />,
    );
    const received = JSON.parse(getByTestId('img-props').textContent ?? '{}');
    expect(received.loading).toBe('eager');
    expect(received.hasOnError).toBe(true);
  });
});
