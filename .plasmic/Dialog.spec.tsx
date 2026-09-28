import { fireEvent, render } from '@testing-library/react';
import * as React from 'react';
import Dialog from './Dialog';

jest.mock('./plasmic/fragment_design_system/PlasmicDialog', () => ({
  __esModule: true,
  PlasmicDialog: (props: any) => <div data-testid="real">{props.open ? 'open' : 'closed'}</div>,
}));

// Like Plasmic's Chip/Button: forwards props (Slot's attributes and onClick) to its root.
const Trigger = (props: any) => (
  <button className="chip" {...props}>
    مشاوره
  </button>
);

describe('Dialog — lazy until first opened', () => {
  it('renders only the trigger, with the Radix closed-trigger attributes', () => {
    const { container, queryByTestId } = render(<Dialog open={false} onOpenChange={() => undefined} trigger={<Trigger />} />);
    expect(queryByTestId('real')).toBeNull();
    const el = container.firstElementChild!;
    expect(el.className).toBe('chip');
    expect(el.getAttribute('type')).toBe('button');
    expect(el.getAttribute('aria-haspopup')).toBe('dialog');
    expect(el.getAttribute('aria-expanded')).toBe('false');
    expect(el.getAttribute('data-state')).toBe('closed');
  });

  it('opens through onOpenChange(true), then stays on the real dialog after closing', () => {
    const Host = () => {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <Dialog open={open} onOpenChange={setOpen} trigger={<Trigger />} />
          <button onClick={() => setOpen(false)}>close</button>
        </>
      );
    };
    const { getByText, getByTestId } = render(<Host />);
    fireEvent.click(getByText('مشاوره'));
    expect(getByTestId('real').textContent).toBe('open');
    fireEvent.click(getByText('close'));
    expect(getByTestId('real').textContent).toBe('closed');
  });

  it('does not open when the trigger prevents default (same as Radix composeEventHandlers)', () => {
    const onOpenChange = jest.fn();
    const { getByText } = render(
      <Dialog open={false} onOpenChange={onOpenChange} trigger={<button onClick={e => e.preventDefault()}>x</button>} />,
    );
    fireEvent.click(getByText('x'));
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('falls back to the real dialog when uncontrolled or when the trigger is a Fragment', () => {
    const uncontrolled = render(<Dialog trigger={<Trigger />} />);
    expect(uncontrolled.queryByTestId('real')).not.toBeNull();
    uncontrolled.unmount();
    const fragment = render(<Dialog open={false} trigger={<><Trigger /></>} />);
    expect(fragment.queryByTestId('real')).not.toBeNull();
  });

  it('renders nothing for noTrigger while closed', () => {
    const { container } = render(<Dialog open={false} noTrigger trigger={<Trigger />} />);
    expect(container.innerHTML).toBe('');
  });
});
