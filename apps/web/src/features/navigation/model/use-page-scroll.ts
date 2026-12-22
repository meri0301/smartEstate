import { useEffect } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';
import { withLocalePath } from '../../../shared/i18n/detect.js';

/**
 * Where a page opens.
 *
 * The header follows the reader down the page, so a link in it can be pressed
 * from anywhere; without this the next page would open just as far down. A link
 * to a section goes to the section. Changing only the filters or the language
 * is not a new page, and Back is left to the browser, which remembers.
 */
export function usePageScroll(): void {
  const { pathname, hash, key } = useLocation();
  const isBack = useNavigationType() === NavigationType.Pop;
  const page = withLocalePath(pathname, 'en');

  useEffect(() => {
    if (!isBack && hash === '') {
      // Instant, because the site scrolls smoothly and a new page would otherwise
      // arrive halfway down and slide.
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    // Only a different page counts; the rest is read as it was at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  useEffect(() => {
    if (hash !== '') {
      document.getElementById(hash.slice(1))?.scrollIntoView();
    }
  }, [hash, key]);
}
