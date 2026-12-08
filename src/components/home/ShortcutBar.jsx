import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';

const SHORTCUTS = [
  { label: 'Events calendar', to: '/events' },
  { label: 'Restaurants', to: '/downtown-businesses?category=dining' },
  { label: 'Shops', to: '/downtown-businesses?category=shopping' },
  { label: 'Downtown map', to: '/map' },
  { label: 'Welcome Center', to: '/contact' },
  { label: 'Veterans Memorial', to: '/about-the-veterans-memorial' },
  { label: "Farmers' Market", to: '/events/senoia-farmers-market' },
  { label: 'Forms & applications', to: '/files-forms-and-downloads' },
];

/** Site search and the handful of places most visits are headed, right under the hero. */
export default function ShortcutBar() {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const submit = (e) => {
    e.preventDefault();
    const q = query.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  };

  return (
    <section className="bg-senoia-olive text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-5">
        <form onSubmit={submit} role="search" className="flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-6">
          <label htmlFor="home-search" className="font-serif text-xl sm:text-2xl shrink-0">
            What can we help you find?
          </label>
          <div className="flex flex-1 rounded-lg overflow-hidden bg-white">
            <input
              id="home-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Try “farmers market” or “pizza”"
              className="flex-1 min-w-0 px-4 py-3 text-base text-stone-900 placeholder:text-stone-500 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 bg-senoia-red hover:bg-senoia-darkred text-white font-semibold text-sm"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              Search
            </button>
          </div>
        </form>
        <nav aria-label="Shortcuts" className="flex flex-wrap gap-2">
          {SHORTCUTS.map((s) => (
            <Link
              key={s.label}
              to={s.to}
              className="px-4 py-2.5 rounded-full border border-white/50 bg-white/10 hover:bg-white hover:text-senoia-green text-sm font-semibold transition-colors"
            >
              {s.label}
            </Link>
          ))}
        </nav>
      </div>
    </section>
  );
}
