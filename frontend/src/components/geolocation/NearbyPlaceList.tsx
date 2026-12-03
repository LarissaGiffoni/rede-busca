import { LocateFixed } from 'lucide-react'
import type { NearbyPlace } from '../../types/geolocation'
import { NEARBY_PLACE_CATEGORY_LABELS } from '../../types/geolocation'

interface NearbyPlaceListProps {
  places: NearbyPlace[]
  onFocus: (place: NearbyPlace) => void
}

function NearbyPlaceList({ places, onFocus }: NearbyPlaceListProps) {
  return (
    <div className="geolocation-place-list">
      <h3>Estabelecimentos públicos próximos</h3>
      <ol>
        {places.map((place) => (
          <li key={place.id} className="geolocation-place-item">
            <div className="geolocation-place-copy">
              <strong>{place.name ?? 'Nome não informado no OpenStreetMap'}</strong>
              <span>{NEARBY_PLACE_CATEGORY_LABELS[place.category]}</span>
              {place.address && <span>{place.address}</span>}
              <span>Aproximadamente {place.distanceKm.toFixed(2)} km em linha reta</span>
            </div>
            <button
              className="question-back geolocation-focus-button"
              type="button"
              onClick={() => onFocus(place)}
            >
              <LocateFixed size={14} aria-hidden="true" />
              Centralizar mapa
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}

export default NearbyPlaceList
