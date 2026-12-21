import { useEffect, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { HERO_BANNER_IMAGE } from '../../lib/constants';
import { isSafeExternalUrl } from '../../lib/sanitize';
import { SafeImage } from '../SafeImage';
import type { AppSettings, HomeBanner } from '../../types';

interface BannerSliderProps {
  banners: HomeBanner[];
  settings: AppSettings;
  primaryColor: string;
  accentColor: string;
  isSignedIn: boolean;
  onExploreTests: () => void;
  onSignIn: () => void;
}

export function BannerSlider({
  banners,
  settings,
  primaryColor,
  accentColor,
  isSignedIn,
  onExploreTests,
  onSignIn,
}: BannerSliderProps) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const count = banners.length;
  const safeIndex = count > 0 ? index % count : 0;

  useEffect(() => {
    if (count <= 1 || paused) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % count);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  // Default Pratibimb Academy editorial hero when admin hasn't uploaded custom banners yet
  if (count === 0) {
    return (
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div
          className="lg:col-span-6 text-white rounded-2xl p-6 sm:p-9 flex flex-col justify-between"
          style={{ backgroundColor: primaryColor }}
        >
          <div>
            <p className="text-xs font-medium text-white/80 tracking-wide mb-2.5">
              {settings.tagline || 'Online Mock Tests & Study Portal'}
            </p>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight text-balance">
              Focused preparation with {settings.academyName}.
            </h1>
            <p className="text-sm sm:text-[15px] text-white/85 mt-3.5 leading-relaxed max-w-xl">
              Attempt bilingual Hindi &amp; English tests, browse organized PDFs and video classes, and track your live rank effortlessly.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-7">
            <button
              type="button"
              onClick={onExploreTests}
              className="min-h-[46px] px-6 rounded-xl bg-white text-slate-950 text-sm font-bold hover:bg-slate-100 transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              Explore Test Series
              <ArrowRight className="w-4 h-4" />
            </button>
            {!isSignedIn && (
              <button
                type="button"
                onClick={onSignIn}
                className="min-h-[46px] px-5 rounded-xl text-white text-sm font-semibold border border-white/30 hover:bg-white/10 transition-colors cursor-pointer"
                style={{ backgroundColor: `${accentColor}cc` }}
              >
                Mobile OTP Login
              </button>
            )}
          </div>
        </div>
        <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-slate-200 bg-white min-h-[200px]">
          <SafeImage
            src={HERO_BANNER_IMAGE}
            alt={settings.academyName}
            fallbackTitle={settings.academyName}
            className="w-full h-full object-cover"
          />
        </div>
      </section>
    );
  }

  const active = banners[safeIndex];
  const externalLink = isSafeExternalUrl(active.linkUrl);
  const hashLink = active.linkUrl?.startsWith('#') ? active.linkUrl : null;

  return (
    <section
      className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 select-none"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-label="Featured banners"
    >
      <div className="relative h-56 sm:h-72 lg:h-80 w-full">
        <SafeImage
          src={active.imageUrl}
          alt={active.title}
          fallbackTitle={active.title}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent" />

        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="max-w-2xl text-white">
            <h2 className="text-xl sm:text-3xl font-extrabold tracking-tight leading-snug text-balance">
              {active.title}
            </h2>
            {active.subtitle && (
              <p className="text-xs sm:text-sm text-white/85 mt-1.5 line-clamp-2">
                {active.subtitle}
              </p>
            )}
          </div>

          {externalLink ? (
            <a
              href={externalLink}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-5 rounded-xl bg-white text-slate-950 text-xs sm:text-sm font-bold hover:bg-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-end"
            >
              {active.linkLabel || 'Open Link'}
              <ArrowRight className="w-4 h-4" />
            </a>
          ) : hashLink ? (
            <a
              href={hashLink}
              className="min-h-[42px] px-5 rounded-xl bg-white text-slate-950 text-xs sm:text-sm font-bold hover:bg-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-end"
            >
              {active.linkLabel || 'Explore'}
              <ArrowRight className="w-4 h-4" />
            </a>
          ) : null}
        </div>
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            onClick={() => setIndex((prev) => (prev - 1 + count) % count)}
            aria-label="Previous banner"
            className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/85 hover:bg-white text-slate-900 flex items-center justify-center shadow-sm cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setIndex((prev) => (prev + 1) % count)}
            aria-label="Next banner"
            className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/85 hover:bg-white text-slate-900 flex items-center justify-center shadow-sm cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          <div className="absolute top-3.5 right-4 flex items-center gap-1.5">
            {banners.map((b, i) => (
              <button
                key={b.id}
                type="button"
                aria-label={`Go to banner ${i + 1}`}
                onClick={() => setIndex(i)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  i === safeIndex ? 'w-6 bg-white' : 'w-2 bg-white/55 hover:bg-white/80'
                }`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
