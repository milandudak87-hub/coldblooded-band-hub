export interface GeoPoint {
  lat: number
  lng: number
}

const SK_CITY_FALLBACKS: Record<string, GeoPoint> = {
  bratislava: { lat: 48.1486, lng: 17.1077 },
  trnava: { lat: 48.3774, lng: 17.5883 },
  trencin: { lat: 48.8945, lng: 18.0444 },
  'banska bystrica': { lat: 48.7363, lng: 19.1462 },
  zilina: { lat: 49.2231, lng: 18.7394 },
  poprad: { lat: 49.0614, lng: 20.298 },
  presov: { lat: 48.9984, lng: 21.2339 },
  kosice: { lat: 48.7164, lng: 21.2611 },
  nitra: { lat: 48.3061, lng: 18.0764 },
  'banovce nad bebravou': { lat: 48.7194, lng: 18.2575 },
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export async function geocodeEventLocation(rawLocation: string): Promise<GeoPoint | null> {
  const cleaned = rawLocation.trim()
  if (!cleaned) return null

  const normalized = normalizeText(cleaned)
  for (const [city, coords] of Object.entries(SK_CITY_FALLBACKS)) {
    if (normalized.includes(city)) {
      return coords
    }
  }

  try {
    const query = `${cleaned}, Slovakia`
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return null

    const rows = (await response.json()) as Array<{ lat: string; lon: string }>
    const first = rows[0]
    if (!first) return null

    const lat = Number(first.lat)
    const lng = Number(first.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null

    return { lat, lng }
  } catch {
    return null
  }
}
