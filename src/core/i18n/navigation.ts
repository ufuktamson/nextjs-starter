import { createNavigation } from 'next-intl/navigation';

import { routing } from './routing';

/**
 * Locale-aware replacements for next/link and next/navigation. Use these in app code; export
 * further helpers from createNavigation (useRouter, redirect, getPathname) when a feature needs them.
 */
export const { Link, usePathname, getPathname } = createNavigation(routing);
