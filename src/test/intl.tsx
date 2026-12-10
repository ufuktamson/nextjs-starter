import { render, type RenderResult } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';

import coreMessages from '../../messages/en.json';

/** Renders a Client Component with English messages (core plus the given feature messages). */
export function renderWithIntl(
  ui: ReactElement,
  featureMessages: Record<string, unknown> = {},
  locale = 'en',
): RenderResult {
  return render(
    <NextIntlClientProvider locale={locale} messages={{ ...coreMessages, ...featureMessages }}>
      {ui}
    </NextIntlClientProvider>,
  );
}
