import type { SearchRadiusEstimate } from '../../types/searchRadius'

function GeolocationLegend({ estimate }: { estimate: SearchRadiusEstimate | null }) {
  return (
    <div className="geolocation-legend" aria-label="Legenda do mapa">
      <span>
        <i className="geolocation-legend-dot geolocation-legend-dot--reference" />
        Centro municipal confirmado
      </span>
      <span>
        <i className="geolocation-legend-dot geolocation-legend-dot--hospital" />
        Hospitais
      </span>
      <span>
        <i className="geolocation-legend-dot geolocation-legend-dot--health-unit" />
        Unidades de saúde
      </span>
      <span>
        <i className="geolocation-legend-dot geolocation-legend-dot--police" />
        Delegacias
      </span>
      {estimate?.available && estimate.radiusKm !== null && (
        <span>
          <i className="geolocation-legend-circle" />
          Simulação acadêmica ilustrativa: {estimate.radiusKm.toFixed(2)} km
        </span>
      )}
    </div>
  )
}

export default GeolocationLegend
