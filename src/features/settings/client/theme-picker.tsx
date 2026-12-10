'use client';

import { useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import { useSyncExternalStore } from 'react';

import { Label } from '@/core/ui/label';
import { RadioGroup, RadioGroupItem } from '@/core/ui/radio-group';

const THEMES = ['light', 'dark', 'system'] as const;
const subscribe = () => () => undefined;

/** Light, dark or system theme. The stored choice is only known after hydration. */
export function ThemePicker({ labelledBy }: { labelledBy: string }) {
  const t = useTranslations('Settings');
  const { theme, setTheme } = useTheme();
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const labels = { light: t('themeLight'), dark: t('themeDark'), system: t('themeSystem') };

  return (
    <RadioGroup
      aria-labelledby={labelledBy}
      value={hydrated ? (theme ?? 'system') : ''}
      onValueChange={setTheme}
      className="flex flex-wrap gap-4"
    >
      {THEMES.map((value) => (
        <div key={value} className="flex items-center gap-2">
          <RadioGroupItem value={value} id={`theme-${value}`} />
          <Label htmlFor={`theme-${value}`}>{labels[value]}</Label>
        </div>
      ))}
    </RadioGroup>
  );
}
