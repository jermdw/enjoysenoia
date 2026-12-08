import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import { MapContainer, TileLayer, CircleMarker, Marker, Polygon, Popup, Tooltip, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { DOWNTOWN_CENTER } from '../../config/site';

/**
 * The downtown map, lazy-loaded by its pages so Leaflet stays out of the first
 * bundle. Same choices as the Halloween map (TrickOrTreatMap): OpenStreetMap
 * tiles need no key, and pins are vector circles or inline-HTML icons because
 * Leaflet's default marker images break under bundlers.
 */

const numberIcon = (number, selected) =>
  L.divIcon({
    className: '',
    html: `<span style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;background:${selected ? '#8d321d' : '#2f3618'};color:#fff;font:700 14px system-ui,sans-serif;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)">${number}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -14],
  });

/** Moves to the selected place when the selection changes, not on every render. */
function FlyTo({ place }) {
  const map = useMap();
  useEffect(() => {
    if (place) map.setView([place.lat, place.lng], Math.max(map.getZoom(), 18));
  }, [map, place]);
  return null;
}

/** Frames every pin and zone once, so a far-off key place is not left off screen. */
function FitAll({ points }) {
  const map = useMap();
  useEffect(() => {
    if (points.length > 1) map.fitBounds(points, { padding: [28, 28], maxZoom: 17 });
    // Once, when the map mounts: later selections move the view themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);
  return null;
}

function PlacePopup({ place }) {
  return (
    <Popup>
      <strong>{place.name}</strong>
      {place.address && (<><br />{place.address}</>)}
      <br />
      <Link to={place.to}>Details</Link>
      {place.directions && (
        <>
          {' · '}
          <a href={place.directions} target="_blank" rel="noopener noreferrer">Directions</a>
        </>
      )}
    </Popup>
  );
}

export default function DowntownMap({ places, zones = [], selectedId = null, onSelect, zoom = 17, scrollWheelZoom = false, fit = false }) {
  const placed = places.filter((p) => typeof p.lat === 'number' && typeof p.lng === 'number');
  const selected = placed.find((p) => p.id === selectedId) ?? null;
  const handlers = (place) => (onSelect ? { click: () => onSelect(place.id) } : undefined);

  return (
    <>
    {/* The stripe fill for seasonal zones; .map-zone-stripes (index.css) points at it. */}
    <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute' }}>
      <defs>
        <pattern id="map-zone-stripes" patternUnits="userSpaceOnUse" width="16" height="16" patternTransform="rotate(45)">
          <rect width="8" height="16" fill="#b3261e" />
          <rect x="8" width="8" height="16" fill="#1f6f3a" />
        </pattern>
      </defs>
    </svg>
    <MapContainer center={DOWNTOWN_CENTER} zoom={zoom} scrollWheelZoom={scrollWheelZoom} style={{ height: '100%', width: '100%' }}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      <FlyTo place={selected} />
      {fit && <FitAll points={[...placed.map((p) => [p.lat, p.lng]), ...zones.flatMap((z) => z.polygon)]} />}
      {zones.map((zone) => (
        <Polygon
          key={zone.id}
          positions={zone.polygon}
          pathOptions={{ className: 'map-zone-stripes', color: '#ffffff', weight: 2, fillOpacity: 0.75 }}
        >
          <Tooltip sticky>{zone.name}</Tooltip>
          <Popup>
            <strong>{zone.name}</strong>
            <br />
            {zone.note}
            {zone.url && (
              <>
                <br />
                <a href={zone.url} target="_blank" rel="noopener noreferrer">Market website</a>
              </>
            )}
          </Popup>
        </Polygon>
      ))}
      {placed.map((place) =>
        place.number ? (
          <Marker
            key={place.id}
            position={[place.lat, place.lng]}
            icon={numberIcon(place.number, place.id === selectedId)}
            title={place.name}
            zIndexOffset={1000}
            eventHandlers={handlers(place)}
          >
            <PlacePopup place={place} />
          </Marker>
        ) : (
          <CircleMarker
            key={place.id}
            center={[place.lat, place.lng]}
            radius={place.id === selectedId ? 12 : 8}
            pathOptions={{ color: '#ffffff', weight: 2, fillColor: place.color, fillOpacity: 0.95 }}
            eventHandlers={handlers(place)}
          >
            <PlacePopup place={place} />
          </CircleMarker>
        )
      )}
    </MapContainer>
    </>
  );
}
