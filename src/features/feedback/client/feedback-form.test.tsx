import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '@/test/intl';

import messages from '../messages/en.json';
import type { FeedbackInput, FeedbackResult } from '../schemas';
import { FeedbackForm } from './feedback-form';

function setup(action: (input: FeedbackInput) => Promise<FeedbackResult>) {
  renderWithIntl(<FeedbackForm action={action} />, messages);
  return userEvent.setup();
}

async function fillValid(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Name'), 'Ada');
  await user.type(screen.getByLabelText('Email'), 'ada@example.com');
  await user.selectOptions(screen.getByLabelText('Topic'), 'bug');
  await user.type(screen.getByLabelText('Message'), 'The settings page needs a reset.');
}

describe('FeedbackForm', () => {
  it('shows translated field errors and does not submit invalid input', async () => {
    const action = vi.fn<(input: FeedbackInput) => Promise<FeedbackResult>>();
    const user = setup(action);
    await user.type(screen.getByLabelText('Email'), 'nope');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Enter your name.')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(
      'Enter a valid email address.',
    );
    expect(action).not.toHaveBeenCalled();
  });

  it('submits valid input, confirms with the server reference and clears the form', async () => {
    const user = setup(() => Promise.resolve({ status: 'success', reference: 'a1b2c3d4' }));
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('status')).toHaveTextContent('reference a1b2c3d4');
    expect(screen.getByLabelText('Name')).toHaveValue('');
  });

  it('shows errors that only the server detected', async () => {
    const user = setup(() =>
      Promise.resolve({ status: 'invalid', fieldErrors: { message: 'messageTooLong' } }),
    );
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Use at most 1000 characters.')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByLabelText('Message')).toHaveFocus();
    });
  });

  it('reports a failed request without losing the input', async () => {
    const user = setup(() => Promise.reject(new Error('network down')));
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be sent');
    expect(screen.getByLabelText('Name')).toHaveValue('Ada');
  });
});
