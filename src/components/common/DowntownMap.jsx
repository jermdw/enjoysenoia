import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import { MapContainer, TileLayer, CircleMarker, Marker, Popup, useMap } from 'react-leaflet';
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

export default function DowntownMap({ places, selectedId = null, onSelect, zoom = 17, scrollWheelZoom = false }) {
  const placed = places.filter((p) => typeof p.lat === 'number' && typeof p.lng === 'number');
  const selected = placed.find((p) => p.id === selectedId) ?? null;
  const handlers = (place) => (onSelect ? { click: () => onSelect(place.id) } : undefined);

  return (
    <MapContainer center={DOWNTOWN_CENTER} zoom={zoom} scrollWheelZoom={scrollWheelZoom} style={{ height: '100%', width: '100%' }}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      <FlyTo place={selected} />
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
  );
}
