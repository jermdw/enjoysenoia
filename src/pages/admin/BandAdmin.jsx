import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Download, ExternalLink } from 'lucide-react';
import {
  ACT_TYPES,
  EVENTS,
  MATERIAL,
  SOUND,
  STATUSES,
  bandApplicationsCsv,
  updateBandApplication,
  watchBandApplications,
} from '../../services/bandApplicationService';

/** Same file-download approach as BrickAdmin (a data: URI mangles commas). */
function downloadCsv(filename, csv) {
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const EMAIL_PROBLEMS = {
  failed: 'Neither the applicant copy nor the staff notice was sent',
  applicant_failed: 'The applicant did not get their copy by email',
  staff_failed: 'The staff notice to welcome@ was not sent',
};

const STATUS_STYLES = {
  new: 'bg-amber-100 text-amber-800',
  reviewing: 'bg-sky-100 text-sky-800',
  booked: 'bg-emerald-100 text-emerald-800',
  not_selected: 'bg-stone-200 text-stone-700',
};

const fmtDate = (ts) => (ts?.toDate ? ts.toDate().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');

const ExtLink = ({ href }) =>
  href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-senoia-red hover:underline break-all" onClick={(e) => e.stopPropagation()}>
      {href.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)}
      <ExternalLink className="inline w-3 h-3 ml-0.5" />
    </a>
  ) : null;

function ApplicationRow({ app, adminEmail }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(app.status);
  const [note, setNote] = useState(app.staffNote || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const dirty = status !== app.status || note !== (app.staffNote || '');

  useEffect(() => {
    setStatus(app.status);
    setNote(app.staffNote || '');
  }, [app.status, app.staffNote]);

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await updateBandApplication(app.id, { status, staffNote: note }, adminEmail);
    } catch (err) {
      console.warn('Band application update failed:', err);
      setError('Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const detail = (label, value) =>
    value ? (
      <>
        <dt className="font-semibold">{label}</dt>
        <dd className="whitespace-pre-wrap">{value}</dd>
      </>
    ) : null;

  return (
    <>
      <tr className="hover:bg-stone-50/80 cursor-pointer align-top" onClick={() => setOpen((o) => !o)}>
        <td className="p-3 font-semibold text-stone-900">
          {open ? <ChevronDown className="inline w-3.5 h-3.5 mr-1" /> : <ChevronRight className="inline w-3.5 h-3.5 mr-1" />}
          {app.actName}
          <span className="block pl-5 text-xs font-normal text-stone-500">
            {ACT_TYPES[app.actType]?.replace(/ \(.*\)$/, '') || app.actType}, {app.members}
          </span>
        </td>
        <td className="p-3 text-xs">{app.genre}<span className="block text-stone-500">{app.hometown}</span></td>
        <td className="p-3 text-xs">
          {app.contactName}
          <span className="block"><a href={`mailto:${app.email}`} className="text-senoia-red hover:underline" onClick={(e) => e.stopPropagation()}>{app.email}</a></span>
          <span className="block text-stone-500">{app.phone}</span>
        </td>
        <td className="p-3 text-xs">
          <div className="flex flex-wrap gap-1">
            {(app.events || []).map((k) => (
              <span key={k} className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-700 whitespace-nowrap">
                {EVENTS[k]?.short || k}
              </span>
            ))}
          </div>
        </td>
        <td className="p-3 text-xs"><ExtLink href={app.musicLink} /></td>
        <td className="p-3 text-xs text-stone-500 whitespace-nowrap">{fmtDate(app.createdAt)}</td>
        <td className="p-3">
          <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${STATUS_STYLES[app.status] || ''}`}>
            {STATUSES[app.status] || app.status}
          </span>
        </td>
      </tr>
      {open && (
        <tr className="bg-stone-50/60">
          <td colSpan={7} className="p-4 sm:p-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-sm text-stone-700">
              <dl className="grid grid-cols-[120px_1fr] gap-x-3 gap-y-1.5 text-xs">
                {detail('About', app.about)}
                {app.website && (<><dt className="font-semibold">Website</dt><dd><ExtLink href={app.website} /></dd></>)}
                {detail('Material', MATERIAL[app.material] || app.material)}
                {detail('Own sound', SOUND[app.sound] || app.sound)}
                {detail('Equipment', app.equipment)}
                {detail('Availability', app.availability)}
                {detail('Usual rate', app.rate)}
                {detail('Their note', app.note)}
                {detail('Events', (app.events || []).map((k) => EVENTS[k]?.label || k).join(', '))}
                {(app.events || []).includes('porchfest') && detail('PorchFest', app.ackTips ? 'Agreed to tips only' : '')}
                {EMAIL_PROBLEMS[app.emailStatus] && (<><dt className="font-semibold text-red-700">Email</dt><dd className="text-red-700">{EMAIL_PROBLEMS[app.emailStatus]}</dd></>)}
                {app.statusUpdatedBy && detail('Last change', `${app.statusUpdatedBy}, ${fmtDate(app.statusUpdatedAt)}`)}
              </dl>
              <div className="space-y-2 rounded-lg border border-stone-200 bg-white p-3 self-start" onClick={(e) => e.stopPropagation()}>
                <label className="block text-xs font-semibold text-stone-800">
                  Status
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm"
                  >
                    {Object.entries(STATUSES).map(([k, label]) => (
                      <option key={k} value={k}>{label}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-semibold text-stone-800">
                  Staff note
                  <textarea
                    rows={3}
                    value={note}
                    maxLength={2000}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. Booked for PorchFest 2027, Main St porch at 3pm"
                    className="mt-1 block w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm font-normal"
                  />
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={!dirty || saving}
                    onClick={save}
                    className="rounded-lg bg-senoia-red px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {saving ? 'Saving…' : 'Save'}
                  </button>
                  {error && <span className="text-xs text-red-700">{error}</span>}
                </div>
                <p className="text-[11px] text-stone-500">Changing the status does not email the act.</p>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

/**
 * Band and musician applications from /band-application, one list for every
 * event. Filter by the event a committee is booking, then export to a sheet.
 */
export default function BandAdmin({ adminEmail }) {
  const [apps, setApps] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [eventFilter, setEventFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('active');

  useEffect(
    () =>
      watchBandApplications(setApps, (err) => {
        console.warn('Band applications failed to load:', err);
        setLoadError('Could not load band applications.');
      }),
    []
  );

  const shown = useMemo(() => {
    if (!apps) return [];
    return apps.filter((a) => {
      if (eventFilter !== 'all' && !(a.events || []).includes(eventFilter)) return false;
      if (statusFilter === 'active') return a.status !== 'not_selected';
      return statusFilter === 'all' || a.status === statusFilter;
    });
  }, [apps, eventFilter, statusFilter]);

  const fileSlug = eventFilter === 'all' ? 'all_events' : eventFilter;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold font-serif text-stone-900">Band Applications</h2>
          <p className="text-xs text-stone-500">
            From <a href="/band-application" className="text-senoia-red hover:underline">/band-application</a>. One
            list for every event: pick an event to see who wants to play it. Click a row for details.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            className="rounded-xl border border-stone-300 px-3 py-2 text-xs font-semibold"
            aria-label="Event"
          >
            <option value="all">All events</option>
            {Object.entries(EVENTS).map(([k, ev]) => (
              <option key={k} value={k}>{ev.short}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-stone-300 px-3 py-2 text-xs font-semibold"
            aria-label="Status"
          >
            <option value="active">All but not selected</option>
            <option value="all">Every status</option>
            {Object.entries(STATUSES).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={!shown.length}
            onClick={() => downloadCsv(`band_applications_${fileSlug}_${new Date().toISOString().slice(0, 10)}.csv`, bandApplicationsCsv(shown))}
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold shadow-xs"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {loadError && <p className="text-sm text-red-700">{loadError}</p>}
      {!apps && !loadError && <p className="text-sm text-stone-500">Loading…</p>}
      {apps && shown.length === 0 && <p className="text-sm text-stone-500">No applications to show.</p>}

      {shown.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-stone-600">
            <thead className="bg-stone-50 text-xs font-semibold uppercase text-stone-500 border-b border-stone-200">
              <tr>
                <th className="p-3">Act</th>
                <th className="p-3">Style</th>
                <th className="p-3">Contact</th>
                <th className="p-3">Events</th>
                <th className="p-3">Listen</th>
                <th className="p-3">Applied</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {shown.map((a) => (
                <ApplicationRow key={a.id} app={a} adminEmail={adminEmail} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
