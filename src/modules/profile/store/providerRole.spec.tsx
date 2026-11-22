import React from 'react';
import { renderToString } from 'react-dom/server';
import { ProviderRoleContext, useCurrentProviderRole, useProviderRoleStore } from './providerRole';

const nurse = { role: 'nurse' as const, fieldKey: 'nursing' as const, fieldLabel: 'پرستاری' };
const Probe = ({ slug }: { slug: string }) => <i>{useCurrentProviderRole(slug)?.role ?? 'none'}</i>;

describe('useCurrentProviderRole', () => {
  beforeEach(() => useProviderRoleStore.setState({ slug: undefined, role: null }));

  it('server render: the page context gives the role on the first render (badge in the HTML)', () => {
    const html = renderToString(
      <ProviderRoleContext.Provider value={{ slug: 'a', role: nurse }}>
        <Probe slug="a" />
      </ProviderRoleContext.Provider>,
    );
    expect(html).toContain('nurse');
  });

  it('context of another slug is never used', () => {
    const html = renderToString(
      <ProviderRoleContext.Provider value={{ slug: 'a', role: nurse }}>
        <Probe slug="b" />
      </ProviderRoleContext.Provider>,
    );
    expect(html).toContain('none');
  });

  it('no context → the store, matched by slug', () => {
    useProviderRoleStore.setState({ slug: 'a', role: nurse });
    expect(renderToString(<Probe slug="a" />)).toContain('nurse');
    expect(renderToString(<Probe slug="b" />)).toContain('none');
  });
});
