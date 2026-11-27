const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_DAYS = 30.44;

/** True when the date is still to come: a pre-order, or another edition's future release. */
export function isPreorder(publicationDate: string, now = Date.now()): boolean {
  return new Date(publicationDate).getTime() > now;
}

/** Whole months since publication; 0 for books under a month old or not yet out. */
export function monthsSince(publicationDate: string, now = Date.now()): number {
  const days = (now - new Date(publicationDate).getTime()) / DAY_MS;
  return Math.max(0, Math.floor(days / MONTH_DAYS));
}

/** Average reviews a month since release, or null when the book is under a month old. */
export function reviewsPerMonth(
  reviewCount: number | null,
  publicationDate: string,
  now = Date.now(),
): number | null {
  if (reviewCount === null) return null;
  const months = monthsSince(publicationDate, now);
  return months >= 1 ? reviewCount / months : null;
}

/** "3 wk", "8 mo", "2 yr 4 mo" */
export function ageLabel(publicationDate: string, now = Date.now()): string {
  const months = monthsSince(publicationDate, now);
  if (months < 1) {
    const weeks = Math.max(0, Math.floor((now - new Date(publicationDate).getTime()) / (7 * DAY_MS)));
    return weeks <= 1 ? 'this week' : `${weeks} wk`;
  }
  if (months < 24) return `${months} mo`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest ? `${years} yr ${rest} mo` : `${years} yr`;
}

/** "Published 8 mo ago · ≈14 reviews/mo", or "Pre-order · out Dec 2026". */
export function describeAge(
  publicationDate: string,
  reviewCount: number | null,
  now = Date.now(),
): string {
  if (isPreorder(publicationDate, now)) {
    const when = new Date(publicationDate).toLocaleDateString('en-GB', {
      month: 'short',
      year: 'numeric',
    });
    return `Pre-order · out ${when}`;
  }
  const age = ageLabel(publicationDate, now);
  const label = age === 'this week' ? 'Published this week' : `Published ${age} ago`;
  const pace = reviewsPerMonth(reviewCount, publicationDate, now);
  if (pace === null) return label;
  const paceText = pace < 1 ? '<1' : `≈${Math.round(pace).toLocaleString('en-GB')}`;
  return `${label} · ${paceText} reviews/mo`;
}
