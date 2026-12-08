import React from 'react';
import { Link } from 'react-router-dom';
import { SHOP_URL, WELCOME_CENTER } from '../../config/site';

/**
 * Two ways to take part: the merch shop and the memorial bricks. Until the
 * shop is live (SHOP_URL in src/config/site.js) its card is the Welcome Center
 * instead, so the row never links to a store that isn't there.
 */
export default function SupportBand() {
  return (
    <section className="py-14 lg:py-20 bg-stone-50 border-b border-stone-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-6">
        {SHOP_URL ? (
          <div className="rounded-xl bg-senoia-cream p-8 space-y-3">
            <p className="text-xs font-bold tracking-[0.14em] uppercase text-senoia-olive">New online shop</p>
            <h2 className="text-2xl sm:text-3xl font-serif text-senoia-green">Take a little Senoia home</h2>
            <p className="text-stone-700">Tees, totes, mugs and decals from the Welcome Center, printed to order and shipped to you.</p>
            <a href={SHOP_URL} className="inline-block px-5 py-3 rounded-lg bg-senoia-red hover:bg-senoia-darkred text-white font-semibold text-sm">
              Shop Senoia merch
            </a>
          </div>
        ) : (
          <div className="rounded-xl bg-senoia-cream p-8 space-y-3">
            <p className="text-xs font-bold tracking-[0.14em] uppercase text-senoia-olive">Stop in and say hello</p>
            <h2 className="text-2xl sm:text-3xl font-serif text-senoia-green">{WELCOME_CENTER.name}</h2>
            <p className="text-stone-700">
              {WELCOME_CENTER.address}. Open {WELCOME_CENTER.hours}. Maps, event information and Senoia merchandise.
            </p>
            <div className="flex flex-wrap gap-3">
              <a
                href={WELCOME_CENTER.directions}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block px-5 py-3 rounded-lg bg-senoia-red hover:bg-senoia-darkred text-white font-semibold text-sm"
              >
                Get directions
              </a>
              <Link to="/contact" className="inline-block px-5 py-3 rounded-lg border border-senoia-olive text-senoia-green font-semibold text-sm hover:bg-white">
                Contact us
              </Link>
            </div>
          </div>
        )}

        <div className="rounded-xl bg-senoia-green text-senoia-cream p-8 space-y-3">
          <p className="text-xs font-bold tracking-[0.14em] uppercase text-senoia-sand">Senoia Veterans Memorial</p>
          <h2 className="text-2xl sm:text-3xl font-serif text-white">Honor a veteran with an engraved brick</h2>
          <p>Standard bricks are $250 and large bricks are $500. Order online in a few minutes.</p>
          <Link to="/veterans-memorial-bricks" className="inline-block px-5 py-3 rounded-lg bg-white hover:bg-senoia-cream text-senoia-green font-semibold text-sm">
            Order a brick
          </Link>
        </div>
      </div>
    </section>
  );
}
