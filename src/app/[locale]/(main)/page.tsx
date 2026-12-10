import type { ReactNode } from 'react';

import { HomePage } from '@/features/home';

export default function Page() {
  const sections: ReactNode[] = [];
  return <HomePage>{sections}</HomePage>;
}
