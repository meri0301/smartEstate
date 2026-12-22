import type { JSX, ReactNode, SyntheticEvent } from 'react';
import { Button, Card, Heading, Text } from '../../../shared/ui/index.js';

export interface AuthCardProps {
  title: string;
  /** What signing up is good for, when there is something to say. */
  intro?: ReactNode;
  submitLabel: string;
  isSubmitting: boolean;
  error: string | undefined;
  onSubmit: (form: HTMLFormElement) => void;
  /** The way to the other auth page. */
  footer: ReactNode;
  children: ReactNode;
}

/** The frame both credential forms share. */
export function AuthCard({
  title,
  intro,
  submitLabel,
  isSubmitting,
  error,
  onSubmit,
  footer,
  children,
}: AuthCardProps): JSX.Element {
  const submit = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault();
    onSubmit(event.currentTarget);
  };

  return (
    <Card as="section" padding="lg" className="mx-auto flex w-full max-w-md flex-col gap-6">
      <Heading as="h1" size="md">
        {title}
      </Heading>
      {intro}
      {/* Validation is ours: the browser's messages follow its language, not the page's. */}
      <form onSubmit={submit} noValidate aria-label={title} className="flex flex-col gap-5">
        {children}
        {error !== undefined && (
          <Text size="sm" tone="danger" role="alert">
            {error}
          </Text>
        )}
        <Button type="submit" block isLoading={isSubmitting}>
          {submitLabel}
        </Button>
      </form>
      <Text size="sm" tone="muted">
        {footer}
      </Text>
    </Card>
  );
}
