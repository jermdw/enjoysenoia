import React, { useState, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Building2, Search, Phone, MapPin, ExternalLink, Utensils, ShoppingBag, Scissors, Stethoscope, Landmark, BedDouble } from 'lucide-react';
import SEO from '../components/common/SEO';
import { getBusinesses, useContentOverrides } from '../services/dataService';
import { fuzzyMatchAny } from '../utils/fuzzySearch';
import { webflowAsset } from '../utils/webflowAsset';

/**
 * The directory's filters. `label` is also the value stored in each record's
 * `category` (hand-assigned in data/business_categories.json), so a filter is
 * an exact match on one field rather than a guess made from the business name.
 *
 * A handful of records are still "Downtown Business", which belongs to no
 * filter on purpose: their category could not be established from the name or
 * their own website, and inventing one would put a real business under the
 * wrong heading. They appear under "All Businesses" until the DDA says what
 * they are.
 */
const CATEGORY_MAP = [
  { id: 'all', label: 'All Businesses', icon: Building2 },
  { id: 'dining', label: 'Dining & Drinks', icon: Utensils },
  { id: 'shopping', label: 'Shopping & Retail', icon: ShoppingBag },
  { id: 'stay', label: 'Stay & Tours', icon: BedDouble },
  { id: 'community', label: 'Civic & Historic', icon: Landmark },
  { id: 'services', label: 'Services & Salons', icon: Scissors },
  { id: 'health', label: 'Health & Medical', icon: Stethoscope }
];

/**
 * "All Businesses" is shown as sections in CATEGORY_MAP order, so a visitor
 * meets restaurants and shops first rather than whatever sorts first by name.
 * Listings in no filter's category come last, under OTHER_HEADING.
 */
const OTHER_HEADING = 'More Downtown Businesses';
function groupByCategory(list) {
  const sections = CATEGORY_MAP.filter((c) => c.id !== 'all').map((c) => ({
    ...c,
    items: list.filter((b) => b.category === c.label),
  }));
  const known = new Set(CATEGORY_MAP.map((c) => c.label));
  sections.push({ id: 'other', label: OTHER_HEADING, icon: Building2, items: list.filter((b) => !known.has(b.category)) });
  return sections.filter((section) => section.items.length > 0);
}

export default function BusinessesPage() {
  // The category lives in the address (?category=dining), so the home page
  // shortcuts open the directory filtered and the menu's plain link clears it.
  const [searchParams, setSearchParams] = useSearchParams();
  const wanted = searchParams.get('category');
  const selectedCat = CATEGORY_MAP.some((c) => c.id === wanted) ? wanted : 'all';
  const setSelectedCat = (id) => setSearchParams(id === 'all' ? {} : { category: id }, { replace: true });
  const [searchQuery, setSearchQuery] = useState('');
  useContentOverrides();
  const businesses = getBusinesses();

  const filteredBusinesses = useMemo(() => {
    return businesses.filter((biz) => {
      // Category Match
      let matchesCat = true;
      if (selectedCat !== 'all') {
        const catConfig = CATEGORY_MAP.find(c => c.id === selectedCat);
        matchesCat = biz.category === catConfig?.label;
      }

      // Search match, forgiving small typos in the query.
      const q = searchQuery.trim();
      const matchesSearch = !q || fuzzyMatchAny([biz.name, biz.category, biz.address], q);

      return matchesCat && matchesSearch;
    });
  }, [businesses, selectedCat, searchQuery]);

  // Sections only for the whole directory; a filter or a search is one list.
  const sections =
    selectedCat === 'all' && !searchQuery.trim()
      ? groupByCategory(filteredBusinesses)
      : [{ id: 'results', label: '', items: filteredBusinesses }];

  return (
    <div className="py-12 sm:py-16 bg-stone-50 min-h-screen">
      <SEO
        title="Downtown Senoia Business Directory"
        description="Explore dining, boutique shopping, professional services, salons, and medical providers in walkable historic downtown Senoia, GA."
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Header */}
        <div className="max-w-3xl space-y-3">
          <div className="inline-flex items-center space-x-2 text-senoia-red font-semibold text-sm tracking-wide uppercase">
            <Building2 className="w-4 h-4 text-senoia-gold" />
            <span>Merchant Directory</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold font-serif text-stone-900">
            Downtown Senoia Businesses
          </h1>
          <p className="text-stone-600 text-base sm:text-lg">
            Support local! Stroll through our vibrant downtown for award-winning dining, unique boutiques, personal wellness, and professional services.
          </p>
        </div>

        {/* Search & Categories */}
        <div className="space-y-4 bg-white p-5 rounded-2xl shadow-xs border border-stone-200">
          {/* Search Bar */}
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by business name, keyword, or specialty..."
              className="w-full pl-12 pr-4 py-3 text-sm sm:text-base rounded-xl bg-stone-50 border border-stone-200 focus:outline-none focus:ring-2 focus:ring-senoia-gold"
            />
          </div>

          {/* Category Filter Pills: one row to swipe on a phone, wrapping on wider screens */}
          <div className="-mx-5 px-5 sm:mx-0 sm:px-0 flex flex-nowrap sm:flex-wrap gap-2 pt-2 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filter by category">
            {CATEGORY_MAP.map((cat) => {
              const Icon = cat.icon;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCat(cat.id)}
                  aria-pressed={selectedCat === cat.id}
                  className={`shrink-0 whitespace-nowrap inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all ${
                    selectedCat === cat.id
                      ? 'bg-senoia-red text-white shadow-xs scale-102'
                      : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Results Counter */}
        <div className="flex items-center justify-between text-xs sm:text-sm text-stone-500 font-medium px-1">
          <span>Showing {filteredBusinesses.length} {filteredBusinesses.length === 1 ? 'business' : 'businesses'}</span>
          {(selectedCat !== 'all' || searchQuery) && (
            <button
              onClick={() => { setSelectedCat('all'); setSearchQuery(''); }}
              className="text-senoia-red hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>

        {/* Directory Grid */}
        {filteredBusinesses.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-2xl border border-stone-200 space-y-3">
            <p className="text-lg font-serif font-bold text-stone-700">No matching businesses found</p>
            <p className="text-sm text-stone-500">Try changing your search keywords or category filters.</p>
          </div>
        ) : (
          <div className="space-y-10">
            {sections.map((section) => (
              <section key={section.id} aria-labelledby={sections.length > 1 ? `cat-${section.id}` : undefined} className="space-y-4">
                {sections.length > 1 && (
                  <h2 id={`cat-${section.id}`} className="flex items-baseline gap-3 text-2xl font-serif font-bold text-senoia-green">
                    {section.label}
                    <span className="text-sm font-sans font-medium text-stone-500">{section.items.length}</span>
                  </h2>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                  {section.items.map((biz) => (
                    <BusinessCard key={biz.slug || biz.name} biz={biz} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * One listing. On a phone it is a short row (thumbnail beside the name) so the
 * directory doesn't run to dozens of screens; from sm up it is a picture card.
 */
function BusinessCard({ biz }) {
  const external = biz.website || biz.facebook;
  return (
    <div className="group relative flex flex-row sm:flex-col bg-white rounded-2xl overflow-hidden border border-stone-200/90 shadow-xs hover:shadow-lg transition-all duration-200">
      <div className="relative w-28 shrink-0 self-stretch sm:w-auto sm:aspect-[16/10] bg-stone-100 overflow-hidden">
        <img
          src={biz.image || webflowAsset('site/63c02a9715862f97c89838c5_Untitled__1200___628_px___16_.webp')}
          alt=""
          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
        />
        <div className="hidden sm:block absolute top-3 left-3">
          <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-white/95 text-stone-800 shadow-xs border border-stone-200/50">
            {biz.category || 'Downtown Business'}
          </span>
        </div>
      </div>

      <div className="min-w-0 flex-grow p-4 sm:p-5 flex flex-col justify-between gap-3">
        <div className="space-y-1.5">
          <h3 className="text-base sm:text-lg font-bold font-serif text-stone-900 group-hover:text-senoia-red transition-colors leading-snug">
            {/* The name link covers the card, so the whole card opens the profile. */}
            <Link to={`/downtown-business/${biz.slug}`} className="after:absolute after:inset-0">
              {biz.name}
            </Link>
          </h3>
          {biz.summary && <p className="text-sm text-stone-600 line-clamp-2">{biz.summary}</p>}
          <div className="space-y-1 text-xs sm:text-sm text-stone-600">
            {biz.address && (
              <p className="flex items-center gap-2 text-stone-500">
                <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0" aria-hidden="true" />
                <span className="truncate">{biz.address.replace(/,?\s*Senoia,?\s*(GA|Georgia)[\s,]*30276$/i, '') || biz.address}</span>
              </p>
            )}
            {biz.phone && (
              <a href={`tel:${biz.phone}`} className="relative z-10 flex items-center gap-2 hover:text-senoia-red transition-colors w-fit">
                <Phone className="w-3.5 h-3.5 text-senoia-gold shrink-0" aria-hidden="true" />
                <span>{biz.phone}</span>
              </a>
            )}
          </div>
        </div>

        {external && (
          <div className="hidden sm:flex pt-3 border-t border-stone-100 items-center justify-between gap-2">
            <a
              href={external}
              target="_blank"
              rel="noopener noreferrer"
              className="relative z-10 inline-flex items-center space-x-1.5 text-xs font-semibold text-senoia-red hover:text-senoia-darkred"
            >
              <span>{biz.website ? 'Visit Website' : 'Facebook Page'}</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
            <span className="text-xs font-medium text-stone-500">View profile</span>
          </div>
        )}
      </div>
    </div>
  );
}
