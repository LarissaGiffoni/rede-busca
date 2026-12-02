export function formatDateBR(dateValue: string): string {
  if (!dateValue) return 'Não informado'
  const cleanDate = dateValue.slice(0, 10)
  const parts = cleanDate.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 'Não informado'
  const [year, month, day] = parts
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(year, month - 1, day))
}

export function formatLongDateBR(dateValue: string): string {
  if (!dateValue) return 'Não informado'
  const cleanDate = dateValue.slice(0, 10)
  const parts = cleanDate.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 'Não informado'
  const [year, month, day] = parts
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month - 1, day))
}

export function isSafeHttpUrl(url: string | null | undefined): url is string {
  if (!url) return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return 'RB'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase()
}
