import React, { Component, Suspense, lazy, useEffect, useRef, useState } from 'react';

const DowntownMap = lazy(() => import('./DowntownMap'));

const Note = ({ children }) => (
  <div className="h-full flex items-center justify-center p-6 text-center text-sm text-stone-600" role="status">
    {children}
  </div>
);

/**
 * The map is an extra, never the page: if its code fails to download or it
 * throws while drawing, this shows a line of text in its box and the list of
 * places beside it carries on working.
 */
class MapBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error('Downtown map failed to draw', error);
  }

  render() {
    return this.state.failed ? <Note>The map could not be shown on this device. The places are listed here instead.</Note> : this.props.children;
  }
}

/**
 * DowntownMap, downloaded only once its box is near the screen. The map code is
 * about 1 MB, so a visitor who never scrolls to the map never pays for it. Fills
 * its parent, which sets the size.
 */
export default function LazyDowntownMap(props) {
  const box = useRef(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    if (near || !box.current) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: '300px' }
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [near]);

  return (
    <div ref={box} className="h-full w-full">
      {near && (
        <MapBoundary>
          <Suspense fallback={<Note>Loading the map…</Note>}>
            <DowntownMap {...props} />
          </Suspense>
        </MapBoundary>
      )}
    </div>
  );
}
