// Composition root: registers each feature's translations. Optional modules are tagged.
import { loadCoreMessages, type MessageLoader } from '@/core/i18n';
import { loadAuthMessages } from '@/features/auth'; // @module auth
import { loadFeedbackMessages } from '@/features/feedback';
import { loadHomeMessages } from '@/features/home';
import { loadSettingsMessages } from '@/features/settings';
import { loadStatusMessages } from '@/features/status'; // @module query
import { loadTipsMessages } from '@/features/tips'; // @module state
import { loadUploadsMessages } from '@/features/uploads'; // @module uploads

export const messageLoaders: MessageLoader[] = [
  loadCoreMessages,
  loadHomeMessages,
  loadSettingsMessages,
  loadFeedbackMessages,
  loadAuthMessages, // @module auth
  loadStatusMessages, // @module query
  loadTipsMessages, // @module state
  loadUploadsMessages, // @module uploads
];
