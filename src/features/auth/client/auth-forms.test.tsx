import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '@/test/intl';
import { testLocale } from '@/test/locales';

import messages from '../messages/en.json';
import type { AuthActionResult } from '../schemas';
import { RegisterForm } from './register-form';
import { SignInForm } from './sign-in-form';
import { SignOutButton } from './sign-out-button';

type Action = (input: Record<string, string>) => Promise<AuthActionResult>;

describe('SignInForm', () => {
  it('validates in the browser before calling the Server Action', async () => {
    const action = vi.fn<Action>();
    renderWithIntl(<SignInForm action={action} returnTo="/account" />, messages);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter your email address.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
  });

  it('sends the return path and shows the translated failure', async () => {
    const action = vi.fn<Action>(() =>
      Promise.resolve({ status: 'error', failure: 'invalidCredentials' }),
    );
    renderWithIntl(<SignInForm action={action} returnTo="/tr/account" />, messages);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Email'), 'demo@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The email or password is incorrect.',
    );
    expect(action.mock.calls[0]?.[0]).toMatchObject({ returnTo: '/tr/account' });
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'current-password');
  });

  it('shows an outage passed in by the page, and a network failure of the action', async () => {
    renderWithIntl(
      <SignInForm
        action={() => Promise.reject(new Error('offline'))}
        returnTo="/"
        initialFailure="unavailable"
      />,
      messages,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('unavailable');
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Email'), 'demo@example.com');
    await user.type(screen.getByLabelText('Password'), 'demo-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('unavailable');
  });
});

describe('RegisterForm', () => {
  it('describes the password rule and shows server field errors on the field', async () => {
    const action = vi.fn<Action>(() =>
      Promise.resolve({ status: 'invalid', fieldErrors: { email: 'emailTaken' } }),
    );
    renderWithIntl(<RegisterForm action={action} returnTo="/" />, messages);
    const password = screen.getByLabelText('Password');
    expect(password).toHaveAccessibleDescription('At least 12 characters.');
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Display name'), 'Ada');
    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(password, 'short');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Use at least 12 characters.')).toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
    await user.clear(password);
    await user.type(password, 'correct-horse-battery');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(
      await screen.findByText('An account with this email already exists.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('SignOutButton', () => {
  it('is a real form that carries the current locale', () => {
    renderWithIntl(<SignOutButton action={() => Promise.resolve()} />, messages, testLocale);
    const button = screen.getByRole('button', { name: 'Sign out' });
    const form = button.closest('form');
    expect(form).not.toBeNull();
    expect(new FormData(form!).get('locale')).toBe(testLocale);
  });
});
