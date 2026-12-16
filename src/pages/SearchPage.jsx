import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import SEO from '../components/common/SEO';
import EventLink from '../components/common/EventLink';
import { getEvents, getPastEvents, getBusinesses, getEventSlug, useContentOverrides } from '../services/dataService';
import { useNewsList } from '../hooks/useNews';
import { fuzzyMatchAny } from '../utils/fuzzySearch';
import { eventWhen } from '../utils/eventDates';

/**
 * The site's fixed pages, with the words people actually type for them.
 * `keywords` is matched but never shown.
 */
const PAGES = [
  { to: '/map', title: 'Downtown Map', summary: 'Find the Welcome Center, museums, restaurants and shops on a map.', keywords: 'directions parking where location' },
  { to: '/contact', title: 'Welcome Center & Contact', summary: '68 Main St. Hours, phone and a message form.', keywords: 'welcome center visitor hours phone email address' },
  { to: '/events', title: 'Upcoming Events', summary: 'The community calendar.', keywords: 'calendar festival things to do this weekend' },
  { to: '/past-events', title: 'Past Events', summary: 'Earlier festivals and celebrations.', keywords: 'archive previous' },
  { to: '/downtown-businesses', title: 'Business Directory', summary: 'Restaurants, shops, services and places to stay.', keywords: 'restaurants food eat dining shops shopping boutique stores hotel' },
  { to: '/about-the-veterans-memorial', title: 'Senoia Veterans Memorial', summary: 'The memorial and the commemorative banner program.', keywords: 'veterans memorial banners military honor' },
  { to: '/veterans-memorial-bricks', title: 'Order a Memorial Brick', summary: 'Engraved bricks for the Veterans Memorial, from $250.', keywords: 'brick engraved paver veterans donate order' },
  { to: '/band-application', title: 'Perform at an Event', summary: 'Bands and musicians: apply to play PorchFest and other downtown events.', keywords: 'band musician music perform play porchfest apply application gig live music singer' },
  { to: '/senoia-history', title: 'Senoia History', summary: 'How the town began and grew.', keywords: 'history historic heritage founded' },
  { to: '/media', title: 'Photo Galleries', summary: 'Photos from downtown events.', keywords: 'photos pictures gallery media video' },
  { to: '/news', title: 'DDA News', summary: 'Stories and updates from downtown.', keywords: 'news announcements updates stories' },
  { to: '/files-forms-and-downloads', title: 'Files, Forms & Downloads', summary: 'Vendor and sponsor applications, permits and public documents.', keywords: 'forms vendor application sponsor permit download documents records minutes' },
  { to: '/dda-business-portal', title: 'DDA Business Portal', summary: 'Resources for downtown business owners.', keywords: 'business owner merchant portal listing update' },
  { to: '/about-the-dda', title: 'About the DDA', summary: 'The Downtown Development Authority, its board and mission.', keywords: 'dda board members meetings mission authority' },
  { to: '/faq', title: 'Frequently Asked Questions', summary: 'Visiting, events, vendors and volunteering.', keywords: 'faq questions help parking restrooms rent volunteer' },
];

const MIN_QUERY = 2;

function Group({ title, count, children }) {
  if (!count) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-serif text-senoia-green">
        {title} <span className="text-sm font-sans text-stone-500">({count})</span>
      </h2>
      <ul className="bg-white rounded-xl border border-stone-200 divide-y divide-stone-200">{children}</ul>
    </section>
  );
}

const rowClass = 'block px-5 py-3.5 hover:bg-senoia-cream';
const Row = ({ title, detail }) => (
  <>
    <span className="block font-serif text-lg leading-snug text-senoia-green">{title}</span>
    {detail && <span className="block text-sm text-stone-600 line-clamp-2">{detail}</span>}
  </>
);

/**
 * /search?q=…: one box over events, the business directory, news and the
 * site's pages. Everything is matched in the browser against data the site
 * already loads, with the directory's typo tolerance, so it needs no search
 * service. The query lives in the URL, so a results page can be shared.
 */
export default function SearchPage() {
  useContentOverrides();
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') || '').trim();
  const [draft, setDraft] = useState(q);
  useEffect(() => setDraft(q), [q]);

  // Results pages are not for search engines (also left out of the sitemap).
  useEffect(() => {
    const tag = document.createElement('meta');
    tag.name = 'robots';
    tag.content = 'noindex';
    document.head.appendChild(tag);
    return () => tag.remove();
  }, []);

  const { articles, error: newsError } = useNewsList();
  const events = getEvents();
  const pastEvents = getPastEvents();
  const businesses = getBusinesses();

  const results = useMemo(() => {
    if (q.length < MIN_QUERY) return null;
    const has = (...fields) => fuzzyMatchAny(fields.filter(Boolean), q);
    return {
      events: events.filter((e) => has(e.title, e.description, e.location, e.category)),
      businesses: businesses.filter((b) => has(b.name, b.category, b.summary, b.address, ...(b.tags || []))),
      pages: PAGES.filter((p) => has(p.title, p.summary, p.keywords)),
      news: articles.filter((a) => has(a.title, a.summary)),
      past: pastEvents.filter((e) => has(e.title, e.location)).slice(0, 8),
    };
    // The lists are rebuilt each render; their lengths change when edits load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, events.length, businesses.length, pastEvents.length, articles]);

  const total = results ? Object.values(results).reduce((n, list) => n + list.length, 0) : 0;

  const submit = (e) => {
    e.preventDefault();
    const next = draft.trim();
    setParams(next ? { q: next } : {});
  };

  return (
    <div className="bg-stone-50 min-h-[60vh]">
      <SEO title={q ? `Search: ${q}` : 'Search'} description="Search Enjoy Senoia for events, downtown businesses, news and visitor information." />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14 space-y-8">
        <div className="space-y-4">
          <h1 className="text-3xl sm:text-5xl font-serif text-senoia-green">Search</h1>
          <form onSubmit={submit} role="search" className="flex rounded-lg overflow-hidden border border-stone-300 bg-white">
            <label htmlFor="site-search" className="sr-only">Search events, businesses and places</label>
            <input
              id="site-search"
              type="search"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Search events, businesses and places"
              autoFocus
              className="flex-1 min-w-0 px-4 py-3 text-base focus:outline-none"
            />
            <button type="submit" className="inline-flex items-center gap-2 px-5 bg-senoia-red hover:bg-senoia-darkred text-white font-semibold text-sm">
              <Search className="w-4 h-4" aria-hidden="true" />
              Search
            </button>
          </form>
          <p className="text-sm text-stone-600" role="status">
            {!results
              ? 'Type at least two letters, for example “market”, “pizza” or “brick”.'
              : total === 0
                ? `Nothing matched “${q}”. Try a shorter or different word.`
                : `${total} ${total === 1 ? 'result' : 'results'} for “${q}”`}
          </p>
        </div>

        {results && (
          <div className="space-y-8">
            <Group title="Events" count={results.events.length}>
              {results.events.map((e) => (
                <li key={getEventSlug(e)}>
                  <EventLink event={e} className={rowClass}><Row title={e.title} detail={[eventWhen(e), e.location].filter(Boolean).join(' · ')} /></EventLink>
                </li>
              ))}
            </Group>
            <Group title="Businesses & places" count={results.businesses.length}>
              {results.businesses.map((b) => (
                <li key={b.slug}>
                  <Link to={`/downtown-business/${b.slug}`} className={rowClass}><Row title={b.name} detail={[b.category, b.address].filter(Boolean).join(' · ')} /></Link>
                </li>
              ))}
            </Group>
            <Group title="Pages" count={results.pages.length}>
              {results.pages.map((p) => (
                <li key={p.to}>
                  <Link to={p.to} className={rowClass}><Row title={p.title} detail={p.summary} /></Link>
                </li>
              ))}
            </Group>
            <Group title="News" count={results.news.length}>
              {results.news.map((a) => (
                <li key={a.slug}>
                  <Link to={a.link} className={rowClass}><Row title={a.title} detail={a.summary} /></Link>
                </li>
              ))}
            </Group>
            <Group title="Past events" count={results.past.length}>
              {results.past.map((e) => (
                <li key={getEventSlug(e)}>
                  <Link to={`/events/${getEventSlug(e)}`} className={rowClass}><Row title={e.title} detail={e.date_time} /></Link>
                </li>
              ))}
            </Group>
            {newsError && <p className="text-sm text-stone-500">News stories could not be searched just now.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
