export const TRANSPORT_MODES = [
  'walking',
  'vehicle',
  'public-transport',
  'unknown',
] as const;

export type TransportMode = (typeof TRANSPORT_MODES)[number];
export type EstimableTransportMode = Exclude<TransportMode, 'unknown'>;

/**
 * Parâmetros de velocidade exclusivamente ilustrativos para fins acadêmicos (km/h).
 * Não representam velocidades máximas reais ou parâmetros cientificamente validados.
 */
export const HYPOTHETICAL_SPEEDS_KMH: Readonly<Record<EstimableTransportMode, number>> = {
  walking: 4,
  vehicle: 40,
  'public-transport': 25,
};

export const TRANSPORT_LABELS: Readonly<Record<TransportMode, string>> = {
  walking: 'A pé',
  vehicle: 'Veículo',
  'public-transport': 'Transporte público',
  unknown: 'Desconhecido',
};

export const MAX_ELAPSED_HOURS = 24;
export const MS_PER_SECOND = 1_000;
export const MS_PER_MINUTE = 60_000;
export const MS_PER_HOUR = 3_600_000;
export const MAX_ELAPSED_MS = MAX_ELAPSED_HOURS * MS_PER_HOUR;

export const DEFAULT_TIMEZONE = 'UTC';

export const ACADEMIC_LIMITATION_WARNINGS: readonly string[] = [
  'Simulação acadêmica meramente demonstrativa: não prevê a localização de uma pessoa, não delimita uma área de busca real e não substitui a atuação das autoridades competentes.',
  'As velocidades adotadas (a pé: 4 km/h; veículo: 40 km/h; transporte público: 25 km/h) são parâmetros exclusivamente ilustrativos e não representam velocidades máximas reais ou cientificamente validadas.',
  'O cálculo aplica a fórmula determinística raio = velocidade × tempo decorrido em horas, desconsiderando geografia, trânsito, relevo, paradas, barreiras físicas ou mudanças no meio de deslocamento.',
];
