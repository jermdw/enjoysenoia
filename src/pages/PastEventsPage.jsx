import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, ArrowLeft } from 'lucide-react';
import SEO from '../components/common/SEO';
import { getPastEvents, useContentOverrides } from '../services/dataService';
import { webflowAsset } from '../utils/webflowAsset';

export default function PastEventsPage() {
  useContentOverrides();
  const years = byYear(getPastEvents());

  return (
    <div className="py-12 sm:py-16 bg-stone-50 min-h-screen">
      <SEO
        title="Past Events & Recaps"
        description="Explore photo galleries and historical event recaps from previous celebrations in Senoia, GA."
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <Link
          to="/events"
          className="inline-flex items-center text-sm font-medium text-stone-500 hover:text-senoia-red transition-colors"
        >
          <ArrowLeft className="mr-2 w-4 h-4" />
          <span>Back to Upcoming Events</span>
        </Link>

        <div className="max-w-3xl space-y-3">
          <div className="inline-flex items-center space-x-2 text-senoia-red font-semibold text-sm tracking-wide uppercase">
            <Calendar className="w-4 h-4 text-senoia-gold" />
            <span>Event Archives</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold font-serif text-stone-900">
            Past Events & Photo Recaps
          </h1>
          <p className="text-stone-600 text-base sm:text-lg">
            Look back at memorable car shows, porchfests, parades, and downtown festivals from years past.
          </p>
        </div>

        {years.length > 1 && (
          <nav aria-label="Jump to a year" className="-mx-4 px-4 sm:mx-0 sm:px-0 flex flex-nowrap sm:flex-wrap gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {years.map(([year]) => (
              <a
                key={year}
                href={`#year-${year}`}
                className="shrink-0 px-4 py-2 rounded-xl bg-white border border-stone-200 text-sm font-semibold text-stone-700 hover:border-senoia-olive hover:text-senoia-red"
              >
                {year}
              </a>
            ))}
          </nav>
        )}

        {years.map(([year, list]) => (
          <section key={year} id={`year-${year}`} aria-labelledby={`year-${year}-heading`} className="space-y-4 scroll-mt-32">
            <h2 id={`year-${year}-heading`} className="flex items-baseline gap-3 text-2xl sm:text-3xl font-serif font-bold text-senoia-green">
              {year}
              <span className="text-sm font-sans font-medium text-stone-500">
                {list.length} {list.length === 1 ? 'event' : 'events'}
              </span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {list.map((evt, idx) => (
                <PastEventCard key={evt.slug || evt.title + idx} evt={evt} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

const TZ = 'America/New_York';
const yearOf = (evt) => {
  const date = new Date(evt.start || evt.date_time || '');
  return Number.isNaN(date.getTime()) ? 'Earlier' : new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric' }).format(date);
};
const dateOf = (evt) => {
  const date = new Date(evt.start || '');
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'long', day: 'numeric' }).format(date);
};

/** [year, events] pairs, newest year first, keeping getPastEvents' newest-first order within each. */
function byYear(events) {
  const groups = new Map();
  for (const evt of events) {
    const year = yearOf(evt);
    groups.set(year, [...(groups.get(year) ?? []), evt]);
  }
  return [...groups.entries()].sort(([a], [b]) => (b === 'Earlier' ? -1 : a === 'Earlier' ? 1 : b.localeCompare(a)));
}

/** A short row on a phone, a picture card from sm up; the whole card opens the event. */
function PastEventCard({ evt }) {
  return (
    <div className="group relative bg-white rounded-2xl overflow-hidden border border-stone-200 shadow-xs hover:shadow-md transition-shadow flex flex-row sm:flex-col">
      <div className="relative w-28 shrink-0 self-stretch sm:w-auto sm:aspect-video bg-stone-200 overflow-hidden">
        <img
          src={evt.image || webflowAsset('site/6980f95eb898c8958cd58b4e_Senoia_s_Memorial_Day_Celebration__1200_x_628_px___1200_x_628_px___5_.jpg')}
          alt=""
          className="absolute inset-0 w-full h-full object-cover"
          loading="lazy"
        />
      </div>

      <div className="min-w-0 p-4 sm:p-6 flex-grow flex flex-col justify-between gap-3">
        <div className="space-y-1.5">
          <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
            {[dateOf(evt), evt.category].filter(Boolean).join(' · ') || 'Annual Event'}
          </span>
          <h3 className="text-base sm:text-xl font-bold font-serif text-stone-900 group-hover:text-senoia-red leading-snug">
            <Link to={evt.link || '/media'} className="after:absolute after:inset-0">
              {evt.title}
            </Link>
          </h3>
          <p className="hidden sm:block text-sm text-stone-600 line-clamp-3">{evt.description}</p>
        </div>
        <span className="hidden sm:block pt-3 border-t border-stone-100 text-xs font-semibold text-senoia-red">
          View Highlights
        </span>
      </div>
    </div>
  );
}
