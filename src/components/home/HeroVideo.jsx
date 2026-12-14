import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, MapPin } from 'lucide-react';
import { webflowAsset } from '../../utils/webflowAsset';

const VIDEO = 'site/63591d0e6197414d4ebc7427_enjoysenoia-hero-r2';

/**
 * The downtown video band at the very top of the home page (restored from the
 * pre-redesign site). The events section follows straight after it. Visitors
 * who ask their device for reduced motion get the still poster instead.
 */
export default function HeroVideo() {
  const videoRef = useRef(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    video.play().catch(() => {
      // Autoplay refused (data saver, low power mode): the poster stays up.
    });
  }, []);

  return (
    <section className="relative h-[62vh] min-h-[420px] max-h-[680px] w-full flex items-center justify-center overflow-hidden bg-stone-900">
      <video
        ref={videoRef}
        loop
        muted
        playsInline
        preload="metadata"
        poster={webflowAsset(`${VIDEO}-poster-00001.jpg`)}
        className="absolute inset-0 w-full h-full object-cover object-center opacity-75"
        aria-hidden="true"
      >
        <source src={webflowAsset(`${VIDEO}-transcode.webm`)} type="video/webm" />
        <source src={webflowAsset(`${VIDEO}-transcode.mp4`)} type="video/mp4" />
      </video>

      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-black/25" />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center text-white space-y-5">
        <p className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs sm:text-sm font-medium tracking-wide uppercase text-senoia-cream">
          <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
          Historic Senoia, Georgia
        </p>
        <h1 className="text-4xl sm:text-6xl lg:text-7xl font-serif tracking-tight drop-shadow-lg">Enjoy Senoia</h1>
        <p className="text-lg sm:text-2xl font-light text-stone-100 drop-shadow">
          The perfect setting. <span className="italic">For life.</span>
        </p>
        <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-3">
          <a
            href="#whats-on"
            className="w-full sm:w-auto inline-flex items-center justify-center px-6 py-3.5 rounded-lg bg-senoia-red hover:bg-senoia-darkred text-white font-semibold shadow-lg"
          >
            See what's on
            <ArrowDown className="ml-2 w-4 h-4" aria-hidden="true" />
          </a>
          <Link
            to="/downtown-businesses"
            className="w-full sm:w-auto inline-flex items-center justify-center px-6 py-3.5 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/30 text-white font-semibold shadow-lg"
          >
            Browse downtown
          </Link>
        </div>
      </div>
    </section>
  );
}
