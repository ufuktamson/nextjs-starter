import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { site } from '@/core/config/site';
import { renderWithIntl } from '@/test/intl';

import messages from '../messages/en.json';
import { useTipsStore } from '../store';
import { RestoreTips } from './restore-tips';
import { TipsBanner } from './tips-banner';

const STORAGE_KEY = `${site.cookiePrefix}-tips`;

beforeEach(async () => {
  localStorage.clear();
  useTipsStore.setState({ dismissed: [] });
  await useTipsStore.persist.rehydrate();
});
afterEach(() => {
  localStorage.clear();
});

function renderBoth() {
  renderWithIntl(
    <>
      <TipsBanner />
      <RestoreTips />
    </>,
    messages,
  );
}

describe('tips (shared, persisted client state)', () => {
  it('dismisses a tip, persists it, and lets Settings restore it', async () => {
    renderBoth();
    const user = userEvent.setup();
    expect(await screen.findAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'No dismissed tips' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /Dismiss tip: Pick a light/ }));
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')).toMatchObject({
      state: { dismissed: ['theme'] },
    });

    await user.click(screen.getByRole('button', { name: 'Show 1 dismissed tip again' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  it('hides the banner when every tip is dismissed', async () => {
    renderBoth();
    const user = userEvent.setup();
    expect(await screen.findByRole('region', { name: 'Tips' })).toBeInTheDocument();
    for (const name of [/Change the language/, /Pick a light/, /feedback form/]) {
      await user.click(
        await screen.findByRole('button', { name: new RegExp(`Dismiss tip: .*${name.source}`) }),
      );
    }
    expect(screen.queryByRole('region', { name: 'Tips' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Show 3 dismissed tips again' })).toBeEnabled();
  });

  it('restores dismissals stored by an earlier visit', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { dismissed: ['language', 'feedback'] }, version: 1 }),
    );
    await act(() => useTipsStore.persist.rehydrate());
    renderBoth();
    await waitFor(() => {
      expect(screen.getAllByRole('listitem')).toHaveLength(1);
    });
    expect(screen.getByRole('listitem')).toHaveTextContent('Pick a light');
  });
});
