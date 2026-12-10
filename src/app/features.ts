// Composition root: registers each feature's translations. Optional modules are tagged.
import { loadCoreMessages, type MessageLoader } from '@/core/i18n';
import { loadAuthMessages } from '@/features/auth'; // @module auth
import { loadFeedbackMessages } from '@/features/feedback';
import { loadHomeMessages } from '@/features/home';
import { loadSettingsMessages } from '@/features/settings';

export const messageLoaders: MessageLoader[] = [
  loadCoreMessages,
  loadHomeMessages,
  loadSettingsMessages,
  loadFeedbackMessages,
  loadAuthMessages, // @module auth
];
