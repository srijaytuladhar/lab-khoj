// Country code for a card, read from the professor's email domain. Records have no country field.
const BY_DOMAIN: Record<string, string> = { 'mpi-sp.org': 'DE', 'cispa.de': 'DE' }
const BY_ENDING: Record<string, string> = { edu: 'US', uk: 'UK' }

export function countryCode(email: string | null) {
  const domain = email?.split('@')[1]?.trim().toLowerCase()
  if (!domain) return null
  const ending = domain.slice(domain.lastIndexOf('.') + 1)
  return BY_DOMAIN[domain] ?? BY_ENDING[ending] ?? (ending.length === 2 ? ending.toUpperCase() : null)
}
