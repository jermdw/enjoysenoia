import React, { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Music, Send } from 'lucide-react';
import SEO from '../components/common/SEO';
import {
  ACT_TYPES,
  BAND_EMAIL,
  EVENTS,
  LIMITS,
  MATERIAL,
  SOUND,
  submitBandApplication,
  validateBandApplication,
} from '../services/bandApplicationService';

const EMPTY = {
  actName: '',
  actType: '',
  members: '',
  genre: '',
  hometown: '',
  contactName: '',
  email: '',
  phone: '',
  musicLink: '',
  websiteLink: '',
  about: '',
  material: '',
  sound: '',
  equipment: '',
  events: [],
  availability: '',
  rate: '',
  note: '',
  ackApplication: false,
  ackTips: false,
  website: '',
};

const inputClass = (invalid) =>
  `w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-senoia-red/40 ${
    invalid ? 'border-red-400' : 'border-stone-300'
  }`;

const FAILURE_MESSAGES = {
  'functions/resource-exhausted': 'Several applications have come from this connection recently. Please try again in a little while.',
  'functions/failed-precondition': 'Please take a moment and press Send application again.',
  'functions/invalid-argument': 'Please check the highlighted fields and try again.',
};

const optional = <span className="font-normal text-stone-500">(optional)</span>;

/**
 * One performer application for every downtown event. Applications are saved
 * by the submitBandApplication function and reviewed in the admin Bands tab;
 * nothing here books a performance.
 */
export default function BandApplicationPage() {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState('idle'); // idle | sending | done | error
  const [message, setMessage] = useState('');
  const [emailed, setEmailed] = useState(true);
  const openedAt = useRef(Date.now());
  const ids = useId();
  const field = (key) => `${ids}-${key}`;
  const wantsTipsEvent = values.events.some((k) => EVENTS[k]?.tipsOnly);

  const clearError = (key) => setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  const set = (key, value) => {
    setValues((v) => ({ ...v, [key]: value }));
    clearError(key);
  };
  const update = (key) => (e) => set(key, e.target.value);
  const toggleEvent = (key) => {
    setValues((v) => ({ ...v, events: v.events.includes(key) ? v.events.filter((k) => k !== key) : [...v.events, key] }));
    clearError('events');
    clearError('ackTips');
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const found = validateBandApplication(values);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setMessage('Please check the highlighted fields.');
      setStatus('error');
      return;
    }
    setStatus('sending');
    setMessage('');
    try {
      const res = await submitBandApplication({ ...values, elapsedMs: Date.now() - openedAt.current });
      setEmailed(res?.emailed !== false);
      setStatus('done');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (err.fieldErrors) setErrors(err.fieldErrors);
      console.warn('Band application failed:', err);
      setStatus('error');
      setMessage(
        FAILURE_MESSAGES[err.code] ||
          (err.fieldErrors
            ? 'Please check the highlighted fields.'
            : `Something went wrong sending your application. Please try again, or email ${BAND_EMAIL}.`)
      );
    }
  };

  const errorText = (key) =>
    errors[key] ? (
      <p className="text-xs text-red-600" id={field(`${key}-err`)}>
        {errors[key]}
      </p>
    ) : null;

  const text = (key, label, props = {}, hint = null) => (
    <div className="space-y-1.5">
      <label htmlFor={field(key)} className="block text-sm font-semibold text-stone-800">{label}</label>
      <input
        id={field(key)}
        type="text"
        value={values[key]}
        onChange={update(key)}
        aria-invalid={Boolean(errors[key])}
        aria-describedby={errors[key] ? field(`${key}-err`) : undefined}
        className={inputClass(errors[key])}
        {...props}
      />
      {hint && <p className="text-xs text-stone-500">{hint}</p>}
      {errorText(key)}
    </div>
  );

  const area = (key, label, props = {}) => (
    <div className="space-y-1.5">
      <label htmlFor={field(key)} className="block text-sm font-semibold text-stone-800">{label}</label>
      <textarea
        id={field(key)}
        rows={3}
        value={values[key]}
        onChange={update(key)}
        maxLength={LIMITS.textMax}
        aria-invalid={Boolean(errors[key])}
        aria-describedby={errors[key] ? field(`${key}-err`) : undefined}
        className={inputClass(errors[key])}
        {...props}
      />
      {errorText(key)}
    </div>
  );

  const radios = (key, legend, options) => (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold text-stone-800">{legend}</legend>
      {Object.entries(options).map(([k, label]) => (
        <label key={k} className="flex items-center gap-2 text-sm text-stone-700">
          <input
            type="radio"
            name={field(key)}
            checked={values[key] === k}
            onChange={() => set(key, k)}
            className="accent-senoia-red"
          />
          {label}
        </label>
      ))}
      {errorText(key)}
    </fieldset>
  );

  const check = (key, children) => (
    <div className="space-y-1">
      <label className="flex items-start gap-3 text-sm text-stone-800">
        <input
          type="checkbox"
          checked={values[key]}
          onChange={(e) => set(key, e.target.checked)}
          aria-invalid={Boolean(errors[key])}
          className="mt-0.5 h-4 w-4 shrink-0 accent-senoia-red"
        />
        <span>{children}</span>
      </label>
      {errorText(key)}
    </div>
  );

  return (
    <div className="py-12 sm:py-16 bg-stone-50 min-h-screen">
      <SEO
        title="Perform at a Senoia Event | Band & Musician Application"
        description="Bands and musicians: apply once to be considered for PorchFest, Alive After Five, the Farmers' Market and other events in downtown Senoia, Georgia."
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="space-y-3 text-center">
          <div className="inline-flex items-center space-x-2 text-senoia-red font-semibold text-sm tracking-wide uppercase">
            <Music className="w-4 h-4" />
            <span>Bands & Musicians</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold font-serif text-stone-900 leading-tight">Perform at a Senoia Event</h1>
          <p className="text-stone-600 text-base sm:text-lg">
            Want to play downtown? Fill out this one application and tell us which events interest you. It stays on
            file, so there is no need to apply separately for each event.
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-stone-800 space-y-2">
          <p>
            <strong>This is an application, not a booking.</strong> Each event committee reviews applications as it
            plans its lineup and will reach out to you directly if you are selected to perform.
          </p>
          <p>
            <strong>PorchFest performances are for tips only.</strong> Looking to play at a restaurant, brewery or other
            downtown business? Please contact that business directly.
          </p>
        </div>

        {status === 'done' ? (
          <div className="bg-white p-6 sm:p-10 rounded-2xl shadow-xs border border-stone-200 space-y-4" role="status">
            <h2 className="text-2xl font-bold font-serif text-stone-900">Thank you. Your application is on file.</h2>
            <p className="text-stone-600">
              {emailed
                ? `We emailed a copy to ${values.email.trim()}.`
                : 'Your application is saved, but we could not send your copy by email just now.'}{' '}
              The event committee will reach out if you are selected to perform. To change anything, email{' '}
              <a href={`mailto:${BAND_EMAIL}`} className="text-senoia-red hover:underline">{BAND_EMAIL}</a>.
            </p>
            <Link to="/events" className="inline-block text-sm font-semibold text-senoia-red hover:underline">
              See upcoming events
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} noValidate className="space-y-8">
            {/* 1. The act */}
            <section className="bg-white p-6 sm:p-8 rounded-2xl shadow-xs border border-stone-200 space-y-5">
              <h2 className="text-xl font-bold font-serif text-stone-900">1. About your act</h2>
              {text('actName', 'Band or artist name', { maxLength: LIMITS.actNameMax, autoComplete: 'organization' })}
              <div className="grid grid-cols-1 sm:grid-cols-[2fr_1fr] gap-4">
                {radios('actType', 'What kind of act?', ACT_TYPES)}
                {text('members', 'Number of performers', { type: 'number', inputMode: 'numeric', min: 1, max: LIMITS.membersMax })}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {text('genre', 'Style or genre', { maxLength: LIMITS.genreMax, placeholder: 'e.g. Bluegrass, classic rock, jazz' })}
                {text('hometown', 'Where are you based?', { maxLength: LIMITS.hometownMax, placeholder: 'City, State' })}
              </div>
              {text(
                'musicLink',
                'Where can we hear you play?',
                { type: 'url', inputMode: 'url', maxLength: LIMITS.linkMax, placeholder: 'https://' },
                'A YouTube, Spotify, SoundCloud, Bandcamp, Facebook or Instagram link with your music or a live video.'
              )}
              {text('websiteLink', <>Website or social page {optional}</>, { type: 'url', inputMode: 'url', maxLength: LIMITS.linkMax, placeholder: 'https://' })}
              {area('about', 'Tell us about your act', {
                rows: 4,
                maxLength: LIMITS.aboutMax,
                placeholder: 'Who you are, what you play, and where you have performed.',
              })}
              {radios('material', 'Do you play originals or covers?', MATERIAL)}
            </section>

            {/* 2. Events */}
            <section className="bg-white p-6 sm:p-8 rounded-2xl shadow-xs border border-stone-200 space-y-5">
              <div>
                <h2 className="text-xl font-bold font-serif text-stone-900">2. Events you are interested in</h2>
                <p className="text-sm text-stone-600">
                  Choose as many as you like. See dates on the{' '}
                  <Link to="/events" className="text-senoia-red hover:underline">events calendar</Link>.
                </p>
              </div>
              <fieldset className="space-y-2">
                <legend className="sr-only">Events</legend>
                {Object.entries(EVENTS).map(([key, ev]) => (
                  <label
                    key={key}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm ${
                      values.events.includes(key) ? 'border-senoia-red bg-red-50/40' : 'border-stone-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={values.events.includes(key)}
                      onChange={() => toggleEvent(key)}
                      className="h-4 w-4 accent-senoia-red"
                    />
                    <span className="font-semibold text-stone-900">{ev.label}</span>
                    {ev.tipsOnly && <span className="ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Tips only</span>}
                  </label>
                ))}
                {errorText('events')}
              </fieldset>
              {area('availability', <>Dates you are available, or can&apos;t play {optional}</>)}
              {text('rate', <>Your usual rate for paid events {optional}</>, { maxLength: LIMITS.textMax })}
            </section>

            {/* 3. Sound */}
            <section className="bg-white p-6 sm:p-8 rounded-2xl shadow-xs border border-stone-200 space-y-5">
              <h2 className="text-xl font-bold font-serif text-stone-900">3. Sound and setup</h2>
              {radios('sound', 'Do you bring your own sound system (PA)?', SOUND)}
              {area('equipment', <>Equipment, power or space needs {optional}</>, {
                placeholder: 'e.g. Two outlets, a 10x10 space, a drum kit',
              })}
            </section>

            {/* 4. Contact */}
            <section className="bg-white p-6 sm:p-8 rounded-2xl shadow-xs border border-stone-200 space-y-5">
              <h2 className="text-xl font-bold font-serif text-stone-900">4. Who should we contact?</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {text('contactName', 'Contact name', { autoComplete: 'name', maxLength: LIMITS.nameMax })}
                {text('phone', 'Phone', { type: 'tel', autoComplete: 'tel', maxLength: LIMITS.phoneMax })}
              </div>
              {text('email', 'Email address', { type: 'email', autoComplete: 'email', maxLength: LIMITS.emailMax })}
              {area('note', <>Anything else we should know? {optional}</>)}

              <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-4">
                {check(
                  'ackApplication',
                  'I understand this is an application only. Submitting it does not book a performance, and the event committee will reach out if we are selected to perform.'
                )}
                {wantsTipsEvent &&
                  check('ackTips', 'I understand that PorchFest performances are for tips only, with no performance fee.')}
              </div>

              {/* Honeypot: off-screen and out of the tab order and the accessibility tree. */}
              <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', top: 'auto', width: 1, height: 1, overflow: 'hidden' }}>
                <label htmlFor={field('website')}>Leave this field empty</label>
                <input id={field('website')} type="text" name="website" tabIndex={-1} autoComplete="off" value={values.website} onChange={update('website')} />
              </div>

              <div className="flex justify-end border-t border-stone-100 pt-5">
                <button
                  type="submit"
                  disabled={status === 'sending'}
                  className="inline-flex items-center px-6 py-3 rounded-xl bg-senoia-red hover:bg-senoia-darkred disabled:opacity-60 text-white text-sm font-semibold shadow-xs transition-colors"
                >
                  <Send className="mr-2 w-4 h-4" />
                  {status === 'sending' ? 'Sending…' : 'Send application'}
                </button>
              </div>
              {status === 'error' && message && (
                <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5" role="alert">
                  {message}
                </p>
              )}
              <p className="text-xs text-stone-500">
                Protected by Google reCAPTCHA. Your details go to the Senoia Downtown Development Authority and its event
                committees and are used only to consider your act for downtown events.
              </p>
            </section>
          </form>
        )}
      </div>
    </div>
  );
}
