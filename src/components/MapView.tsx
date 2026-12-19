import { useEffect, useRef, useState, useCallback } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { FeatureCollection, LineString } from 'geojson'
import type { Playground } from '../types'
import { circlePolygon } from '../lib/geo'
import styles from './MapView.module.css'

import type { MapTheme } from '../hooks/useDarkMode'

interface Props {
  playgrounds: Playground[]
  allPlaygrounds: Playground[]
  onMarkerClick: (playground: Playground) => void
  mapTheme: MapTheme
  routeGeoJSON: FeatureCollection<LineString> | null
  routeOrder: string[]
  routeActive: boolean
  selectedId: string | null
  flyTarget: {
    lat: number
    lng: number
    nextLat?: number
    nextLng?: number
    legIndex?: number
    seq: number
  } | null
  center: [number, number]
  zoom: number
  pinDropMode: boolean
  pinLocation: { lat: number; lng: number } | null
  radiusKm: number
  onMapClick: (lat: number, lng: number) => void
  onPanDelta: (dx: number, dy: number) => void
}

function getStyleUrl(mapTheme: MapTheme, key: string): string {
  if (mapTheme === 'satellite') return `https://api.maptiler.com/maps/hybrid/style.json?key=${key}`
  if (mapTheme === 'dark')
    return `https://api.maptiler.com/maps/streets-v2-dark/style.json?key=${key}`
  return `https://api.maptiler.com/maps/outdoor-v2/style.json?key=${key}`
}

function toGeoJSON(playgrounds: Playground[], routeOrder: string[]): FeatureCollection {
  const posMap = new Map(routeOrder.map((id, i) => [id, i + 1]))
  return {
    type: 'FeatureCollection',
    features: playgrounds.map((p) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
      properties: {
        id: p.id,
        name: p.name,
        routePos: posMap.get(p.id) ?? 0,
      },
    })),
  }
}

function toGhostGeoJSON(allPlaygrounds: Playground[], filteredIds: Set<string>): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: allPlaygrounds
      .filter((p) => !filteredIds.has(p.id))
      .map((p) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
        properties: { id: p.id },
      })),
  }
}

function toPinGeoJSON(pinLocation: { lat: number; lng: number } | null): FeatureCollection {
  if (!pinLocation) return { type: 'FeatureCollection', features: [] }
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [pinLocation.lng, pinLocation.lat] },
        properties: {},
      },
    ],
  }
}

function toRadiusGeoJSON(
  pinLocation: { lat: number; lng: number } | null,
  radiusKm: number,
): FeatureCollection {
  if (!pinLocation) return { type: 'FeatureCollection', features: [] }
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: {
          type: 'Polygon',
          coordinates: [circlePolygon(pinLocation.lat, pinLocation.lng, radiusKm)],
        },
        properties: {},
      },
    ],
  }
}

function addSourcesAndLayers(
  map: maplibregl.Map,
  onClickRef: React.RefObject<(playground: Playground) => void>,
  playgroundsRef: React.RefObject<Playground[]>,
  mapTheme: MapTheme,
  pinDropModeRef: React.RefObject<boolean>,
) {
  const darkColors = mapTheme !== 'light'
  const markerColor = darkColors ? '#e85c2a' : '#c23d14'
  const markerInner = '#ffc4a0'
  const routeColor = darkColors ? '#c84020' : '#9e3010'

  map.addSource('radius-circle', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  })

  map.addLayer({
    id: 'radius-fill',
    type: 'fill',
    source: 'radius-circle',
    paint: { 'fill-color': routeColor, 'fill-opacity': 0.08 },
  })

  map.addLayer({
    id: 'radius-line',
    type: 'line',
    source: 'radius-circle',
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: {
      'line-color': routeColor,
      'line-width': 2,
      'line-opacity': 0.5,
      'line-dasharray': [4, 3],
    },
  })

  map.addSource('route', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  })

  map.addLayer({
    id: 'route-line',
    type: 'line',
    source: 'route',
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: {
      'line-color': routeColor,
      'line-width': 3,
      'line-opacity': 0.5,
    },
  })

  map.addSource('playgrounds-ghost', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  })

  map.addLayer({
    id: 'ghost-glow',
    type: 'circle',
    source: 'playgrounds-ghost',
    paint: {
      'circle-radius': 11,
      'circle-color': markerColor,
      'circle-opacity': 0.18,
      'circle-blur': 1,
    },
  })

  map.addLayer({
    id: 'ghost-markers',
    type: 'circle',
    source: 'playgrounds-ghost',
    paint: {
      'circle-radius': 7,
      'circle-color': 'rgba(0,0,0,0)',
      'circle-stroke-width': 1.5,
      'circle-stroke-color': markerColor,
      'circle-stroke-opacity': 0.5,
    },
  })

  map.addSource('playgrounds', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
    cluster: true,
    clusterMaxZoom: 14,
    clusterRadius: 50,
  })

  map.addLayer({
    id: 'clusters',
    type: 'circle',
    source: 'playgrounds',
    filter: ['has', 'point_count'],
    paint: {
      'circle-color': markerColor,
      'circle-radius': ['step', ['get', 'point_count'], 18, 10, 24, 30, 30],
      'circle-opacity': 0.9,
    },
  })

  map.addLayer({
    id: 'cluster-count',
    type: 'symbol',
    source: 'playgrounds',
    filter: ['has', 'point_count'],
    layout: {
      'text-field': '{point_count_abbreviated}',
      'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
      'text-size': 13,
    },
    paint: { 'text-color': '#fff' },
  })

  map.addLayer({
    id: 'markers',
    type: 'circle',
    source: 'playgrounds',
    filter: ['!', ['has', 'point_count']],
    paint: {
      'circle-radius': 9,
      'circle-color': markerColor,
      'circle-stroke-width': 2,
      'circle-stroke-color': markerInner,
    },
  })

  map.addLayer({
    id: 'route-number',
    type: 'symbol',
    source: 'playgrounds',
    filter: ['all', ['!', ['has', 'point_count']], ['>', ['get', 'routePos'], 0]],
    layout: {
      'text-field': ['to-string', ['get', 'routePos']],
      'text-size': 9,
      'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
    },
    paint: { 'text-color': '#fff' },
  })

  map.addSource('pin', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  })

  map.addLayer({
    id: 'pin-circle',
    type: 'circle',
    source: 'pin',
    paint: {
      'circle-radius': 10,
      'circle-color': routeColor,
      'circle-stroke-width': 3,
      'circle-stroke-color': markerInner,
    },
  })

  for (const layer of ['clusters', 'markers', 'route-number']) {
    map.on('mouseenter', layer, () => {
      map.getCanvas().style.cursor = 'pointer'
    })
    map.on('mouseleave', layer, () => {
      map.getCanvas().style.cursor = pinDropModeRef.current ? 'crosshair' : ''
    })
  }

  map.on('click', 'clusters', (e) => {
    const features = map.queryRenderedFeatures(e.point, { layers: ['clusters'] })
    if (!features.length) return
    const clusterId = features[0].properties.cluster_id as number
    const source = map.getSource('playgrounds') as maplibregl.GeoJSONSource
    const coords = (features[0].geometry as GeoJSON.Point).coordinates as [number, number]
    source.getClusterExpansionZoom(clusterId).then((zoom) => {
      map.easeTo({ center: coords, zoom })
    })
  })

  for (const layer of ['markers', 'route-number']) {
    map.on('click', layer, (e) => {
      const feature = e.features?.[0]
      if (!feature) return
      const { id } = feature.properties as { id: string }
      const playground = playgroundsRef.current?.find((p) => p.id === id)
      if (playground) onClickRef.current?.(playground)
    })
  }
}

export default function MapView({
  playgrounds,
  allPlaygrounds,
  onMarkerClick,
  mapTheme,
  routeGeoJSON,
  routeOrder,
  routeActive,
  selectedId,
  flyTarget,
  center,
  zoom,
  pinDropMode,
  pinLocation,
  radiusKm,
  onMapClick,
  onPanDelta,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const onClickRef = useRef(onMarkerClick)
  const playgroundsRef = useRef(playgrounds)
  const allPlaygroundsRef = useRef(allPlaygrounds)
  const routeOrderRef = useRef(routeOrder)
  const routeGeoJSONRef = useRef(routeGeoJSON)
  const mapThemeRef = useRef(mapTheme)
  const pinDropModeRef = useRef(pinDropMode)
  const pinLocationRef = useRef(pinLocation)
  const radiusKmRef = useRef(radiusKm)
  const onMapClickRef = useRef(onMapClick)
  const onPanDeltaRef = useRef(onPanDelta)
  const [mapLoaded, setMapLoaded] = useState(false)
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null)
  const [dropAnim, setDropAnim] = useState<{ x: number; y: number; key: number } | null>(null)
  const dropTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mapReadyRef = useRef(false)

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    setCursorPos({ x: e.clientX - rect.left, y: e.clientY - rect.top })
  }, [])

  const handleMouseLeave = useCallback(() => setCursorPos(null), [])

  useEffect(() => {
    if (!pinDropMode) setCursorPos(null)
  }, [pinDropMode])

  useEffect(() => {
    onClickRef.current = onMarkerClick
  }, [onMarkerClick])
  useEffect(() => {
    playgroundsRef.current = playgrounds
  }, [playgrounds])
  useEffect(() => {
    allPlaygroundsRef.current = allPlaygrounds
  }, [allPlaygrounds])
  useEffect(() => {
    routeOrderRef.current = routeOrder
  }, [routeOrder])
  useEffect(() => {
    routeGeoJSONRef.current = routeGeoJSON
  }, [routeGeoJSON])
  useEffect(() => {
    mapThemeRef.current = mapTheme
  }, [mapTheme])
  useEffect(() => {
    pinDropModeRef.current = pinDropMode
  }, [pinDropMode])
  useEffect(() => {
    pinLocationRef.current = pinLocation
  }, [pinLocation])
  useEffect(() => {
    radiusKmRef.current = radiusKm
  }, [radiusKm])
  useEffect(() => {
    onMapClickRef.current = onMapClick
  }, [onMapClick])
  useEffect(() => {
    onPanDeltaRef.current = onPanDelta
  }, [onPanDelta])

  useEffect(() => {
    if (!containerRef.current) return
    const key = import.meta.env.VITE_MAPTILER_KEY
    if (!key) {
      console.error('VITE_MAPTILER_KEY not set — add it to .env.local')
      return
    }

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getStyleUrl(mapTheme, key),
      center,
      zoom,
    })
    mapRef.current = map

    map.addControl(new maplibregl.NavigationControl(), 'bottom-left')

    map.on('click', (e) => {
      if (!pinDropModeRef.current) return
      const hit = map.queryRenderedFeatures(e.point, {
        layers: ['markers', 'clusters', 'route-number'],
      })
      if (hit.length) return
      onMapClickRef.current(e.lngLat.lat, e.lngLat.lng)
    })

    let panAnchor: maplibregl.LngLat | null = null
    map.on('movestart', () => {
      panAnchor = map.getCenter()
    })
    map.on('move', () => {
      if (!panAnchor) return
      const container = map.getContainer()
      const nowAt = map.project(panAnchor)
      onPanDeltaRef.current(
        nowAt.x - container.clientWidth / 2,
        nowAt.y - container.clientHeight / 2,
      )
    })
    map.on('moveend', () => {
      panAnchor = null
      onPanDeltaRef.current(0, 0)
    })

    // Persistent listener — fires on initial load and after every setStyle() call.
    // Guard on layers (not sources) because setStyle diff-mode keeps user sources but removes all layers.
    map.on('style.load', () => {
      if (!map.getLayer('route-line')) {
        addSourcesAndLayers(map, onClickRef, playgroundsRef, mapThemeRef.current, pinDropModeRef)
      }
      ;(map.getSource('playgrounds') as maplibregl.GeoJSONSource)?.setData(
        toGeoJSON(playgroundsRef.current, routeOrderRef.current),
      )
      ;(map.getSource('playgrounds-ghost') as maplibregl.GeoJSONSource)?.setData(
        toGhostGeoJSON(allPlaygroundsRef.current, new Set(playgroundsRef.current.map((p) => p.id))),
      )
      ;(map.getSource('route') as maplibregl.GeoJSONSource)?.setData(
        routeGeoJSONRef.current ?? { type: 'FeatureCollection', features: [] },
      )
      ;(map.getSource('pin') as maplibregl.GeoJSONSource)?.setData(
        toPinGeoJSON(pinLocationRef.current),
      )
      ;(map.getSource('radius-circle') as maplibregl.GeoJSONSource)?.setData(
        toRadiusGeoJSON(pinLocationRef.current, radiusKmRef.current),
      )
      mapReadyRef.current = true
      setMapLoaded(true)
    })

    return () => {
      mapReadyRef.current = false
      setMapLoaded(false)
      map.remove()
      mapRef.current = null
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Theme change — swap the style; { diff: false } forces a clean wipe of all sources + layers
  // so the style.load handler can safely re-add everything without source-already-exists errors.
  useEffect(() => {
    const map = mapRef.current
    const key = import.meta.env.VITE_MAPTILER_KEY
    if (!map || !key || !mapReadyRef.current) return
    mapReadyRef.current = false
    setMapLoaded(false)
    map.setStyle(getStyleUrl(mapTheme, key), { diff: false })
  }, [mapTheme]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!mapLoaded || !mapRef.current) return
    const map = mapRef.current
    ;(map.getSource('playgrounds') as maplibregl.GeoJSONSource | undefined)?.setData(
      toGeoJSON(playgrounds, routeOrder),
    )
    const filteredIds = new Set(playgrounds.map((p) => p.id))
    ;(map.getSource('playgrounds-ghost') as maplibregl.GeoJSONSource | undefined)?.setData(
      toGhostGeoJSON(allPlaygrounds, filteredIds),
    )
  }, [playgrounds, allPlaygrounds, routeOrder, mapLoaded])

  useEffect(() => {
    if (!mapLoaded || !mapRef.current) return
    const source = mapRef.current.getSource('route') as maplibregl.GeoJSONSource | undefined
    source?.setData(routeGeoJSON ?? { type: 'FeatureCollection', features: [] })
  }, [routeGeoJSON, mapLoaded])

  useEffect(() => {
    if (!mapLoaded || !mapRef.current) return
    ;(mapRef.current.getSource('pin') as maplibregl.GeoJSONSource | undefined)?.setData(
      toPinGeoJSON(pinLocation),
    )
    ;(mapRef.current.getSource('radius-circle') as maplibregl.GeoJSONSource | undefined)?.setData(
      toRadiusGeoJSON(pinLocation, radiusKm),
    )
  }, [pinLocation, radiusKm, mapLoaded])

  useEffect(() => {
    if (!mapLoaded || !mapRef.current) return
    mapRef.current.getCanvas().style.cursor = pinDropMode ? 'crosshair' : ''
  }, [pinDropMode, mapLoaded])

  useEffect(() => {
    if (!mapLoaded || !mapRef.current) return
    const map = mapRef.current
    if (!map.getLayer('route-line')) return
    const nextLegIndex = selectedId && routeOrder.length > 0 ? routeOrder.indexOf(selectedId) : -1

    if (nextLegIndex === -1) {
      map.setPaintProperty('route-line', 'line-opacity', 0.5)
    } else {
      map.setPaintProperty('route-line', 'line-opacity', [
        'case',
        ['==', ['get', 'legIndex'], nextLegIndex],
        0.85,
        0.35,
      ])
    }
  }, [selectedId, routeOrder, mapLoaded])

  useEffect(() => {
    if (!mapLoaded || !mapRef.current || !flyTarget) return
    const map = mapRef.current

    if (flyTarget.nextLat !== undefined && flyTarget.nextLng !== undefined) {
      const isDesktop = window.innerWidth >= 640
      const padding = isDesktop
        ? { top: 80, bottom: 80, left: 80, right: 392 }
        : { top: 60, bottom: 386, left: 20, right: 20 }

      let minLng = Math.min(flyTarget.lng, flyTarget.nextLng)
      let maxLng = Math.max(flyTarget.lng, flyTarget.nextLng)
      let minLat = Math.min(flyTarget.lat, flyTarget.nextLat)
      let maxLat = Math.max(flyTarget.lat, flyTarget.nextLat)

      if (flyTarget.legIndex !== undefined) {
        const legFeature = routeGeoJSONRef.current?.features.find(
          (f) => f.properties?.legIndex === flyTarget.legIndex,
        )
        if (legFeature) {
          for (const [lng, lat] of legFeature.geometry.coordinates as [number, number][]) {
            if (lng < minLng) minLng = lng
            if (lng > maxLng) maxLng = lng
            if (lat < minLat) minLat = lat
            if (lat > maxLat) maxLat = lat
          }
        }
      }

      map.fitBounds(
        [
          [minLng, minLat],
          [maxLng, maxLat],
        ],
        { padding, maxZoom: 16, duration: 600 },
      )
    } else {
      map.easeTo({
        center: [flyTarget.lng, flyTarget.lat],
        zoom: Math.max(map.getZoom(), 15),
        duration: 500,
      })
    }
  }, [flyTarget?.seq, mapLoaded]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!mapLoaded || !mapRef.current) return
    mapRef.current.easeTo({ pitch: routeActive ? 25 : 0, duration: 600 })
  }, [routeActive, mapLoaded])

  useEffect(() => {
    if (!mapLoaded || !mapRef.current || !pinLocation) return
    const { x, y } = mapRef.current.project([pinLocation.lng, pinLocation.lat])
    const container = mapRef.current.getContainer()
    if (x >= 0 && x <= container.clientWidth && y >= 0 && y <= container.clientHeight) {
      if (dropTimerRef.current) clearTimeout(dropTimerRef.current)
      setDropAnim({ x, y, key: Date.now() })
      dropTimerRef.current = setTimeout(() => setDropAnim(null), 900)
    }
    return () => {
      if (dropTimerRef.current) clearTimeout(dropTimerRef.current)
    }
  }, [pinLocation, mapLoaded])

  return (
    <div
      className={styles.mapWrapper}
      onMouseMove={pinDropMode ? handleMouseMove : undefined}
      onMouseLeave={pinDropMode ? handleMouseLeave : undefined}
    >
      <div ref={containerRef} className={styles.map} />
      {pinDropMode && cursorPos && (
        <div
          className={styles.cursorHint}
          style={{ left: cursorPos.x + 18, top: cursorPos.y - 14 }}
        >
          📍 Drop here
        </div>
      )}
      {pinDropMode && !cursorPos && (
        <div className={styles.dropBanner}>📍 Tap anywhere to drop a pin</div>
      )}
      {dropAnim && (
        <div
          key={dropAnim.key}
          className={styles.dropAnim}
          style={{ left: dropAnim.x, top: dropAnim.y }}
        >
          <div className={styles.dropDot} />
          <div className={styles.dropRing} />
        </div>
      )}
    </div>
  )
}
