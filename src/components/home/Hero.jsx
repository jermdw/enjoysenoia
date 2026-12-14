import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, MapPin } from 'lucide-react';
import { getEvents, getListedEvents, getEventSlug, useContentOverrides } from '../../services/dataService';
import { eventBadge, eventWhen, sortComingUp } from '../../utils/eventDates';
import EventLink from '../common/EventLink';
import EventTicketButton from '../common/EventTicketButton';
import { webflowAsset } from '../../utils/webflowAsset';

const COMING_UP_COUNT = 4;

function DateBlock({ event, featured }) {
  const { top, big } = eventBadge(event);
  return (
    <span
      className={`shrink-0 w-16 h-16 rounded-md flex flex-col items-center justify-center text-white leading-none ${featured ? 'bg-senoia-red' : 'bg-senoia-olive'}`}
      aria-hidden="true"
    >
      <span className="text-[11px] font-bold tracking-widest uppercase">{top}</span>
      <span className="font-serif text-xl mt-1">{big}</span>
    </span>
  );
}

/**
 * What is on, right under the video band (HeroVideo). The next listed event gets the big
 * card, and "Coming up" lists what follows it, so nobody has to scroll or open
 * a menu to find the calendar. With nothing scheduled it falls back to a plain
 * welcome, so the page never leads with an empty box.
 */
export default function Hero() {
  useContentOverrides();
  const featured = sortComingUp(getListedEvents()).find((e) => !e.is_recurring);
  const featuredSlug = featured && getEventSlug(featured);
  // The list includes events folded under an umbrella listing (the parade and
  // the Tour of Homes under Christmas in Senoia): each has its own date.
  const comingUp = sortComingUp(getEvents())
    .filter((e) => getEventSlug(e) !== featuredSlug)
    .slice(0, COMING_UP_COUNT);

  return (
    <section id="whats-on" className="bg-senoia-cream border-b border-stone-200 scroll-mt-28">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
        {featured ? (
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-bold tracking-[0.14em] uppercase text-senoia-olive">Next big event</p>
            <EventLink event={featured} tabIndex={-1} aria-hidden="true" className="block rounded-xl overflow-hidden bg-stone-200">
              <img
                src={featured.image || webflowAsset('site/6778a2b806669ece4ad44466_IMG_6746.JPG')}
                alt=""
                className="w-full aspect-[1200/628] object-cover"
              />
            </EventLink>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-serif text-senoia-green leading-tight">
              <EventLink event={featured} className="hover:text-senoia-red">{featured.title}</EventLink>
            </h2>
            <p className="text-lg text-stone-700">
              <span className="font-semibold">{eventWhen(featured)}</span>
              {featured.location ? ` · ${featured.location}` : ''}
            </p>
            {featured.description && <p className="text-stone-600 line-clamp-2">{featured.description}</p>}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="w-full sm:w-64 empty:hidden"><EventTicketButton event={featured} /></div>
              <EventLink
                event={featured}
                className="inline-flex items-center px-5 py-3 rounded-lg bg-senoia-red hover:bg-senoia-darkred text-white font-semibold text-sm"
              >
                {featured.external_url ? 'Event website' : 'Event details'}
                <ArrowRight className="ml-2 w-4 h-4" aria-hidden="true" />
              </EventLink>
            </div>
          </div>
        ) : (
          <div className="lg:col-span-7 space-y-4 self-center">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-[0.14em] uppercase text-senoia-olive">
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              Historic Senoia, Georgia
            </p>
            <h2 className="text-4xl sm:text-5xl font-serif text-senoia-green leading-tight">
              Walkable, historic <span className="italic text-senoia-red">downtown.</span>
            </h2>
            <p className="text-lg text-stone-700 max-w-xl">
              Restaurants, boutiques and landmarks in a walkable historic downtown, with something happening most weekends.
            </p>
            <Link
              to="/downtown-businesses"
              className="inline-flex items-center px-5 py-3 rounded-lg bg-senoia-red hover:bg-senoia-darkred text-white font-semibold text-sm"
            >
              Browse downtown
              <ArrowRight className="ml-2 w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        )}

        <div className="lg:col-span-5 self-start bg-white rounded-xl border border-stone-200 p-6 sm:p-7">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-2xl sm:text-3xl font-serif text-senoia-green">Coming up</h2>
            <Link to="/events" className="text-sm font-semibold text-senoia-red hover:text-senoia-darkred whitespace-nowrap">
              Full calendar
            </Link>
          </div>
          {comingUp.length === 0 ? (
            <p className="py-6 text-stone-600">
              Nothing else is on the calendar yet. New dates are added often.
            </p>
          ) : (
            <ul className="divide-y divide-stone-200">
              {comingUp.map((evt) => (
                <li key={getEventSlug(evt)}>
                  <EventLink event={evt} className="group flex items-center gap-4 py-3.5">
                    <DateBlock event={evt} featured={!evt.is_recurring && evt === comingUp[0]} />
                    <span className="min-w-0">
                      <span className="block font-serif text-lg leading-snug text-senoia-green group-hover:text-senoia-red">
                        {evt.title}
                      </span>
                      <span className="block text-sm text-stone-600">{eventWhen(evt)}</span>
                    </span>
                  </EventLink>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
