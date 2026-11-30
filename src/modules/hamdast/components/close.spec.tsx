import React from 'react';
import { render } from '@testing-library/react';
import { HAMDAST_CLOSE_MESSAGE_EVENT, HAMDAST_CLOSE_VARDAST_EVENT, HamdastClose, isPrescriptionCloseMessage } from './close';

describe('HamdastClose', () => {
  it('closes modal and dispatches vardast close on HAMDAST_CLOSE', () => {
    const onClose = jest.fn();
    const onVardastClose = jest.fn();
    window.addEventListener(HAMDAST_CLOSE_VARDAST_EVENT, onVardastClose);

    render(<HamdastClose onClose={onClose} closeVardast />);

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://widget.drsaberghadim.ir',
        data: { hamdast: { event: HAMDAST_CLOSE_MESSAGE_EVENT } },
      }),
    );

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onVardastClose).toHaveBeenCalledTimes(1);

    window.removeEventListener(HAMDAST_CLOSE_VARDAST_EVENT, onVardastClose);
  });

  it('closes only the modal on trusted p24-prescription rx.close message', () => {
    const onClose = jest.fn();
    const onVardastClose = jest.fn();
    window.addEventListener(HAMDAST_CLOSE_VARDAST_EVENT, onVardastClose);

    render(<HamdastClose onClose={onClose} closeVardast />);

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://prescription.paziresh24.com',
        data: { source: 'p24-prescription', v: 1, type: 'rx.close', reason: 'user' },
      }),
    );

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onVardastClose).not.toHaveBeenCalled();

    window.removeEventListener(HAMDAST_CLOSE_VARDAST_EVENT, onVardastClose);
  });

  it('ignores non-close prescription events and untrusted origins', () => {
    expect(
      isPrescriptionCloseMessage({
        origin: 'https://prescription.paziresh24.com',
        data: { source: 'p24-prescription', v: 1, type: 'rx.submitted' },
      }),
    ).toBe(false);

    expect(
      isPrescriptionCloseMessage({
        origin: 'https://evil.example.com',
        data: { source: 'p24-prescription', v: 1, type: 'rx.close' },
      }),
    ).toBe(false);
  });
});
