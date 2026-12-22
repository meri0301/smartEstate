import { useQueryClient } from '@tanstack/react-query';
import { useState, type JSX } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Heading, Skeleton, Text } from '../../../shared/ui/index.js';
import { reviewKeys, useCreateReview, useProductStats, useReviews } from '../api/use-reviews.js';
import { ReviewCarousel } from './ReviewCarousel.js';
import { ReviewForm } from './ReviewForm.js';

export const REVIEWS_ID = 'reviews';

const HEADING_ID = 'reviews-heading';

/**
 * What people say, and what the product has actually done.
 *
 * The design fills this with three quotations from named people who do not
 * exist, under a badge reading "10,000+ valuations completed". Neither could
 * ship: an invented endorsement attributed to a named individual is a lie about
 * a person, and the figure is contradicted by the database.
 *
 * So the quotations are real reviews, written through the form below by whoever
 * wants to write one, and the badge carries a count anybody can check. Until
 * somebody writes the first one the section says so, which is a truthful empty
 * state and a better invitation than a fabricated crowd.
 */
export function ReviewsSection(): JSX.Element {
  const { t } = useTranslation('home');
  const queryClient = useQueryClient();
  const reviews = useReviews();
  const stats = useProductStats();
  const create = useCreateReview();
  const [isWriting, setWriting] = useState(false);

  const justPublished = create.isSuccess && !isWriting;

  /*
    A refusal has to say which refusal it was. The likeliest one here by far is
    the rate limit — the budget is keyed on the address, and behind a dev proxy
    or an office connection that is shared — and "it could not be published"
    leaves someone retrying a button that cannot work yet.
  */
  const failure = create.isError
    ? t(create.error.statusCode === 429 ? 'reviews.write.rateLimited' : 'reviews.write.failed')
    : undefined;

  return (
    <section id={REVIEWS_ID} aria-labelledby={HEADING_ID} className="mt-16 scroll-mt-24 md:mt-20">
      <div className="flex max-w-2xl flex-col gap-2">
        <Heading as="h2" size="md" id={HEADING_ID}>
          {t('reviews.title')}
        </Heading>
        <Text tone="muted">{t('reviews.intro')}</Text>
      </div>

      <div className="mt-8 flex flex-col gap-6">
        {reviews.isPending && <Skeleton className="h-52 w-full" />}

        {reviews.isError && <Text tone="danger">{t('reviews.failed')}</Text>}

        {reviews.data !== undefined &&
          (reviews.data.items.length > 0 ? (
            <ReviewCarousel reviews={reviews.data.items} />
          ) : (
            <Text tone="muted">{t('reviews.empty')}</Text>
          ))}

        {justPublished && (
          <Text tone="success" role="status">
            {t('reviews.write.thanks')}
          </Text>
        )}

        {isWriting ? (
          <ReviewForm
            isSubmitting={create.isPending}
            error={failure}
            onCancel={() => {
              setWriting(false);
              create.reset();
            }}
            onSubmit={(request) => {
              create.mutate(request, {
                onSuccess: () => {
                  setWriting(false);
                  void queryClient.invalidateQueries({ queryKey: reviewKeys.list });
                },
              });
            }}
          />
        ) : (
          <div>
            <Button
              variant="outline"
              onClick={() => {
                create.reset();
                setWriting(true);
              }}
            >
              {t('reviews.write.open')}
            </Button>
          </div>
        )}

        {/*
          The design's badge, with the design's wording and a number that is
          true. It reads "10,000+ valuations completed" in the mockup; this is
          the count of valuations actually stored, which an examiner can check
          against the database and which grows as the product is used.
        */}
        {stats.data !== undefined && (
          <p className="inline-flex items-center gap-2 self-start rounded-full bg-accent px-5 py-2.5 font-body text-sm font-semibold text-on-accent">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="size-4 shrink-0"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="m8.5 12 2.5 2.5 4.5-5" />
            </svg>
            {t('reviews.stats.valuations', { count: stats.data.valuationsCompleted })}
          </p>
        )}
      </div>
    </section>
  );
}
