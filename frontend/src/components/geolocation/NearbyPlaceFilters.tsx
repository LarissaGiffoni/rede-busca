import type { NearbyPlaceCategory } from '../../types/geolocation'
import { NEARBY_PLACE_CATEGORY_LABELS } from '../../types/geolocation'

const categories: NearbyPlaceCategory[] = ['hospital', 'health-unit', 'police']

interface NearbyPlaceFiltersProps {
  enabledCategories: NearbyPlaceCategory[]
  onChange: (category: NearbyPlaceCategory, checked: boolean) => void
}

function NearbyPlaceFilters({ enabledCategories, onChange }: NearbyPlaceFiltersProps) {
  return (
    <fieldset className="geolocation-filters">
      <legend>Filtrar estabelecimentos</legend>
      {categories.map((category) => (
        <label key={category} className="geolocation-filter-option">
          <input
            type="checkbox"
            checked={enabledCategories.includes(category)}
            onChange={(event) => onChange(category, event.target.checked)}
          />
          <span className={`geolocation-legend-dot geolocation-legend-dot--${category}`} />
          {NEARBY_PLACE_CATEGORY_LABELS[category]}
        </label>
      ))}
    </fieldset>
  )
}

export default NearbyPlaceFilters
