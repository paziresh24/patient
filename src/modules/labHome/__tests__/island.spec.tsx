/** Deferred islands (islands/island.tsx): server HTML kept until the gate opens, then hydrated in place; an early click is replayed. */
import { act } from '@testing-library/react';
import { useState } from 'react';
import { hydrateRoot } from 'react-dom/client';

const Button = () => {
  const [open, setOpen] = useState(false);
  return (
    <button data-testid="menu" onClick={() => setOpen(o => !o)}>
      {open ? 'باز' : 'بسته'}
    </button>
  );
};

const load = jest.fn(async () => ({ default: Button }));

describe('createIsland', () => {
  it('renders on the server, waits for its gate, hydrates and replays the early click', async () => {
    const { createIsland, ISLAND_CAPTURE_JS, openIsland, startIslands } = await import('../islands/island');
    const MenuIsland = createIsland<{}>('menu', load);
    const Page = () => (
      <div>
        <MenuIsland />
      </div>
    );

    // the server's HTML: the island's markup inside a resolved Suspense boundary (`<!--$-->`), as React's server renderer writes it
    const html = `<div><div data-island="menu" style="display:contents"><!--$--><button data-testid="menu">بسته</button><!--/$--></div></div>`;
    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.appendChild(container);
    // the inline script runs before any bundle
    // eslint-disable-next-line no-new-func
    new Function(ISLAND_CAPTURE_JS)();

    await act(async () => {
      hydrateRoot(container, <Page />);
    });
    startIslands([]);
    expect(load).not.toHaveBeenCalled();
    const button = container.querySelector('[data-testid=menu]') as HTMLButtonElement;
    expect(button.textContent).toBe('بسته');

    // a tap before the code is there: swallowed (React would drop it), recorded, and it opens the gate
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(button.textContent).toBe('بسته');
    for (let i = 0; i < 20 && button.textContent !== 'باز'; i++) {
      await act(async () => {
        await new Promise(r => setTimeout(r, 25));
      });
    }
    expect(load).toHaveBeenCalledTimes(1);
    // same DOM node (hydration adopted it), and the replayed click reached the island
    expect(container.querySelector('[data-testid=menu]')).toBe(button);
    expect(button.textContent).toBe('باز');
    expect(container.querySelector('[data-island=menu]')?.hasAttribute('data-island-ready')).toBe(true);

    // after hydration clicks go straight through
    act(() => button.click());
    expect(button.textContent).toBe('بسته');
    openIsland('menu');
  });
});
