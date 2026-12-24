// apps/web/tests/auth.test.tsx — one auth subscription (not one per keystroke), an accessible sign-in dialog,
// and the environment values. Also the real Pusher teardown, with the pusher-js module replaced.
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App.tsx';
import { renderWithRouter } from './router.tsx';
import { describeAuthError } from '../src/auth/authClient.ts';
import { readWebConfig } from '../src/env.ts';
import { createPusherSource } from '../src/feed/realtime.ts';
import { fakeApi, fakeAuth } from './fakes.ts';

const pusherCalls: string[] = [];
const pusherOptions: unknown[] = [];
vi.mock('pusher-js', () => ({
  default: class {
    constructor(_key: string, options: unknown) {
      pusherOptions.push(options);
    }
    subscribe(name: string) {
      pusherCalls.push(`subscribe ${name}`);
      return {
        bind: (event: string) => pusherCalls.push(`bind ${event}`),
        unbind_all: () => pusherCalls.push('unbind_all'),
      };
    }
    unsubscribe(name: string) {
      pusherCalls.push(`unsubscribe ${name}`);
    }
    disconnect() {
      pusherCalls.push('disconnect');
    }
  },
}));

beforeEach(() => {
  pusherCalls.length = 0;
  pusherOptions.length = 0;
});

async function openDialog() {
  vi.stubGlobal('fetch', fakeApi().fetchMock);
  const auth = fakeAuth();
  const events = userEvent.setup();
  const view = renderWithRouter(<App auth={auth.client} realtime={null} />);
  await events.click(screen.getByRole('button', { name: 'Sign in' }));
  return { auth, events, view };
}

describe('authentication hygiene (no subscription per keystroke)', () => {
  it('subscribes to the auth state once, while the user types a whole form', async () => {
    const { auth, events, view } = await openDialog();
    await events.type(screen.getByLabelText('Email'), 'alice@example.com');
    await events.type(screen.getByLabelText('Password'), 'correct horse');
    expect(auth.client.subscribe).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(auth.listeners.size).toBe(0);
  });
});

describe('sign-in dialog', () => {
  it('is a modal dialog named by its heading, with labelled fields', async () => {
    await openDialog();
    expect(screen.getByRole('dialog', { name: 'Sign in' })).toHaveAttribute('open');
    expect(screen.getByLabelText('Email')).toHaveAttribute('autocomplete', 'email');
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
  });

  it('validates with the shared schema on submit, focuses the first wrong field and calls nothing', async () => {
    const { auth, events } = await openDialog();
    await events.type(screen.getByLabelText('Email'), 'nope');
    await events.keyboard('{Enter}'); // a native form submit
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Enter a valid email address.');
    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(auth.client.signIn).not.toHaveBeenCalled();
  });

  it('moves the focus to the wrong field when the form was sent from another one', async () => {
    const { events } = await openDialog();
    await events.type(screen.getByLabelText('Password'), 'correct horse');
    await events.keyboard('{Enter}');
    expect(screen.getByLabelText('Email')).toHaveFocus();
  });

  it('sends one sign-in request however often Enter is pressed while it runs', async () => {
    const { auth, events } = await openDialog();
    auth.client.signIn.mockImplementation(() => new Promise<void>(() => {}));
    await events.type(screen.getByLabelText('Email'), 'alice@example.com');
    await events.type(screen.getByLabelText('Password'), 'correct horse');
    await events.keyboard('{Enter}');
    await events.keyboard('{Enter}');
    expect(auth.client.signIn).toHaveBeenCalledTimes(1);
  });

  it('signs in, closes and shows the account', async () => {
    const { auth, events } = await openDialog();
    await events.type(screen.getByLabelText('Email'), 'alice@example.com');
    await events.type(screen.getByLabelText('Password'), 'correct horse');
    await events.keyboard('{Enter}');
    expect(auth.client.signIn).toHaveBeenCalledWith('alice@example.com', 'correct horse');
    expect(await screen.findByRole('region', { name: 'Account' })).toHaveTextContent('Alice');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows a readable message when signing in fails, and stays open', async () => {
    const { auth, events } = await openDialog();
    auth.client.signIn.mockRejectedValueOnce({ code: 'auth/invalid-credential' });
    await events.type(screen.getByLabelText('Email'), 'alice@example.com');
    await events.type(screen.getByLabelText('Password'), 'wrong password');
    await events.keyboard('{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is not correct.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('can create an account instead', async () => {
    const { auth, events } = await openDialog();
    await events.click(screen.getByRole('button', { name: 'No account yet? Create one' }));
    expect(screen.getByRole('dialog', { name: 'Create an account' })).toBeInTheDocument();
    await events.type(screen.getByLabelText('Email'), 'new@example.com');
    await events.type(screen.getByLabelText('Password'), 'long enough');
    await events.keyboard('{Enter}');
    expect(auth.client.signUp).toHaveBeenCalledTimes(1);
    expect(auth.client.signIn).not.toHaveBeenCalled();
  });

  it('Cancel closes it, and signing out returns to the visitor view', async () => {
    const { events } = await openDialog();
    await events.click(screen.getByRole('button', { name: 'Cancel' }));
    await act(() => new Promise((resolve) => setTimeout(resolve, 5)));
    expect(screen.queryByRole('dialog')).toBeNull();
    await events.click(screen.getByRole('button', { name: 'Sign in' }));
    await events.type(screen.getByLabelText('Email'), 'alice@example.com');
    await events.type(screen.getByLabelText('Password'), 'correct horse');
    await events.keyboard('{Enter}');
    await events.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('maps unknown errors to a generic sentence', () => {
    expect(describeAuthError(new Error('internal: project abc123 quota'))).toBe('Signing in failed.');
  });
});

describe('readWebConfig', () => {
  it('turns signing in and live updates off when nothing is set', () => {
    expect(readWebConfig({})).toEqual({ firebase: null, pusher: null, sentry: null });
    expect(readWebConfig({ VITE_FIREBASE_API_KEY: '', VITE_PUSHER_KEY: '' })).toEqual({ firebase: null, pusher: null, sentry: null });
  });

  it('reads the Firebase and Pusher values', () => {
    const config = readWebConfig({ VITE_FIREBASE_API_KEY: 'k', VITE_FIREBASE_PROJECT_ID: 'demo', VITE_PUSHER_KEY: 'p', VITE_PUSHER_HOST: '127.0.0.1', VITE_PUSHER_PORT: '6001' });
    expect(config.firebase).toEqual({ apiKey: 'k', projectId: 'demo', authDomain: 'demo.firebaseapp.com', emulatorUrl: undefined });
    expect(config.pusher).toEqual({ key: 'p', cluster: 'ap1', host: '127.0.0.1', port: 6001 });
  });
});

describe('createPusherSource (real teardown calls)', () => {
  it('unbinds, unsubscribes and disconnects', () => {
    const stop = createPusherSource({ key: 'k', cluster: 'ap1', host: undefined, port: undefined }).subscribe(() => {});
    stop();
    expect(pusherCalls).toEqual(['subscribe pulse', 'bind post.inserted', 'bind reel.inserted', 'bind petition.updated', 'bind match.inserted', 'bind reaction.inserted', 'unbind_all', 'unsubscribe pulse', 'disconnect']);
    expect(pusherOptions[0]).toEqual({ cluster: 'ap1' });
  });

  it('points at a local server only when a host is given', () => {
    createPusherSource({ key: 'k', cluster: 'ap1', host: '127.0.0.1', port: 6001 }).subscribe(() => {});
    expect(pusherOptions[0]).toMatchObject({ wsHost: '127.0.0.1', wsPort: 6001, forceTLS: false });
  });
});
