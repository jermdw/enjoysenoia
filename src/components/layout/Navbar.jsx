import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, ChevronDown, Search, MapPin, Phone } from 'lucide-react';
import { SHOP_URL, WELCOME_CENTER } from '../../config/site';

// How long a dropdown stays open after the pointer leaves it, so a slightly
// wobbly path from the trigger down into the menu doesn't close it.
const CLOSE_DELAY_MS = 150;

/**
 * The menu, ordered by what visitors come for: what's on, where to eat and
 * shop, the places to see, then the DDA's own pages. An item with `items` is a
 * dropdown; `match` lists the path prefixes that mark it as the current section.
 */
const NAV = [
  {
    label: 'Events',
    match: ['/events', '/past-events', '/band-application'],
    items: [
      { to: '/events', label: 'Upcoming Events' },
      { to: '/past-events', label: 'Past Events' },
      { to: '/band-application', label: 'Perform at an Event' },
    ],
  },
  { label: 'Eat & Shop', to: '/downtown-businesses', match: ['/downtown-business'] },
  {
    label: 'Visit',
    match: ['/map', '/about-the-veterans-memorial', '/veterans-memorial-bricks', '/senoia-history', '/media', '/faq'],
    items: [
      { to: '/map', label: 'Downtown Map' },
      { to: '/contact', label: 'Welcome Center' },
      { to: '/about-the-veterans-memorial', label: 'Senoia Veterans Memorial' },
      { to: '/veterans-memorial-bricks', label: 'Order a Memorial Brick' },
      { to: '/senoia-history', label: 'Senoia History' },
      { to: '/media', label: 'Photo Galleries' },
      { to: '/faq', label: 'FAQ' },
    ],
  },
  { label: 'News', to: '/news', match: ['/news'] },
  {
    label: 'About the DDA',
    match: ['/about-the-dda', '/files-forms', '/dda-business-portal', '/contact'],
    items: [
      { to: '/about-the-dda', label: 'About the DDA' },
      { to: '/files-forms-and-downloads', label: 'Files, Forms & Downloads' },
      { to: '/dda-business-portal', label: 'DDA Business Portal' },
      { to: '/contact', label: 'Contact Us' },
    ],
  },
];

const linkClass = (active) =>
  `px-3 py-2 rounded-md text-sm font-medium transition-colors ${
    active ? 'text-senoia-red font-semibold bg-senoia-cream' : 'text-stone-700 hover:text-senoia-red hover:bg-senoia-cream/60'
  }`;

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  // Which desktop dropdown is open (its label, or null). One value keeps them
  // mutually exclusive, so a pending close never overlaps the next menu.
  const [openMenu, setOpenMenu] = useState(null);
  const [mobileQuery, setMobileQuery] = useState('');
  const closeTimer = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();

  const cancelClose = () => {
    clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };

  const closeMenu = (name) => setOpenMenu((current) => (current === name ? null : current));

  // Close menus on route change
  useEffect(() => {
    setIsOpen(false);
    cancelClose();
    setOpenMenu(null);
  }, [location.pathname, location.search]);

  // Escape closes whichever dropdown is open, wherever focus sits.
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      cancelClose();
      setOpenMenu(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => cancelClose, []);

  // Props for a dropdown's wrapper (trigger + menu). Hover only reacts to a
  // real mouse: on a touch screen a tap fires pointerenter and then click, and
  // the click toggle would immediately undo the hover open. Touch and keyboard
  // use the trigger's click toggle instead.
  const dropdownProps = (name) => ({
    onPointerEnter: (e) => {
      if (e.pointerType !== 'mouse') return;
      cancelClose();
      setOpenMenu(name);
    },
    onPointerLeave: (e) => {
      if (e.pointerType !== 'mouse') return;
      cancelClose();
      closeTimer.current = setTimeout(() => closeMenu(name), CLOSE_DELAY_MS);
    },
    // Closes once focus leaves the dropdown entirely, so tabbing past the last
    // link behaves like moving the pointer away.
    onBlur: (e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) closeMenu(name);
    },
  });

  const toggleMenu = (name) => {
    cancelClose();
    setOpenMenu((current) => (current === name ? null : name));
  };

  const isActive = (item) => item.match.some((prefix) => location.pathname.startsWith(prefix));

  const submitMobileSearch = (e) => {
    e.preventDefault();
    const q = mobileQuery.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
    setMobileQuery('');
  };

  return (
    <header className="sticky top-0 z-50 shadow-sm">
      {/* Welcome Center strip: the answer to "where do I start?" on every page. */}
      <div className="bg-senoia-green text-senoia-cream text-xs sm:text-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-1.5 flex items-center justify-between gap-4">
          <Link to="/contact" className="flex items-center gap-1.5 min-w-0 hover:text-white">
            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              Welcome Center · {WELCOME_CENTER.shortAddress}
              <span className="hidden sm:inline"> · {WELCOME_CENTER.hours}</span>
            </span>
          </Link>
          <a href={WELCOME_CENTER.phoneHref} className="flex items-center gap-1.5 shrink-0 hover:text-white">
            <Phone className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{WELCOME_CENTER.phone}</span>
          </a>
        </div>
      </div>

      <div className="bg-white border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2">
          <div className="flex items-center justify-between gap-4">
            {/* Logo: the DDA seal with the site name beside it */}
            <Link to="/" className="flex items-center gap-3 group shrink-0">
              <img
                src="/dda-seal.png"
                alt="Senoia Downtown Development Authority"
                width="424"
                height="405"
                className="h-12 sm:h-14 w-auto transition-transform group-hover:scale-105"
              />
              <span className="flex flex-col leading-tight">
                <span className="font-serif text-xl sm:text-2xl text-senoia-green">Enjoy Senoia</span>
                <span className="hidden sm:block text-[10px] font-bold tracking-[0.14em] uppercase text-senoia-olive">
                  Downtown Development Authority
                </span>
              </span>
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden lg:flex items-center gap-1" aria-label="Main">
              {NAV.map((item) =>
                item.items ? (
                  <div key={item.label} className="relative" {...dropdownProps(item.label)}>
                    <button
                      type="button"
                      onClick={() => toggleMenu(item.label)}
                      aria-haspopup="true"
                      aria-expanded={openMenu === item.label}
                      className={`flex items-center gap-1 ${linkClass(isActive(item))}`}
                    >
                      <span>{item.label}</span>
                      <ChevronDown className="w-4 h-4" aria-hidden="true" />
                    </button>

                    {openMenu === item.label && (
                      // pt-1 (padding, not margin) keeps the space between trigger
                      // and panel inside the dropdown, so the pointer never leaves it.
                      <div className="absolute left-0 top-full pt-1 z-50">
                        <div className="w-64 rounded-xl shadow-xl bg-white ring-1 ring-black/5 py-2 border border-stone-100">
                          {item.items.map((sub) => (
                            <Link
                              key={sub.to + sub.label}
                              to={sub.to}
                              className="block px-4 py-2.5 text-sm text-stone-700 hover:bg-senoia-cream hover:text-senoia-red"
                            >
                              {sub.label}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <Link key={item.label} to={item.to} className={linkClass(isActive(item))}>
                    {item.label}
                  </Link>
                )
              )}
            </nav>

            {/* Right actions */}
            <div className="hidden lg:flex items-center gap-2">
              <Link
                to="/search"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-stone-700 hover:text-senoia-red hover:bg-senoia-cream/60"
              >
                <Search className="w-4 h-4" aria-hidden="true" />
                <span>Search</span>
              </Link>
              {SHOP_URL ? (
                <a
                  href={SHOP_URL}
                  className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-senoia-red border-2 border-senoia-red hover:bg-senoia-red hover:text-white rounded-lg transition-colors"
                >
                  Shop Senoia
                </a>
              ) : (
                <Link
                  to="/map"
                  className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-senoia-red hover:bg-senoia-darkred rounded-lg shadow-sm transition-colors"
                >
                  Downtown Map
                </Link>
              )}
            </div>

            {/* Mobile menu button */}
            <div className="flex items-center gap-1 lg:hidden">
              <Link
                to="/search"
                className="p-2 rounded-lg text-stone-700 hover:text-senoia-red hover:bg-senoia-cream"
                aria-label="Search the site"
              >
                <Search className="w-6 h-6" />
              </Link>
              <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className="p-2 rounded-lg text-stone-700 hover:text-senoia-red hover:bg-senoia-cream focus:outline-none"
                aria-label="Toggle menu"
                aria-expanded={isOpen}
              >
                {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Drawer */}
        {isOpen && (
          <div className="lg:hidden border-t border-stone-200 bg-white px-4 pt-3 pb-6 space-y-3 shadow-xl max-h-[calc(100vh-7rem)] overflow-y-auto">
            <form onSubmit={submitMobileSearch} role="search" className="flex gap-2">
              <label htmlFor="nav-search" className="sr-only">Search events, businesses and places</label>
              <input
                id="nav-search"
                type="search"
                value={mobileQuery}
                onChange={(e) => setMobileQuery(e.target.value)}
                placeholder="Search events, businesses, places"
                className="flex-1 min-w-0 px-3 py-2.5 rounded-lg border border-stone-300 text-base"
              />
              <button type="submit" className="px-4 py-2.5 rounded-lg bg-senoia-red text-white text-sm font-semibold">
                Search
              </button>
            </form>

            {NAV.map((item) =>
              item.items ? (
                <div key={item.label} className="space-y-1">
                  <div className="px-3 py-2 text-xs font-bold uppercase tracking-wider text-senoia-olive">{item.label}</div>
                  {item.items.map((sub) => (
                    <Link
                      key={sub.to + sub.label}
                      to={sub.to}
                      className="block pl-6 pr-3 py-2.5 rounded-lg text-sm text-stone-700 hover:bg-senoia-cream"
                    >
                      {sub.label}
                    </Link>
                  ))}
                </div>
              ) : (
                <Link
                  key={item.label}
                  to={item.to}
                  className="block px-3 py-2.5 rounded-lg text-base font-medium text-stone-800 hover:bg-senoia-cream"
                >
                  {item.label}
                </Link>
              )
            )}

            {SHOP_URL && (
              <a
                href={SHOP_URL}
                className="block w-full text-center px-4 py-2.5 text-sm font-semibold text-white bg-senoia-red hover:bg-senoia-darkred rounded-lg"
              >
                Shop Senoia
              </a>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
