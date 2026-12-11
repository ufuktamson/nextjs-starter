import type { ReactNode } from 'react';

import { Card, CardContent } from '@/core/ui/card';

export function AuthPage({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <section
      aria-labelledby="auth-title"
      className="mx-auto flex w-full max-w-md flex-col gap-5 py-4 sm:py-10"
    >
      <header className="flex flex-col gap-2">
        <h1 id="auth-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">
          {title}
        </h1>
        <p className="text-muted-foreground">{description}</p>
      </header>
      <Card className="border-t-2 border-t-primary">
        <CardContent>{children}</CardContent>
      </Card>
      <p className="text-center text-sm text-muted-foreground">{footer}</p>
    </section>
  );
}
