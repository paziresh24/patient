const load = () => {
  let mods: { ids: typeof import('./ids'); registry: typeof import('./registry') };
  jest.isolateModules(() => {
    mods = { ids: require('./ids'), registry: require('./registry') };
  });
  return mods!;
};

const fakeAgent = () => ({ setUserContext: jest.fn(), addLabels: jest.fn() } as any);

describe('RUM identifiers', () => {
  it('queues ids set before the agent starts and replays them in order', () => {
    const { ids, registry } = load();
    const agent = fakeAgent();
    ids.setRumUser(42);
    ids.setRumBook(123456);
    expect(agent.setUserContext).not.toHaveBeenCalled();
    registry.setRumAgent(agent);
    expect(agent.setUserContext).toHaveBeenCalledWith({ id: '42' });
    // Always a string: a numeric label would land in numeric_labels.book_id instead.
    expect(agent.addLabels).toHaveBeenCalledWith({ book_id: '123456' });
  });

  it('clears the user on logout and ignores an empty book id', () => {
    const { ids, registry } = load();
    const agent = fakeAgent();
    registry.setRumAgent(agent);
    ids.setRumUser(undefined);
    ids.setRumBook(undefined);
    ids.setRumBook('');
    expect(agent.setUserContext).toHaveBeenCalledWith({});
    expect(agent.addLabels).not.toHaveBeenCalled();
  });

  it('labels the device once setTerminal has issued it, before or after the agent starts', () => {
    const { ids, registry } = load();
    const agent = fakeAgent();
    ids.setRumTerminal('clinic-6ac77cf3071526.03962750');
    registry.setRumAgent(agent);
    ids.setRumTerminal(undefined);
    ids.setRumTerminal('');
    expect(agent.addLabels).toHaveBeenCalledTimes(1);
    expect(agent.addLabels).toHaveBeenCalledWith({ terminal_id: 'clinic-6ac77cf3071526.03962750' });
  });

  it('keeps at most 50 queued calls while the agent is down', () => {
    const { ids, registry } = load();
    const agent = fakeAgent();
    for (let i = 1; i <= 80; i++) ids.setRumBook(i);
    registry.setRumAgent(agent);
    expect(agent.addLabels).toHaveBeenCalledTimes(50);
  });

  it('never throws when the agent does', () => {
    const { ids, registry } = load();
    const agent = fakeAgent();
    agent.setUserContext.mockImplementation(() => {
      throw new Error('boom');
    });
    registry.setRumAgent(agent);
    expect(() => ids.setRumUser(1)).not.toThrow();
  });
});
