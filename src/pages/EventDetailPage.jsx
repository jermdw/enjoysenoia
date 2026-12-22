import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { Clock, MapPin, ArrowLeft, Ticket, Share2, Sparkles, ExternalLink, Mail, HandHeart, Handshake, Navigation, Map as MapIcon, CalendarPlus } from 'lucide-react';
import SEO from '../components/common/SEO';
import NotFoundNotice from '../components/common/NotFoundNotice';
import RichText from '../components/common/RichText';
import { getEventBySlug, useContentOverrides } from '../services/dataService';
import { webflowAsset } from '../utils/webflowAsset';
import { volunteerLink } from '../utils/volunteer';
import { eventWhen } from '../utils/eventDates';
import { calendarSpan, downloadIcs, eventDirections, googleCalendarUrl } from '../utils/calendar';

export default function EventDetailPage() {
  const { slug } = useParams();
  const { ready } = useContentOverrides();
  const event = getEventBySlug(slug);

  // A built-in item renders at once. Only a miss waits for staff edits to
  // arrive (or be given up on), so a staff-added page is not reported missing.
  // Cost: an item staff have hidden can show briefly on a first, uncached load.
  if (!event && !ready) {
    return <div className="min-h-screen bg-stone-50" aria-busy="true" />;
  }

  if (!event) {
    return (
      <NotFoundNotice
        title="Event not found"
        message="This event may have ended or moved. Browse the calendar for what is coming up in downtown Senoia."
        backTo="/events"
        backLabel="Back to All Events"
      />
    );
  }

  // Events with their own site or box office set `ticket_url` in data/event_overrides.json.
  // The two legacy checks below stay until those entries carry the field too.
  const isCarShow = slug?.includes('car-show') || event?.title?.toLowerCase().includes('car show');
  const isPorchfest = slug?.includes('porchfest') || event?.title?.toLowerCase().includes('porchfest');

  let ticketUrl = event?.ticket_url || null;
  // `on_sale_at` (ISO time with offset) holds the ticket link back until the box
  // office opens, so it can be merged ahead of time and needs no scheduled job.
  // Until then the page shows `admission_note`. An unparseable value is ignored.
  const onSaleAt = Date.parse(event?.on_sale_at ?? '');
  if (ticketUrl && Date.now() < onSaleAt) ticketUrl = null;
  if (!ticketUrl && isCarShow) ticketUrl = 'https://senoiacar.show';
  if (!ticketUrl && isPorchfest) ticketUrl = 'https://senoiaporchfest.org';

  // A ticketed event must never fall through to the "free community event" badge.
  const isInternalTicketLink = Boolean(ticketUrl && ticketUrl.startsWith('/'));
  const ticketLabel = event?.ticket_label || 'Official Event & Ticket Website';

  // The Webflow CMS gave each event one optional call-to-action button (for
  // Alive After Five, "Vendor Application"). It is a secondary action: it must
  // not stand in for `ticket_url`, or a free event would lose its "no admission
  // fee" badge. Only http(s) targets render.
  // Staff link an event to volunteer sign-up from its listing in the admin
  // portal (`volunteer_enabled`); `volunteer_url` in data/event_overrides.json
  // is the built-in default. An outside sign-up site goes in
  // `volunteer_signup_url`. See src/utils/volunteer.js.
  const volunteer = volunteerLink(event);
  const volunteerLabel = event?.volunteer_label || 'Volunteer';

  // Sponsorship checkout (Ticket Tailor), set as `sponsor_url` in
  // data/event_overrides.json. Its own button, so an event can link both
  // registration (`button`) and sponsorship without one replacing the other.
  const sponsorUrl =
    typeof event?.sponsor_url === 'string' && /^https?:\/\//i.test(event.sponsor_url) ? event.sponsor_url : null;
  const sponsorLabel = event?.sponsor_label || 'Become a Sponsor';

  // The full write-up for an event (schedule, rules, how to buy), as HTML set
  // in `details_html` in data/event_overrides.json. Opt-in: the Webflow
  // `sections` are kept in the data but not shown, as many are out of date.
  const detailsHtml = typeof event?.details_html === 'string' ? event.details_html : '';

  // A ticketed event whose box office isn't open yet (no `ticket_url`) says so
  // with `admission_note` instead of falling through to the free badge.
  const admissionNote = typeof event?.admission_note === 'string' ? event.admission_note.trim() : '';

  const cta = event?.button;
  const ctaUrl = cta && typeof cta.url === 'string' && /^https?:\/\//i.test(cta.url) ? cta.url : null;
  const ctaLabel = (cta?.text || '').trim() || 'Learn more';
  const coordinatorEmail =
    typeof event?.coordinator_email === 'string' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(event.coordinator_email)
      ? event.coordinator_email
      : null;

  return (
    <div className="py-12 sm:py-16 bg-stone-50 min-h-screen">
      <SEO
        title={event?.title || 'Event Details'}
        description={event?.description || 'Event details for historic Senoia, Georgia.'}
      />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Back Link */}
        <Link
          to="/events"
          className="inline-flex items-center text-sm font-medium text-stone-500 hover:text-senoia-red transition-colors"
        >
          <ArrowLeft className="mr-2 w-4 h-4" />
          <span>Back to All Events</span>
        </Link>

        {/* Hero Image */}
        <div className="relative aspect-video w-full rounded-2xl overflow-hidden shadow-xl bg-stone-900">
          <img
            src={event?.image || webflowAsset('site/6980f95eb898c8958cd58b4e_Senoia_s_Memorial_Day_Celebration__1200_x_628_px___1200_x_628_px___5_.jpg')}
            alt={event?.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute top-4 left-4">
            <span className="px-3.5 py-1.5 rounded-full bg-white/95 backdrop-blur-md text-xs font-bold text-senoia-red uppercase tracking-wider shadow-md">
              {event?.category || 'DDA Event'}
            </span>
          </div>
        </div>

        {/* Content Card */}
        <div className="bg-white p-8 sm:p-10 rounded-2xl shadow-sm border border-stone-200 space-y-6">
          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl font-bold font-serif text-stone-900">
              {event?.title}
            </h1>

            <div className="flex flex-wrap gap-4 text-sm text-stone-600 pt-2 border-y border-stone-100 py-3">
              <div className="flex items-center space-x-2">
                <Clock className="w-4 h-4 text-senoia-gold" />
                <span>{eventWhen(event)}</span>
              </div>
              <div className="flex items-center space-x-2">
                <MapPin className="w-4 h-4 text-senoia-red" />
                <span>{event?.location || 'Historic Downtown Senoia, GA'}</span>
              </div>
            </div>
            <EventActions event={event} slug={slug} />
          </div>

          <div className="prose prose-stone max-w-none text-stone-700 leading-relaxed space-y-4">
            <p className="text-lg font-medium text-stone-800">
              {event?.description}
            </p>
            {detailsHtml ? (
              <RichText html={detailsHtml} />
            ) : (
              <p>
                Join the Senoia Downtown Development Authority and the local community for this event. Stroll down historic Main Street, visit our local shops and dining destinations, and enjoy the southern hospitality Senoia has to offer.
              </p>
            )}
            {coordinatorEmail && (
              <p className="text-sm">
                Questions about this event? Contact the coordinator at{' '}
                <a href={`mailto:${coordinatorEmail}`} className="inline-flex items-center gap-1 font-medium text-senoia-red hover:text-senoia-darkred">
                  <Mail className="w-3.5 h-3.5" />
                  {coordinatorEmail}
                </a>
                .
              </p>
            )}
          </div>

          {/* Action Bar */}
          <div className="pt-6 border-t border-stone-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
            {ticketUrl ? (
              isInternalTicketLink ? (
                <Link
                  to={ticketUrl}
                  className="inline-flex items-center px-6 py-3 rounded-xl bg-senoia-red hover:bg-senoia-darkred text-white font-semibold text-sm shadow-md transition-all hover:scale-105"
                >
                  <Ticket className="mr-2 w-4 h-4" />
                  <span>{ticketLabel}</span>
                </Link>
              ) : (
                <a
                  href={ticketUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center px-6 py-3 rounded-xl bg-senoia-red hover:bg-senoia-darkred text-white font-semibold text-sm shadow-md transition-all hover:scale-105"
                >
                  <Ticket className="mr-2 w-4 h-4" />
                  <span>{ticketLabel}</span>
                </a>
              )
            ) : admissionNote ? (
              <div className="inline-flex items-center space-x-2 text-sm font-semibold text-senoia-red bg-red-50 px-4 py-2 rounded-xl border border-red-200">
                <Ticket className="w-4 h-4" />
                <span>{admissionNote}</span>
              </div>
            ) : (
              <div className="inline-flex items-center space-x-2 text-sm font-semibold text-emerald-700 bg-emerald-50 px-4 py-2 rounded-xl border border-emerald-200">
                <Sparkles className="w-4 h-4" />
                <span>Free Community Event – No Admission Fee</span>
              </div>
            )}

            {volunteer && !volunteer.external && (
              <Link
                to={volunteer.url}
                className="inline-flex items-center px-6 py-3 rounded-xl border-2 border-senoia-red text-senoia-red hover:bg-senoia-red hover:text-white font-semibold text-sm transition-colors"
              >
                <HandHeart className="mr-2 w-4 h-4" />
                <span>{volunteerLabel}</span>
              </Link>
            )}

            {volunteer?.external && (
              <a
                href={volunteer.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center px-6 py-3 rounded-xl border-2 border-senoia-red text-senoia-red hover:bg-senoia-red hover:text-white font-semibold text-sm transition-colors"
              >
                <HandHeart className="mr-2 w-4 h-4" />
                <span>{volunteerLabel}</span>
              </a>
            )}

            {sponsorUrl && (
              <a
                href={sponsorUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center px-6 py-3 rounded-xl border-2 border-senoia-red text-senoia-red hover:bg-senoia-red hover:text-white font-semibold text-sm transition-colors"
              >
                <Handshake className="mr-2 w-4 h-4" />
                <span>{sponsorLabel}</span>
              </a>
            )}

            {ctaUrl && (
              <a
                href={ctaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center px-6 py-3 rounded-xl bg-senoia-red hover:bg-senoia-darkred text-white font-semibold text-sm shadow-md transition-all hover:scale-105"
              >
                <ExternalLink className="mr-2 w-4 h-4" />
                <span>{ctaLabel}</span>
              </a>
            )}
            </div>

            <button
              onClick={() => {
                if (navigator.share) {
                  navigator.share({ title: event?.title, url: window.location.href });
                } else {
                  navigator.clipboard.writeText(window.location.href);
                  alert('Event link copied to clipboard!');
                }
              }}
              className="inline-flex items-center px-4 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-sm font-medium transition-colors"
            >
              <Share2 className="mr-2 w-4 h-4" />
              <span>Share Event</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Add to calendar, directions to a specific venue, and the downtown map. */
function EventActions({ event, slug }) {
  const pageUrl = `https://www.enjoysenoia.com/events/${slug}`;
  const canAdd = Boolean(calendarSpan(event));
  const google = canAdd ? googleCalendarUrl(event, pageUrl) : null;
  const directions = eventDirections(event);
  const linkClass = 'inline-flex items-center gap-1.5 py-1 text-sm font-semibold text-senoia-red hover:text-senoia-darkred';
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
      {canAdd && (
        <>
          <button type="button" onClick={() => downloadIcs(event, pageUrl)} className={linkClass}>
            <CalendarPlus className="w-4 h-4" aria-hidden="true" />
            Add to calendar
          </button>
          <a href={google} target="_blank" rel="noopener noreferrer" className={linkClass}>
            Google Calendar
          </a>
        </>
      )}
      {directions && (
        <a href={directions} target="_blank" rel="noopener noreferrer" className={linkClass}>
          <Navigation className="w-4 h-4" aria-hidden="true" />
          Directions
        </a>
      )}
      <Link to="/map" className={linkClass}>
        <MapIcon className="w-4 h-4" aria-hidden="true" />
        Downtown map
      </Link>
    </div>
  );
}
