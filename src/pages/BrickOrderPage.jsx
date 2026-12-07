import React, { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flag, Plus, Trash2, Send, ExternalLink, Copy, Check, Download } from 'lucide-react';
import SEO from '../components/common/SEO';
import {
  CCF_DONATE_URL,
  CERTIFICATES,
  DROP_OFF,
  LIMITS,
  LINE_MAX,
  MAIL_ADDRESS,
  MAX_BRICKS,
  PAYMENT_METHODS,
  SIZES,
  money,
  newBrick,
  normalizeLine,
  orderTotal,
  submitBrickOrder,
  validateBrickOrder,
} from '../services/brickOrderService';

const EMPTY = {
  bricks: [newBrick('standard')],
  name: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  state: 'GA',
  zip: '',
  certificate: 'none',
  certificateName: '',
  paymentMethod: 'online',
  note: '',
  website: '',
};

/**
 * One key per order being placed. Pressing Place order again after a network
 * error resends the same key, so the server returns the order it already took
 * instead of creating a duplicate. A new key only for "Order another brick".
 */
const newOrderKey = () =>
  globalThis.crypto?.randomUUID?.() ||
  Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');

const inputClass = (invalid) =>
  `w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-senoia-red/40 ${
    invalid ? 'border-red-400' : 'border-stone-300'
  }`;

const FAILURE_MESSAGES = {
  'functions/resource-exhausted': 'Several orders have come from this connection recently. Please try again in a little while.',
  'functions/failed-precondition': 'Please take a moment and press Place order again.',
  'functions/invalid-argument': 'Please check the highlighted fields and try again.',
};

/** The engraving as it will sit on the brick: centered lines on a brick face. */
function BrickPreview({ brick }) {
  const count = SIZES[brick.size].lines;
  const lines = brick.lines.slice(0, count).map((l) => normalizeLine(l).trim());
  return (
    <div
      aria-hidden="true"
      className={`mx-auto flex flex-col items-center justify-center rounded-md bg-gradient-to-b from-[#a04a2e] to-[#7a3420] px-4 py-3 shadow-inner ${
        brick.size === 'large' ? 'w-64 min-h-44' : 'w-64 min-h-24'
      }`}
    >
      {brick.size === 'large' && brick.symbol.trim() && <span className="text-[#f3e6c8] text-lg leading-none mb-1">★</span>}
      {lines.map((l, i) => (
        <span key={i} className="block font-mono font-bold text-[13px] leading-5 tracking-wide text-[#f3e6c8] whitespace-pre">
          {l || ' '}
        </span>
      ))}
    </div>
  );
}

function CopyButton({ text }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          /* clipboard blocked: the text is on screen to type */
        }
      }}
      className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-50"
    >
      {done ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      {done ? 'Copied' : 'Copy'}
    </button>
  );
}

function Confirmation({ result, paymentMethod, email, onAnother }) {
  const note = `Brick order ${result.orderNumber}`;
  return (
    <div className="bg-white p-6 sm:p-10 rounded-2xl shadow-xs border border-stone-200 space-y-6" role="status">
      <div className="space-y-2">
        <h2 className="text-2xl font-bold font-serif text-stone-900">Thank you. Your order number is {result.orderNumber}.</h2>
        <p className="text-stone-600">
          {result.emailed
            ? `We emailed a copy of your engraving and these steps to ${email}.`
            : 'Please note your order number. We could not send the confirmation email just now, but your order is saved.'}
        </p>
      </div>

      {paymentMethod === 'online' ? (
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-5 space-y-4">
          <h3 className="font-bold text-stone-900">Next: pay {money(result.total)} to Caring Communities Foundation</h3>
          <ol className="list-decimal pl-5 space-y-3 text-sm text-stone-700">
            <li>Open the Senoia Veterans Memorial Fund page using the button below. It opens in a new tab.</li>
            <li>
              Enter <strong>{money(result.total)}</strong> as the <strong>One-time Donation Amount</strong>.
            </li>
            <li>
              In <strong>Additional Notes</strong>, enter{' '}
              <span className="inline-flex items-center gap-2">
                <code className="rounded bg-white border border-stone-300 px-1.5 py-0.5 font-semibold">{note}</code>
                <CopyButton text={note} />
              </span>
              <br />
              <span className="text-xs text-stone-500">This is how we match your payment to your engraving.</span>
            </li>
          </ol>
          <a
            href={CCF_DONATE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center px-6 py-3 rounded-xl bg-senoia-red hover:bg-senoia-darkred text-white text-sm font-semibold shadow-xs transition-colors"
          >
            Pay {money(result.total)} at Caring Communities Foundation
            <ExternalLink className="ml-2 w-4 h-4" />
          </a>
          <p className="text-xs text-stone-500">
            Caring Communities Foundation is a 501(c)(3), and it emails you the receipt for your donation.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-5 space-y-2 text-sm text-stone-700">
          <h3 className="font-bold text-stone-900">Next: send your payment of {money(result.total)}</h3>
          {paymentMethod === 'check' ? (
            <p>
              Make your check payable to <strong>Caring Communities Foundation</strong> and write{' '}
              <strong>Senoia Veterans Memorial {result.orderNumber}</strong> in the memo.
            </p>
          ) : (
            <p>
              Put the cash in an envelope marked <strong>{note}</strong>.
            </p>
          )}
          <p>
            Mail it to {MAIL_ADDRESS}, or drop it off at {DROP_OFF}.
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-4 text-sm">
        <button type="button" onClick={onAnother} className="font-semibold text-senoia-red hover:underline">
          Order another brick
        </button>
        <Link to="/about-the-veterans-memorial" className="font-semibold text-stone-600 hover:underline">
          Back to the Veterans Memorial
        </Link>
      </div>
    </div>
  );
}

/**
 * Online order form for Senoia Veterans Memorial bricks. The order is saved by
 * the submitBrickOrder function; payment happens on Caring Communities
 * Foundation's donation page (or by check or cash), never on this site.
 */
export default function BrickOrderPage() {
  const [values, setValues] = useState(() => ({ ...EMPTY, orderKey: newOrderKey() }));
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState('idle'); // idle | sending | done | error
  const [message, setMessage] = useState('');
  const [result, setResult] = useState(null);
  const openedAt = useRef(Date.now());
  const ids = useId();
  const field = (key) => `${ids}-${key}`;
  const total = orderTotal(values.bricks);

  const clearError = (key) => setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  const update = (key) => (e) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    clearError(key);
  };
  const updateBrick = (i, patch) => {
    setValues((v) => ({ ...v, bricks: v.bricks.map((b, n) => (n === i ? { ...b, ...patch } : b)) }));
    clearError(`brick${i}`);
  };
  const setLine = (i, n, text) => {
    setValues((v) => ({
      ...v,
      bricks: v.bricks.map((b, k) => (k === i ? { ...b, lines: b.lines.map((l, m) => (m === n ? text : l)) } : b)),
    }));
    clearError(`brick${i}`);
  };
  const addBrick = () => {
    setValues((v) => ({ ...v, bricks: [...v.bricks, newBrick('standard')] }));
    clearError('bricks');
  };
  // Removing shifts the later bricks' error keys, so clear them all.
  const removeBrick = (i) => {
    setValues((v) => ({ ...v, bricks: v.bricks.filter((_, n) => n !== i) }));
    setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !k.startsWith('brick'))));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const found = validateBrickOrder(values);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setMessage('Please check the highlighted fields.');
      setStatus('error');
      return;
    }
    setStatus('sending');
    setMessage('');
    try {
      const res = await submitBrickOrder({ ...values, elapsedMs: Date.now() - openedAt.current });
      setResult(res);
      setStatus('done');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (err.fieldErrors) setErrors(err.fieldErrors);
      console.warn('Brick order failed:', err);
      setStatus('error');
      setMessage(
        FAILURE_MESSAGES[err.code] ||
          (err.fieldErrors
            ? 'Please check the highlighted fields.'
            : 'Something went wrong placing your order. Please try again, or email info@enjoysenoia.com.')
      );
    }
  };

  const text = (key, label, props = {}) => (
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
      {errors[key] && <p className="text-xs text-red-600" id={field(`${key}-err`)}>{errors[key]}</p>}
    </div>
  );

  return (
    <div className="py-12 sm:py-16 bg-stone-50 min-h-screen">
      <SEO
        title="Order a Commemorative Brick | Senoia Veterans Memorial"
        description="Honor a veteran with an engraved brick at the Senoia Veterans Memorial. Standard bricks are $250 and large bricks $500, with proceeds to Caring Communities Foundation."
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="space-y-3 text-center">
          <div className="inline-flex items-center space-x-2 text-senoia-red font-semibold text-sm tracking-wide uppercase">
            <Flag className="w-4 h-4" />
            <span>Senoia Veterans Memorial</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold font-serif text-stone-900 leading-tight">Order a Commemorative Brick</h1>
          <p className="text-stone-600 text-base sm:text-lg">
            Honor a veteran, a family, or your own service with an engraved brick set permanently into the Senoia
            Veterans Memorial at Marimac Lakes. The veteran you honor does not have to be from Senoia.
          </p>
        </div>

        {status === 'done' && result ? (
          <Confirmation
            result={result}
            paymentMethod={values.paymentMethod}
            email={values.email.trim()}
            onAnother={() => {
              setValues({ ...EMPTY, orderKey: newOrderKey() });
              setResult(null);
              setStatus('idle');
              openedAt.current = Date.now();
            }}
          />
        ) : (
          <form onSubmit={onSubmit} noValidate className="space-y-8">
            {/* 1. Bricks */}
            <section className="bg-white p-6 sm:p-8 rounded-2xl shadow-xs border border-stone-200 space-y-6">
              <div>
                <h2 className="text-xl font-bold font-serif text-stone-900">1. Your brick{values.bricks.length > 1 ? 's' : ''}</h2>
                <p className="text-sm text-stone-600">
                  Up to {LINE_MAX} characters per line, counting spaces and punctuation. Text is centered on the brick.
                  Most bricks are engraved in capital letters.
                </p>
              </div>

              {values.bricks.map((brick, i) => {
                const err = errors[`brick${i}`];
                return (
                  <fieldset key={i} className="rounded-xl border border-stone-200 p-4 sm:p-5 space-y-4">
                    <legend className="px-1 text-sm font-bold text-stone-900">Brick {i + 1}</legend>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {Object.entries(SIZES).map(([key, s]) => (
                        <label
                          key={key}
                          className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${
                            brick.size === key ? 'border-senoia-red bg-red-50/40' : 'border-stone-300'
                          }`}
                        >
                          <input
                            type="radio"
                            name={field(`size${i}`)}
                            checked={brick.size === key}
                            onChange={() => updateBrick(i, { size: key })}
                            className="mt-1 accent-senoia-red"
                          />
                          <span className="text-sm">
                            <span className="flex justify-between gap-2 font-semibold text-stone-900">
                              <span>{s.label}</span>
                              <span>{money(s.price)}</span>
                            </span>
                            <span className="block text-xs text-stone-600">{s.blurb}</span>
                          </span>
                        </label>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_16rem] gap-5 items-center">
                      <div className="space-y-2">
                        {Array.from({ length: SIZES[brick.size].lines }, (_, n) => {
                          const len = normalizeLine(brick.lines[n]).trim().length;
                          return (
                            <div key={n} className="flex items-center gap-2">
                              <label htmlFor={field(`b${i}l${n}`)} className="w-12 shrink-0 text-xs font-semibold text-stone-600">
                                Line {n + 1}
                              </label>
                              <input
                                id={field(`b${i}l${n}`)}
                                type="text"
                                value={brick.lines[n]}
                                onChange={(e) => setLine(i, n, e.target.value)}
                                maxLength={LINE_MAX + 5}
                                autoComplete="off"
                                spellCheck={false}
                                className={`${inputClass(len > LINE_MAX)} font-mono !px-2.5 min-w-0`}
                              />
                              <span className={`w-12 shrink-0 text-right text-xs tabular-nums ${len > LINE_MAX ? 'text-red-600 font-bold' : 'text-stone-500'}`}>
                                {len}/{LINE_MAX}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                      <div className="space-y-1">
                        <BrickPreview brick={brick} />
                        <p className="text-center text-xs text-stone-500">Preview</p>
                      </div>
                    </div>

                    {brick.size === 'large' && (
                      <div className="space-y-1.5">
                        <label htmlFor={field(`b${i}sym`)} className="block text-sm font-semibold text-stone-800">
                          Logo or military service symbol <span className="font-normal text-stone-500">(optional)</span>
                        </label>
                        <input
                          id={field(`b${i}sym`)}
                          type="text"
                          value={brick.symbol}
                          onChange={(e) => updateBrick(i, { symbol: e.target.value })}
                          maxLength={LIMITS.symbolMax}
                          placeholder="e.g. U.S. Army emblem, star, flag"
                          className={inputClass(false)}
                        />
                        <p className="text-xs text-stone-500">
                          Subject to approval. Intricate artwork may not reproduce well. A large brick can carry a symbol
                          with no text.
                        </p>
                      </div>
                    )}

                    {err && <p className="text-sm text-red-600" role="alert">{err}</p>}

                    {values.bricks.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeBrick(i)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600 hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove this brick
                      </button>
                    )}
                  </fieldset>
                );
              })}

              {errors.bricks && <p className="text-sm text-red-600">{errors.bricks}</p>}
              {values.bricks.length < MAX_BRICKS && (
                <button
                  type="button"
                  onClick={addBrick}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50"
                >
                  <Plus className="w-4 h-4" /> Add another brick
                </button>
              )}
            </section>

            {/* 2. Purchaser */}
            <section className="bg-white p-6 sm:p-8 rounded-2xl shadow-xs border border-stone-200 space-y-5">
              <h2 className="text-xl font-bold font-serif text-stone-900">2. Your information</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {text('name', 'Name', { autoComplete: 'name', maxLength: LIMITS.nameMax })}
                {text('phone', 'Phone', { type: 'tel', autoComplete: 'tel', maxLength: LIMITS.phoneMax })}
              </div>
              {text('email', 'Email address', { type: 'email', autoComplete: 'email', maxLength: LIMITS.emailMax })}
              {text('address', 'Street address', { autoComplete: 'street-address', maxLength: LIMITS.addressMax })}
              <div className="grid grid-cols-1 sm:grid-cols-[2fr_1fr_1fr] gap-4">
                {text('city', 'City', { autoComplete: 'address-level2', maxLength: LIMITS.cityMax })}
                {text('state', 'State', { autoComplete: 'address-level1', maxLength: LIMITS.stateMax })}
                {text('zip', 'ZIP', { autoComplete: 'postal-code', inputMode: 'numeric', maxLength: LIMITS.zipMax })}
              </div>

              <fieldset className="space-y-2">
                <legend className="text-sm font-semibold text-stone-800">Gift certificate</legend>
                {Object.entries(CERTIFICATES).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 text-sm text-stone-700">
                    <input
                      type="radio"
                      name={field('certificate')}
                      checked={values.certificate === key}
                      onChange={() => {
                        setValues((v) => ({ ...v, certificate: key }));
                        clearError('certificateName');
                      }}
                      className="accent-senoia-red"
                    />
                    {label}
                  </label>
                ))}
                {values.certificate !== 'none' &&
                  text('certificateName', 'Name to print on the certificate', { maxLength: LIMITS.certificateNameMax })}
              </fieldset>

              <div className="space-y-1.5">
                <label htmlFor={field('note')} className="block text-sm font-semibold text-stone-800">
                  Anything we should know? <span className="font-normal text-stone-500">(optional)</span>
                </label>
                <textarea
                  id={field('note')}
                  rows={3}
                  value={values.note}
                  onChange={update('note')}
                  maxLength={LIMITS.noteMax}
                  className={inputClass(errors.note)}
                />
                {errors.note && <p className="text-xs text-red-600">{errors.note}</p>}
              </div>
            </section>

            {/* 3. Payment */}
            <section className="bg-white p-6 sm:p-8 rounded-2xl shadow-xs border border-stone-200 space-y-5">
              <div>
                <h2 className="text-xl font-bold font-serif text-stone-900">3. Payment</h2>
                <p className="text-sm text-stone-600">
                  Brick proceeds go to Caring Communities Foundation for the Senoia Veterans Memorial. After you place
                  your order we give you an order number and the steps to pay.
                </p>
              </div>
              <fieldset className="space-y-2">
                <legend className="sr-only">How you will pay</legend>
                {Object.entries(PAYMENT_METHODS).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 text-sm text-stone-700">
                    <input
                      type="radio"
                      name={field('paymentMethod')}
                      checked={values.paymentMethod === key}
                      onChange={() => setValues((v) => ({ ...v, paymentMethod: key }))}
                      className="accent-senoia-red"
                    />
                    {label}
                  </label>
                ))}
                {errors.paymentMethod && <p className="text-xs text-red-600">{errors.paymentMethod}</p>}
              </fieldset>

              {/* Honeypot: off-screen and out of the tab order and the accessibility tree. */}
              <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', top: 'auto', width: 1, height: 1, overflow: 'hidden' }}>
                <label htmlFor={field('website')}>Leave this field empty</label>
                <input id={field('website')} type="text" name="website" tabIndex={-1} autoComplete="off" value={values.website} onChange={update('website')} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-stone-100 pt-5">
                <p className="text-lg font-bold text-stone-900">
                  Total: {money(total)}{' '}
                  <span className="text-sm font-normal text-stone-500">
                    ({values.bricks.length} brick{values.bricks.length === 1 ? '' : 's'})
                  </span>
                </p>
                <button
                  type="submit"
                  disabled={status === 'sending'}
                  className="inline-flex items-center px-6 py-3 rounded-xl bg-senoia-red hover:bg-senoia-darkred disabled:opacity-60 text-white text-sm font-semibold shadow-xs transition-colors"
                >
                  <Send className="mr-2 w-4 h-4" />
                  {status === 'sending' ? 'Placing order…' : 'Place order'}
                </button>
              </div>
              {status === 'error' && message && (
                <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5" role="alert">
                  {message}
                </p>
              )}
              <p className="text-xs text-stone-500">
                Protected by Google reCAPTCHA. Your details go to the Senoia Veterans Memorial Committee and are used only
                for your order. Prefer paper?{' '}
                <a href="/documents/veterans-memorial-brick-order-form.pdf" download className="inline-flex items-center gap-1 text-senoia-red hover:underline">
                  <Download className="w-3 h-3" />
                  Download the order form
                </a>
                .
              </p>
            </section>
          </form>
        )}
      </div>
    </div>
  );
}
