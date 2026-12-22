import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate, Outlet } from 'react-router-dom';
import Layout from './components/layout/Layout';
import NotFoundNotice from './components/common/NotFoundNotice';
import HomePage from './pages/HomePage';
// Every page but the home page loads on first visit to it, and each event
// micro-site only on its own site or path, so the home page doesn't download
// forms, the auction or three other sites' pages up front.
const AboutDDAPage = lazy(() => import('./pages/AboutDDAPage'));
const VeteransMemorialPage = lazy(() => import('./pages/VeteransMemorialPage'));
const BrickOrderPage = lazy(() => import('./pages/BrickOrderPage'));
const BandApplicationPage = lazy(() => import('./pages/BandApplicationPage'));
const FilesFormsPage = lazy(() => import('./pages/FilesFormsPage'));
const SenoiaHistoryPage = lazy(() => import('./pages/SenoiaHistoryPage'));
const BusinessPortalPage = lazy(() => import('./pages/BusinessPortalPage'));
const EventsPage = lazy(() => import('./pages/EventsPage'));
const EventDetailPage = lazy(() => import('./pages/EventDetailPage'));
const PastEventsPage = lazy(() => import('./pages/PastEventsPage'));
const BusinessesPage = lazy(() => import('./pages/BusinessesPage'));
const BusinessDetailPage = lazy(() => import('./pages/BusinessDetailPage'));
const MediaPage = lazy(() => import('./pages/MediaPage'));
const NewsPage = lazy(() => import('./pages/NewsPage'));
const NewsDetailPage = lazy(() => import('./pages/NewsDetailPage'));
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage'));
const FaqPage = lazy(() => import('./pages/FaqPage'));
const ContactPage = lazy(() => import('./pages/ContactPage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const MapPage = lazy(() => import('./pages/MapPage'));
const SponsorLogoPage = lazy(() => import('./pages/SponsorLogoPage'));
const VolunteerPage = lazy(() => import('./pages/VolunteerPage'));
const VolunteerCancelPage = lazy(() => import('./pages/VolunteerCancelPage'));
// The admin pages, and the story editor they carry, load only when someone
// opens /admin, so visitors never download them.
const AdminLoginPage = lazy(() => import('./pages/AdminLoginPage'));
const AdminPortalPage = lazy(() => import('./pages/AdminPortalPage'));
const MasqueradePage = lazy(() => import('./masquerade/MasqueradePage'));
const RedCarpetPage = lazy(() => import('./masquerade/RedCarpetPage'));
const HalloweenPage = lazy(() => import('./halloween/HalloweenPage'));
const ChristmasPage = lazy(() => import('./christmas/ChristmasPage'));
const AuctionPage = lazy(() => import('./christmas/AuctionPage'));

/**
 * The Masquerade has its own domain, served from the same build. There the page
 * lives at the root, so the address reads thehalloweenmasquerade.com rather than
 * .../masquerade; every other path folds back to it. Includes the Firebase
 * default hostnames of the `thehalloweenmasquerade` Hosting site and its
 * preview channels (thehalloweenmasquerade--<channel>.web.app).
 */
const MASQUERADE_HOST = /(^|\.)thehalloweenmasquerade(\.com|\.firebaseapp\.com|(--[\w-]+)?\.web\.app)$/;

/**
 * The Senoia Halloween site works the same way: its own domain, served from the
 * same build, page at the root so the address stays clean. Changing the domain
 * means changing this pattern and `seo.url` in
 * src/halloween/data/halloweenDetails.js together.
 */
const HALLOWEEN_HOST = /(^|\.)senoiahalloween(\.com|\.firebaseapp\.com|(--[\w-]+)?\.web\.app)$/;

/**
 * Christmas in Senoia lives on a subdomain of the DDA's own domain rather than
 * a domain of its own, so there is nothing to register or renew. It is still a
 * separate Hosting site (`senoiachristmas`), because only a separate site can
 * serve an index.html whose static head names the sponsor for link unfurlers
 * (scripts/build-microsite-html.mjs). Also matches that site's Firebase default
 * hostnames and preview channels (senoiachristmas--<channel>.web.app).
 * Changing the domain means changing this pattern and `seo.url` in
 * src/christmas/data/christmasDetails.js together.
 */
const CHRISTMAS_HOST = /^christmas\.enjoysenoia\.com$|(^|\.)senoiachristmas(\.firebaseapp\.com|(--[\w-]+)?\.web\.app)$/;

/**
 * The DDA chrome (navbar + footer) as a layout route, so routes that carry
 * their own branding — the Masquerade micro-site — can opt out of it.
 */
function AdminLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-stone-100 text-sm text-stone-500" role="status">
      Loading the portal…
    </div>
  );
}

/** Holds the page's space while its code loads (usually a blink). */
function PageLoading() {
  return <div className="min-h-screen bg-stone-50" aria-busy="true" />;
}

function DDALayout() {
  return (
    <Layout>
      {/* The navbar and footer stay put while a page's code loads. */}
      <Suspense fallback={<PageLoading />}>
        <Outlet />
      </Suspense>
    </Layout>
  );
}

export default function App() {
  if (HALLOWEEN_HOST.test(window.location.hostname)) {
    return (
      <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/" element={<HalloweenPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    );
  }

  if (CHRISTMAS_HOST.test(window.location.hostname)) {
    return (
      <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/" element={<ChristmasPage />} />
        <Route path="/auction" element={<AuctionPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    );
  }

  if (MASQUERADE_HOST.test(window.location.hostname)) {
    return (
      <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/" element={<MasqueradePage />} />
        <Route path="/red-carpet" element={<RedCarpetPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<PageLoading />}>
    <Routes>
      {/* Standalone micro-site: no Enjoy Senoia navbar or footer. */}
      <Route path="/masquerade" element={<MasqueradePage />} />
      <Route path="/masquerade/red-carpet" element={<RedCarpetPage />} />
      <Route path="/halloween" element={<HalloweenPage />} />
      <Route path="/christmas" element={<ChristmasPage />} />
      <Route path="/christmas/auction" element={<AuctionPage />} />

      <Route element={<DDALayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/about-the-dda" element={<AboutDDAPage />} />
        <Route path="/about-the-veterans-memorial" element={<VeteransMemorialPage />} />
        <Route path="/veterans-memorial-bricks" element={<BrickOrderPage />} />
        <Route path="/band-application" element={<BandApplicationPage />} />
        <Route path="/files-forms-and-downloads" element={<FilesFormsPage />} />
        <Route path="/senoia-history" element={<SenoiaHistoryPage />} />
        <Route path="/dda-business-portal" element={<BusinessPortalPage />} />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/map" element={<MapPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/sponsor-logo" element={<SponsorLogoPage />} />
        <Route path="/volunteer/:eventSlug" element={<VolunteerPage />} />
        <Route path="/volunteer-cancel" element={<VolunteerCancelPage />} />
        
        {/* Events Routes */}
        <Route path="/events" element={<EventsPage />} />
        <Route path="/events/:slug" element={<EventDetailPage />} />
        <Route path="/past-events" element={<PastEventsPage />} />
        
        {/* Business Directory Routes */}
        <Route path="/downtown-businesses" element={<BusinessesPage />} />
        <Route path="/downtown-business/:slug" element={<BusinessDetailPage />} />
        
        {/* Media & News Routes */}
        <Route path="/media" element={<MediaPage />} />
        <Route path="/news" element={<NewsPage />} />
        <Route path="/news/:slug" element={<NewsDetailPage />} />
        
        {/* Legal & Governance */}
        <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
        
        {/* Admin Portal */}
        <Route path="/admin" element={<Suspense fallback={<AdminLoading />}><AdminLoginPage /></Suspense>} />
        <Route path="/admin/dashboard" element={<Suspense fallback={<AdminLoading />}><AdminPortalPage /></Suspense>} />

        {/* Anything else: say so, rather than quietly landing on the home
            page, so a mistyped or out-of-date link reads as one. Old Webflow
            URLs that moved get a redirect in firebase.json instead. */}
        <Route
          path="*"
          element={
            <NotFoundNotice
              title="Page not found"
              message="We couldn't find that page. It may have moved when the site was rebuilt. Try the search in the menu above, or start from the home page."
              backTo="/"
              backLabel="Go to the home page"
            />
          }
        />
      </Route>
    </Routes>
    </Suspense>
  );
}
