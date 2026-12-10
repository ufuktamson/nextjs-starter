import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from 'next-themes';
import { afterEach, describe, expect, it } from 'vitest';

import { renderWithIntl } from '@/test/intl';

import messages from '../messages/en.json';
import { ThemePicker } from './theme-picker';

afterEach(() => {
  localStorage.clear();
  document.documentElement.className = '';
});

function renderPicker() {
  renderWithIntl(
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <h2 id="theme-heading">Theme</h2>
      <ThemePicker labelledBy="theme-heading" />
    </ThemeProvider>,
    messages,
  );
}

describe('ThemePicker', () => {
  it('selects the system theme by default', async () => {
    renderPicker();
    expect(screen.getByRole('radiogroup', { name: 'Theme' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'System' })).toBeChecked();
    });
  });

  it('applies and stores the chosen theme', async () => {
    renderPicker();
    await userEvent.setup().click(screen.getByRole('radio', { name: 'Dark' }));
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked();
    await waitFor(() => {
      expect(document.documentElement).toHaveClass('dark');
    });
    expect(localStorage.getItem('theme')).toBe('dark');
  });

  it('restores a stored theme', async () => {
    localStorage.setItem('theme', 'light');
    renderPicker();
    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked();
    });
  });
});
