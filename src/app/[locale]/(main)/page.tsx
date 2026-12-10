import type { ReactNode } from 'react';

import { HomePage } from '@/features/home';
import { ServiceStatus } from '@/features/status'; // @module query
import { TipsBanner } from '@/features/tips'; // @module state

export default function Page() {
  const sections: ReactNode[] = [];
  sections.push(<TipsBanner key="tips" />); // @module state
  sections.push(<ServiceStatus key="status" />); // @module query
  return <HomePage>{sections}</HomePage>;
}
