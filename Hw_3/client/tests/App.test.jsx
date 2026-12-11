import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { describe, expect, it } from 'vitest';
import App from '../src/App.jsx';
import { fakeServices, message } from './fakes.js';

const show = async (options) => {
  const fake = fakeServices(options);
  const view = render(
    <StrictMode>
      <App services={fake.services} />
    </StrictMode>
  );
  await act(async () => {});
  return { ...fake, view };
};
const bubbles = () => screen.queryAllByRole('listitem').filter((item) => item.classList.contains('chat-bubble'));
const texts = () => bubbles().map((item) => item.querySelector('.chat-text').textContent);
const emit = (realtime, room, data) => act(async () => realtime.live()[0].emit(`private-room-${room}`, 'chat-message', data));

describe('sign-in', () => {
  it('opens no socket and reads nothing before somebody signs in', async () => {
    const { realtime, api } = await show({ user: null });
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeInTheDocument();
    expect(realtime.clients).toHaveLength(0);
    expect(api.history).not.toHaveBeenCalled();
  });

  it('closes the socket on sign-out', async () => {
    const { realtime } = await show();
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(realtime.live()).toHaveLength(0);
  });

  it('says what is missing in an unconfigured build', () => {
    render(<App services={null} missing={['VITE_PUSHER_KEY']} />);
    expect(screen.getByText(/VITE_PUSHER_KEY/)).toBeInTheDocument();
  });
});

describe('the socket', () => {
  it('stays the same one across 20 messages and a room switch, and is closed on unmount', async () => {
    const { realtime, view } = await show();
    const [client] = realtime.live();
    const created = realtime.clients.length; // StrictMode mounts twice; the first socket is already closed
    const subscribed = client.subscribe.mock.calls.length;
    for (let number = 1; number <= 20; number += 1) await emit(realtime, 'appeal', message('appeal', `n${number}`));
    expect(bubbles()).toHaveLength(20);
    expect(client.subscribe).toHaveBeenCalledTimes(subscribed);

    await userEvent.click(screen.getByRole('button', { name: /Hen Ho/ }));
    expect([...client.channels.keys()]).toEqual(['private-room-tactical']);
    expect(client.unsubscribe).toHaveBeenCalledWith('private-room-appeal');
    expect(realtime.clients).toHaveLength(created);
    expect(realtime.live()).toEqual([client]);

    view.unmount();
    expect(client.disconnect).toHaveBeenCalled();
    expect(client.channels.size).toBe(0);
  });

  it('reads the history again after a reconnect and shows each message once', async () => {
    const first = message('appeal', 'before');
    const { realtime, api } = await show({ history: { appeal: [first] } });
    api.history.mockResolvedValue([first, message('appeal', 'sent while offline')]);
    await act(async () => realtime.live()[0].emit('private-room-appeal', 'pusher:subscription_succeeded'));
    expect(texts()).toEqual(['before', 'sent while offline']);
  });

  it('keeps the rooms apart', async () => {
    const { realtime } = await show({ history: { tactical: [message('tactical', 'only tactical')] } });
    await emit(realtime, 'appeal', message('appeal', 'only appeal'));
    expect(texts()).toEqual(['only appeal']);
    await userEvent.click(screen.getByRole('button', { name: /Hen Ho/ }));
    expect(texts()).toEqual(['only tactical']);
  });
});

describe('sending', () => {
  const input = () => screen.getByLabelText('Message to Community Appeal Hub');

  it('shows my message once, even when the channel delivers it too', async () => {
    const { api, realtime } = await show();
    await userEvent.type(input(), '  hello  {Enter}');
    const sent = await api.send.mock.results[0].value;
    await emit(realtime, 'appeal', sent);
    expect(bubbles()).toHaveLength(1);
    expect(within(bubbles()[0]).getByText('You')).toBeInTheDocument();
    expect(input()).toHaveValue('');
  });

  it('keeps the text after a failure and retries with the same clientId', async () => {
    const { api } = await show();
    api.send.mockRejectedValueOnce(new Error('You are sending too fast.'));
    await userEvent.type(input(), 'hello{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('Not sent: You are sending too fast.');
    expect(input()).toHaveValue('hello');
    await userEvent.type(input(), '{Enter}');
    expect(api.send.mock.calls[1][1].clientId).toBe(api.send.mock.calls[0][1].clientId);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows markup as text', async () => {
    const { realtime, view } = await show();
    await emit(realtime, 'appeal', message('appeal', '<img src=x onerror=alert(1)>'));
    expect(view.container.querySelector('img')).toBeNull();
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
  });
});

describe('the drawer', () => {
  it('keeps its state on the toggle button and closes with Escape', async () => {
    await show();
    const toggle = screen.getByRole('button', { name: 'Rooms' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await userEvent.tab();
    await userEvent.keyboard('{Escape}');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();
  });

  it('closes after a room is chosen', async () => {
    await show();
    const toggle = screen.getByRole('button', { name: 'Rooms' });
    await userEvent.click(toggle);
    await userEvent.click(screen.getByRole('button', { name: /Hen Ho/ }));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('heading', { level: 2, name: 'Hen Ho Nhung Khong Yeu' })).toBeInTheDocument();
  });
});
