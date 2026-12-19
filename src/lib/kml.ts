import type { FeatureCollection, LineString } from 'geojson'
import type { Playground } from '../types'

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function buildKml(
  playgrounds: Playground[],
  cityLabel: string,
  routeGeoJSON?: FeatureCollection<LineString> | null,
): string {
  const placemarks = playgrounds
    .map((p) => {
      const desc = p.suburb ? `\n      <description>${escapeXml(p.suburb)}</description>` : ''
      return `    <Placemark>
      <name>${escapeXml(p.name)}</name>${desc}
      <Point>
        <coordinates>${p.lng},${p.lat},0</coordinates>
      </Point>
    </Placemark>`
    })
    .join('\n')

  let routePlacemark = ''
  if (routeGeoJSON && routeGeoJSON.features.length > 0) {
    const allCoords = routeGeoJSON.features.flatMap((f) => f.geometry.coordinates)
    const coordStr = allCoords
      .map((c) => `${c[0]},${c[1]},${c[2] ?? 0}`)
      .join(' ')
    // KML color is AABBGGRR; accent #e85c2a → ff2a5ce8
    routePlacemark = `
    <Placemark>
      <name>Route</name>
      <Style>
        <LineStyle>
          <color>ff2a5ce8</color>
          <width>4</width>
        </LineStyle>
      </Style>
      <LineString>
        <tessellate>1</tessellate>
        <coordinates>${coordStr}</coordinates>
      </LineString>
    </Placemark>`
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escapeXml(cityLabel)} Playgrounds</name>
${placemarks}${routePlacemark}
  </Document>
</kml>`
}

export function downloadKml(
  playgrounds: Playground[],
  cityLabel: string,
  routeGeoJSON?: FeatureCollection<LineString> | null,
): void {
  const kml = buildKml(playgrounds, cityLabel, routeGeoJSON)
  const blob = new Blob([kml], { type: 'application/vnd.google-earth.kml+xml' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${cityLabel.toLowerCase().replace(/[\s/]+/g, '-')}-playgrounds.kml`
  a.click()
  URL.revokeObjectURL(url)
}
