import { useEffect } from 'react'
import L from 'leaflet'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'
import { Circle, MapContainer, Marker, Popup, TileLayer, ZoomControl, useMap, useMapEvents } from 'react-leaflet'
import type { ConfirmedLocation, NearbyPlace } from '../../types/geolocation'
import { NEARBY_PLACE_CATEGORY_LABELS } from '../../types/geolocation'

L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
})

const placeIcon = (category: NearbyPlace['category']) =>
  L.divIcon({
    className: 'geolocation-marker-icon',
    html: `<span class="geolocation-marker geolocation-marker--${category}" aria-hidden="true"></span>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  })

const referencePoint = L.divIcon({
  className: 'geolocation-marker-icon',
  html: '<span class="geolocation-marker geolocation-marker--reference" aria-hidden="true"></span>',
  iconSize: [26, 26],
  iconAnchor: [13, 13],
})

function MapViewport({
  location,
  radiusMeters,
  focusedPlace,
}: {
  location: ConfirmedLocation
  radiusMeters: number | null
  focusedPlace: NearbyPlace | null
}) {
  const map = useMap()
  useMapEvents({
    popupopen: ({ popup }) => {
      popup.getElement()
        ?.querySelector('.leaflet-popup-close-button')
        ?.setAttribute('aria-label', 'Fechar informações do mapa')
    },
  })

  useEffect(() => {
    if (focusedPlace) {
      map.flyTo([focusedPlace.latitude, focusedPlace.longitude], 15, { duration: 0.5 })
      return
    }

    const center: L.LatLngExpression = [location.latitude, location.longitude]
    if (radiusMeters !== null && radiusMeters > 0) {
      const bounds = L.circle(center, { radius: radiusMeters }).getBounds()
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 })
      return
    }

    map.setView(center, 13, { animate: false })
  }, [
    focusedPlace,
    location.id,
    location.latitude,
    location.longitude,
    map,
    radiusMeters,
  ])

  return null
}

interface GeolocationMapProps {
  location: ConfirmedLocation
  places: NearbyPlace[]
  radiusMeters: number | null
  focusedPlace: NearbyPlace | null
}

function GeolocationMap({
  location,
  places,
  radiusMeters,
  focusedPlace,
}: GeolocationMapProps) {
  const tileUrl =
    import.meta.env.VITE_OSM_TILE_URL?.trim() ||
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

  return (
    <div className="geolocation-map-frame" role="region" aria-label="Mapa interativo da localidade confirmada">
      <MapContainer
        center={[location.latitude, location.longitude]}
        zoom={13}
        minZoom={5}
        maxZoom={19}
        scrollWheelZoom
        zoomControl={false}
        className="geolocation-map"
      >
        <ZoomControl zoomInTitle="Ampliar mapa" zoomOutTitle="Reduzir mapa" />
        <TileLayer
          url={tileUrl}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">Colaboradores do OpenStreetMap</a>'
        />
        <MapViewport
          location={location}
          radiusMeters={radiusMeters}
          focusedPlace={focusedPlace}
        />
        {radiusMeters !== null && (
          <Circle
            center={[location.latitude, location.longitude]}
            radius={radiusMeters}
            pathOptions={{
              color: '#c9a45c',
              fillColor: '#c9a45c',
              fillOpacity: 0.12,
              weight: 2,
              dashArray: '6 6',
            }}
          />
        )}
        <Marker
          position={[location.latitude, location.longitude]}
          icon={referencePoint}
          title="Ponto municipal aproximado confirmado"
          alt="Ponto municipal aproximado confirmado"
        >
          <Popup>
            <strong>{location.label}</strong>
            <br />
            Centro de referência municipal; não representa a localização de uma pessoa.
          </Popup>
        </Marker>
        {places.map((place) => (
          <Marker
            key={place.id}
            position={[place.latitude, place.longitude]}
            icon={placeIcon(place.category)}
            title={place.name ?? NEARBY_PLACE_CATEGORY_LABELS[place.category]}
            alt={NEARBY_PLACE_CATEGORY_LABELS[place.category]}
          >
            <Popup>
              <strong>{place.name ?? 'Nome não informado no OpenStreetMap'}</strong>
              <br />
              {NEARBY_PLACE_CATEGORY_LABELS[place.category]}
              <br />
              Aproximadamente {place.distanceKm.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km do ponto de referência.
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  )
}

export default GeolocationMap
