import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import { MapContainer, CircleMarker, Marker, Polygon, Popup, Tooltip, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import '@maplibre/maplibre-gl-leaflet';
import { DOWNTOWN_CENTER } from '../../config/site';

/**
 * The downtown map, lazy-loaded by its pages so Leaflet stays out of the first
 * bundle. Pins are vector circles or inline-HTML icons because Leaflet's
 * default marker images break under bundlers.
 *
 * The background is OpenFreeMap's Positron style (OpenStreetMap data, free, no
 * key), drawn by MapLibre as a Leaflet layer: streets, street names and
 * building outlines, but none of the shop and clinic labels and icons the
 * standard OpenStreetMap tiles draw. Those go out of date, and the only places
 * named on this map should be our own pins.
 */
const BASE_STYLE = 'https://tiles.openfreemap.org/styles/positron';
const BASE_ATTRIBUTION =
  '<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

function BaseMap() {
  const map = useMap();
  useEffect(() => {
    const layer = L.maplibreGL({ style: BASE_STYLE, attribution: BASE_ATTRIBUTION }).addTo(map);
    return () => {
      map.removeLayer(layer);
    };
  }, [map]);
  return null;
}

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
      <BaseMap />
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
