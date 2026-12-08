import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import { MapContainer, TileLayer, CircleMarker, Marker, Polygon, Popup, Tooltip, useMap } from 'react-leaflet';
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

/**
 * Positron is a cool grey. These repaint it in the seal's cream, sand and olive
 * so the map sits with the rest of the site: [layer id, paint property, colour].
 * A layer the style no longer has is skipped.
 */
const WARM_PAINT = [
  ['background', 'background-color', '#f3eddb'],
  ['landuse_residential', 'fill-color', '#f0e9d4'],
  ['park', 'fill-color', '#dfe2c0'],
  ['landcover_wood', 'fill-color', '#d6dbb4'],
  ['water', 'fill-color', '#b7cbc6'],
  ['waterway', 'line-color', '#b7cbc6'],
  ['building', 'fill-color', '#e3d8b6'],
  ['building', 'fill-outline-color', '#cfc198'],
  ['highway_path', 'line-color', '#e6dcc0'],
  ['highway_minor', 'line-color', '#fffdf7'],
  ['highway_major_casing', 'line-color', '#cdbf96'],
  ['highway_major_inner', 'line-color', '#fffdf7'],
  ['highway_major_subtle', 'line-color', '#e0d5b3'],
  ['highway_motorway_casing', 'line-color', '#cdbf96'],
  ['railway', 'line-color', '#c9bc95'],
  ['railway_dashline', 'line-color', '#f6f2e4'],
  ['railway_service', 'line-color', '#c9bc95'],
  ['railway_service_dashline', 'line-color', '#f6f2e4'],
  ['highway-name-path', 'text-color', '#8a7c57'],
  ['highway-name-minor', 'text-color', '#5f5435'],
  ['highway-name-major', 'text-color', '#4a4128'],
  ['highway-name-minor', 'text-halo-color', '#f6f2e4'],
  ['highway-name-major', 'text-halo-color', '#f6f2e4'],
  ['water_name_point_label', 'text-color', '#4f6b66'],
  ['water_name_line_label', 'text-color', '#4f6b66'],
  ['waterway_line_label', 'text-color', '#4f6b66'],
  ['label_other', 'text-color', '#2f3618'],
  ['label_village', 'text-color', '#2f3618'],
  ['label_town', 'text-color', '#2f3618'],
  ['label_city', 'text-color', '#2f3618'],
  ['label_other', 'text-halo-color', '#f6f2e4'],
  ['label_village', 'text-halo-color', '#f6f2e4'],
  ['label_town', 'text-halo-color', '#f6f2e4'],
  ['label_city', 'text-halo-color', '#f6f2e4'],
];

/**
 * MapLibre draws with WebGL, which older devices and browsers with hardware
 * acceleration turned off do not have: it throws as it starts. Those visitors
 * get the standard OpenStreetMap picture tiles instead, business labels and
 * all, which beats no map.
 */
function BaseMap() {
  const map = useMap();
  const [plainTiles, setPlainTiles] = useState(false);
  useEffect(() => {
    let layer = L.maplibreGL({ style: BASE_STYLE, attribution: BASE_ATTRIBUTION });
    try {
      layer.addTo(map);
      const gl = layer.getMaplibreMap();
      gl.once('style.load', () => {
        WARM_PAINT.forEach(([id, property, colour]) => {
          if (gl.getLayer(id)) gl.setPaintProperty(id, property, colour);
        });
      });
    } catch (error) {
      console.warn('Vector map unavailable, using picture tiles', error);
      // The layer died half added: Leaflet has already wired its move and zoom
      // handlers, and a normal removal throws too. Unhook it by hand.
      try {
        map.removeLayer(layer);
      } catch {
        map.off(layer.getEvents(), layer);
        delete map._layers[L.stamp(layer)];
        layer._container?.remove();
      }
      layer = null;
      setPlainTiles(true);
    }
    return () => {
      if (layer) map.removeLayer(layer);
    };
  }, [map]);
  if (!plainTiles) return null;
  return (
    <TileLayer
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      maxZoom={19}
    />
  );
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
