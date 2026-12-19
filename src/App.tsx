import { useEffect, useMemo, useState } from 'react'
import type { Playground } from './types'
import type { City } from './cities'
import { useCity } from './hooks/useCity'
import { useDarkMode } from './hooks/useDarkMode'
import { useRoute } from './hooks/useRoute'
import { haversineKm } from './lib/geo'
import MapView from './components/MapView'
import Wordmark from './components/Wordmark'
import Sidebar from './components/Sidebar'
import PinControl from './components/PinControl'
import Landing from './components/Landing'
import styles from './App.module.css'

export default function App() {
  const city = useCity()
  if (!city) return <Landing />
  return <CityMap key={city.slug} city={city} />
}

function CityMap({ city }: { city: City }) {
  const [playgrounds, setPlaygrounds] = useState<Playground[]>([])
  const { mapTheme, dark, toggleDark, toggleSatellite, satellite } = useDarkMode()
  const [selected, setSelected] = useState<Playground | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [pinnedEndId, setPinnedEndId] = useState<string | null>(null)
  const [pinnedStartId, setPinnedStartId] = useState<string | null>(null)
  const [sidebarHighlight, setSidebarHighlight] = useState<{ id: string; seq: number } | null>(null)
  const [mapFlyTarget, setMapFlyTarget] = useState<{
    lat: number
    lng: number
    nextLat?: number
    nextLng?: number
    legIndex?: number
    seq: number
  } | null>(null)

  const [suburbFilter, setSuburbFilter] = useState('')

  const [panDelta, setPanDelta] = useState({ x: 0, y: 0 })
  const [mapMoving, setMapMoving] = useState(false)

  const [pinLocation, setPinLocation] = useState<{ lat: number; lng: number } | null>(() => {
    try {
      const raw = localStorage.getItem(`pg-pin-${city.slug}`)
      if (!raw) return null
      const { lat, lng } = JSON.parse(raw)
      return typeof lat === 'number' && typeof lng === 'number' ? { lat, lng } : null
    } catch {
      return null
    }
  })
  const [radiusKm, setRadiusKm] = useState(() => {
    try {
      const raw = localStorage.getItem(`pg-radius-${city.slug}`)
      const v = raw ? Number(raw) : 2
      return v >= 0.5 && v <= 10 ? v : 2
    } catch {
      return 2
    }
  })
  const [pinDropMode, setPinDropMode] = useState(false)

  useEffect(() => {
    if (pinLocation) {
      localStorage.setItem(`pg-pin-${city.slug}`, JSON.stringify(pinLocation))
    } else {
      localStorage.removeItem(`pg-pin-${city.slug}`)
    }
  }, [pinLocation, city.slug])

  useEffect(() => {
    localStorage.setItem(`pg-radius-${city.slug}`, String(radiusKm))
  }, [radiusKm, city.slug])

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}${city.dataPath}`)
      .then((r) => r.json())
      .then((data: Playground[]) => setPlaygrounds(data))
      .catch((err) => console.error('Failed to load playgrounds:', err))
  }, [city.dataPath])

  const filteredPlaygrounds = useMemo(() => {
    if (!pinLocation) return playgrounds
    return playgrounds.filter(
      (p) => haversineKm(p.lat, p.lng, pinLocation.lat, pinLocation.lng) <= radiusKm,
    )
  }, [playgrounds, pinLocation, radiusKm])

  const suburbFilteredPlaygrounds = useMemo(() => {
    if (!suburbFilter) return filteredPlaygrounds
    return filteredPlaygrounds.filter((p) => p.suburb === suburbFilter)
  }, [filteredPlaygrounds, suburbFilter])

  const {
    mode: routeMode,
    setMode: setRouteMode,
    fetchState: routeFetchState,
    geoJSON: routeGeoJSON,
    orderedIds: routeOrderedIds,
    routeLegs,
  } = useRoute(suburbFilteredPlaygrounds, pinnedEndId, pinnedStartId)

  function handleMapClick(lat: number, lng: number) {
    setPinLocation({ lat, lng })
    setPinDropMode(false)
    setSuburbFilter('')
  }

  function handleClearPin() {
    setPinLocation(null)
    setPinDropMode(false)
  }

  function handleLocateMe() {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPinLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude })
        setPinDropMode(false)
        setSuburbFilter('')
      },
      () => {},
    )
  }

  function handleTogglePinDrop() {
    if (pinLocation) {
      setPinLocation(null)
      setPinDropMode(true)
    } else {
      setPinDropMode((m) => !m)
    }
  }

  function handleMarkerClick(playground: Playground) {
    setSelected(playground)
    setSidebarOpen(true)
    setSidebarHighlight((prev) => ({ id: playground.id, seq: (prev?.seq ?? 0) + 1 }))
  }

  function handleSidebarSelect(playground: Playground) {
    if (selected?.id === playground.id) {
      setSelected(null)
      return
    }
    setSelected(playground)
    const routeIdx = routeOrderedIds.indexOf(playground.id)
    const nextId = routeIdx >= 0 ? routeOrderedIds[routeIdx + 1] : undefined
    const nextPg = nextId ? filteredPlaygrounds.find((p) => p.id === nextId) : undefined
    setMapFlyTarget((prev) => ({
      lat: playground.lat,
      lng: playground.lng,
      nextLat: nextPg?.lat,
      nextLng: nextPg?.lng,
      legIndex: routeIdx >= 0 ? routeIdx : undefined,
      seq: (prev?.seq ?? 0) + 1,
    }))
  }

  return (
    <div className={styles.app}>
      <MapView
        playgrounds={suburbFilteredPlaygrounds}
        allPlaygrounds={playgrounds}
        onMarkerClick={handleMarkerClick}
        mapTheme={mapTheme}
        routeGeoJSON={routeGeoJSON}
        routeOrder={routeOrderedIds}
        routeActive={routeMode !== 'off'}
        selectedId={selected?.id ?? null}
        flyTarget={mapFlyTarget}
        center={city.center}
        zoom={city.zoom}
        pinDropMode={pinDropMode}
        pinLocation={pinLocation}
        radiusKm={radiusKm}
        onMapClick={handleMapClick}
        onPanDelta={(dx, dy) => {
          const moving = dx !== 0 || dy !== 0
          setMapMoving(moving)
          setPanDelta(moving ? { x: dx, y: dy } : { x: 0, y: 0 })
        }}
      />
      <Wordmark city={city} panDelta={panDelta} mapMoving={mapMoving} />
      <PinControl
        pinDropMode={pinDropMode}
        onTogglePinDrop={handleTogglePinDrop}
        pinLocation={pinLocation}
        radiusKm={radiusKm}
        onSetRadius={setRadiusKm}
        onLocateMe={handleLocateMe}
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        onClearPin={handleClearPin}
        total={filteredPlaygrounds.length}
      />
      <Sidebar
        playgrounds={filteredPlaygrounds}
        suburbFilter={suburbFilter}
        onSuburbFilter={setSuburbFilter}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onSelectPlayground={handleSidebarSelect}
        selectedId={selected?.id ?? null}
        highlight={sidebarHighlight}
        routeOrder={routeOrderedIds.length > 0 ? routeOrderedIds : undefined}
        pinnedEndId={pinnedEndId}
        onTogglePinEnd={(id) => setPinnedEndId((prev) => (prev === id ? null : id))}
        pinnedStartId={pinnedStartId}
        onTogglePinStart={(id) => setPinnedStartId((prev) => (prev === id ? null : id))}
        dark={dark}
        onToggleDark={toggleDark}
        satellite={satellite}
        onToggleSatellite={toggleSatellite}
        routeMode={routeMode}
        routeFetchState={routeFetchState}
        onSetRouteMode={import.meta.env.VITE_ORS_KEY ? setRouteMode : undefined}
        routeLegs={routeLegs}
        routeGeoJSON={routeGeoJSON}
        cityLabel={city.label}
        pinLocation={pinLocation}
        radiusKm={radiusKm}
        onClearPin={handleClearPin}
      />
    </div>
  )
}
