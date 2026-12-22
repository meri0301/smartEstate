import type { JSX } from 'react';
import {
  CallToAction,
  Faq,
  Hero,
  HowItWorks,
  LandingFooter,
  WhySmartEstate,
} from '../../features/home/index.js';
import { SiteHeader } from '../../features/navigation/index.js';
import { ReviewsSection } from '../../features/reviews/index.js';
import { ValuationSection } from '../../features/valuation/index.js';

/**
 * The landing page.
 *
 * It shares the site header with every other page and brings its own content
 * column and footer. Everything else the shell provides — the locale, the toast
 * region, the skip link — comes from `LocaleLayout` above it.
 *
 * Every section of the design frame is now here.
 */
export function HomePage(): JSX.Element {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-content px-6 pb-20">
        <Hero />
        <HowItWorks />
        <ValuationSection />
        <WhySmartEstate />
        <ReviewsSection />
        <Faq />
        <CallToAction />
      </main>
      <LandingFooter />
    </>
  );
}
