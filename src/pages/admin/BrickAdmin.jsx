import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Download, ExternalLink } from 'lucide-react';
import {
  CCF_DONATE_URL,
  CERTIFICATES,
  PAYMENT_METHODS,
  SIZES,
  STATUSES,
  brickOrdersCsv,
  money,
  updateBrickOrder,
  watchBrickOrders,
} from '../../services/brickOrderService';

/** Same file-download approach as VolunteerAdmin (a data: URI mangles commas). */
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

const STATUS_STYLES = {
  new: 'bg-amber-100 text-amber-800',
  paid: 'bg-emerald-100 text-emerald-800',
  engraving: 'bg-sky-100 text-sky-800',
  installed: 'bg-stone-200 text-stone-800',
  cancelled: 'bg-red-100 text-red-700',
};

const fmtDate = (ts) => (ts?.toDate ? ts.toDate().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');

function OrderRow({ order, adminEmail }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(order.status);
  const [note, setNote] = useState(order.staffNote || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const dirty = status !== order.status || note !== (order.staffNote || '');

  useEffect(() => {
    setStatus(order.status);
    setNote(order.staffNote || '');
  }, [order.status, order.staffNote]);

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await updateBrickOrder(order.id, { status, staffNote: note }, adminEmail);
    } catch (err) {
      console.warn('Brick order update failed:', err);
      setError('Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <tr className="hover:bg-stone-50/80 cursor-pointer" onClick={() => setOpen((o) => !o)}>
        <td className="p-3 font-mono text-xs font-semibold text-stone-900 whitespace-nowrap">
          {open ? <ChevronDown className="inline w-3.5 h-3.5 mr-1" /> : <ChevronRight className="inline w-3.5 h-3.5 mr-1" />}
          {order.orderNumber || order.id}
        </td>
        <td className="p-3 text-xs text-stone-500 whitespace-nowrap">{fmtDate(order.createdAt)}</td>
        <td className="p-3 font-medium text-stone-900">{order.name}</td>
        <td className="p-3 text-xs">
          {(order.bricks || []).map((b) => SIZES[b.size]?.label.replace(' Brick', '') || b.size).join(', ')}
        </td>
        <td className="p-3 font-semibold text-stone-900">{money(order.total)}</td>
        <td className="p-3 text-xs capitalize">{order.paymentMethod}</td>
        <td className="p-3">
          <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLES[order.status] || ''}`}>
            {STATUSES[order.status] || order.status}
          </span>
        </td>
      </tr>
      {open && (
        <tr className="bg-stone-50/60">
          <td colSpan={7} className="p-4 sm:p-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-sm text-stone-700">
              <div className="space-y-4">
                {(order.bricks || []).map((b, i) => (
                  <div key={i} className="space-y-1">
                    <p className="text-xs font-semibold text-stone-600">
                      Brick {i + 1}: {SIZES[b.size]?.label} ({money(SIZES[b.size]?.price ?? 0)})
                    </p>
                    <pre className="rounded-md bg-[#7a3420] px-4 py-2 text-center font-mono text-[13px] font-bold leading-5 text-[#f3e6c8] whitespace-pre-wrap">
                      {(b.lines || []).join('\n').replace(/\n+$/, '') || ' '}
                    </pre>
                    {b.symbol && <p className="text-xs">Symbol requested: {b.symbol}</p>}
                  </div>
                ))}
              </div>
              <div className="space-y-3">
                <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1 text-xs">
                  <dt className="font-semibold">Email</dt>
                  <dd><a href={`mailto:${order.email}`} className="text-senoia-red hover:underline">{order.email}</a></dd>
                  <dt className="font-semibold">Phone</dt>
                  <dd>{order.phone}</dd>
                  <dt className="font-semibold">Address</dt>
                  <dd>{order.address}<br />{order.city}, {order.state} {order.zip}</dd>
                  <dt className="font-semibold">Certificate</dt>
                  <dd>{order.certificate === 'none' ? 'None' : `${CERTIFICATES[order.certificate]?.replace('Mail me a certificate ', '')} ${order.certificateName}`}</dd>
                  <dt className="font-semibold">Paying by</dt>
                  <dd>{PAYMENT_METHODS[order.paymentMethod] || order.paymentMethod}</dd>
                  {order.note && (<><dt className="font-semibold">Buyer note</dt><dd className="whitespace-pre-wrap">{order.note}</dd></>)}
                  {order.emailStatus === 'failed' && (<><dt className="font-semibold text-red-700">Email</dt><dd className="text-red-700">Confirmation email failed to send</dd></>)}
                  {order.statusUpdatedBy && (<><dt className="font-semibold">Last change</dt><dd>{order.statusUpdatedBy}, {fmtDate(order.statusUpdatedAt)}</dd></>)}
                </dl>
                <div className="space-y-2 rounded-lg border border-stone-200 bg-white p-3" onClick={(e) => e.stopPropagation()}>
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
                      rows={2}
                      value={note}
                      maxLength={2000}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="e.g. CCF donation received 12/9, receipt #..."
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
                </div>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

/**
 * Veterans Memorial brick orders. Orders arrive from /veterans-memorial-bricks
 * through the submitBrickOrder function; staff mark them paid when the CCF
 * donation (matched by the order number in its notes), check or cash arrives.
 */
export default function BrickAdmin({ adminEmail }) {
  const [orders, setOrders] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState('open');

  useEffect(
    () =>
      watchBrickOrders(setOrders, (err) => {
        console.warn('Brick orders failed to load:', err);
        setLoadError('Could not load brick orders.');
      }),
    []
  );

  const shown = useMemo(() => {
    if (!orders) return [];
    if (filter === 'all') return orders;
    if (filter === 'open') return orders.filter((o) => o.status !== 'installed' && o.status !== 'cancelled');
    return orders.filter((o) => o.status === filter);
  }, [orders, filter]);

  const counts = useMemo(() => {
    const c = { bricks: 0, paid: 0, unpaid: 0 };
    for (const o of orders || []) {
      if (o.status === 'cancelled') continue;
      c.bricks += o.bricks?.length || 0;
      if (o.status === 'new') c.unpaid += o.total || 0;
      else c.paid += o.total || 0;
    }
    return c;
  }, [orders]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold font-serif text-stone-900">Veterans Memorial Bricks</h2>
          <p className="text-xs text-stone-500">
            Online orders from <a href="/veterans-memorial-bricks" className="text-senoia-red hover:underline">/veterans-memorial-bricks</a>.
            Buyers pay on the{' '}
            <a href={CCF_DONATE_URL} target="_blank" rel="noopener noreferrer" className="text-senoia-red hover:underline">
              CCF fund page <ExternalLink className="inline w-3 h-3" />
            </a>{' '}
            with the order number in the notes, or by check or cash.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="rounded-xl border border-stone-300 px-3 py-2 text-xs font-semibold"
            aria-label="Show orders"
          >
            <option value="open">Open orders</option>
            <option value="all">All orders</option>
            {Object.entries(STATUSES).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={!shown.length}
            onClick={() => downloadCsv(`brick_orders_${new Date().toISOString().slice(0, 10)}.csv`, brickOrdersCsv(shown))}
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold shadow-xs"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {orders && (
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl border border-stone-200 p-3"><p className="text-xl font-bold text-stone-900">{counts.bricks}</p><p className="text-xs text-stone-500">Bricks ordered</p></div>
          <div className="rounded-xl border border-stone-200 p-3"><p className="text-xl font-bold text-emerald-700">{money(counts.paid)}</p><p className="text-xs text-stone-500">Marked paid</p></div>
          <div className="rounded-xl border border-stone-200 p-3"><p className="text-xl font-bold text-amber-700">{money(counts.unpaid)}</p><p className="text-xs text-stone-500">Awaiting payment</p></div>
        </div>
      )}

      {loadError && <p className="text-sm text-red-700">{loadError}</p>}
      {!orders && !loadError && <p className="text-sm text-stone-500">Loading…</p>}
      {orders && shown.length === 0 && <p className="text-sm text-stone-500">No orders to show.</p>}

      {shown.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-stone-600">
            <thead className="bg-stone-50 text-xs font-semibold uppercase text-stone-500 border-b border-stone-200">
              <tr>
                <th className="p-3">Order</th>
                <th className="p-3">Date</th>
                <th className="p-3">Name</th>
                <th className="p-3">Bricks</th>
                <th className="p-3">Total</th>
                <th className="p-3">Paying by</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {shown.map((o) => (
                <OrderRow key={o.id} order={o} adminEmail={adminEmail} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
