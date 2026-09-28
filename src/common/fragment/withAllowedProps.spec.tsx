import { render } from '@testing-library/react';
import pick from 'lodash/pick';
import { withAllowedProps } from './withAllowedProps';

const Probe = (props: Record<string, any>) => <div data-testid="probe">{JSON.stringify(props)}</div>;
const received = (el: HTMLElement) => JSON.parse(el.textContent ?? '{}');

describe('withAllowedProps', () => {
  it('matches the old Fragment output: pick(props, allowed) then variants, plus pass-through attrs', () => {
    const props = { title: 't', hidden: 'x', count: 2 };
    const variants = { size: 'small', title: 'from-variant' };
    const Wrapped = withAllowedProps(Probe, ['title', 'count']);
    const { getByTestId } = render(<Wrapped data-fragment-component="Card" fragmentInput={{ props, variants }} />);

    const old = { 'data-fragment-component': 'Card', ...{ ...pick(props, ['title', 'count']), ...variants } };
    expect(received(getByTestId('probe'))).toEqual(old);
  });

  it('adds extra allowed names (SearchResults also allows `overrides`)', () => {
    const Wrapped = withAllowedProps(Probe, ['a'], ['overrides']);
    const { getByTestId } = render(<Wrapped fragmentInput={{ props: { a: 1, overrides: { x: 1 }, b: 2 } }} />);
    expect(received(getByTestId('probe'))).toEqual({ a: 1, overrides: { x: 1 } });
  });

  it('works without variants', () => {
    const Wrapped = withAllowedProps(Probe, ['a']);
    const { getByTestId } = render(<Wrapped fragmentInput={{ props: { a: 1 } }} />);
    expect(received(getByTestId('probe'))).toEqual({ a: 1 });
  });
});
