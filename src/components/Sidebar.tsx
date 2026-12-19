import { useState, useMemo, useEffect, useRef } from 'react'
import {
  Sun,
  Moon,
  GlobeHemisphereWest,
  X,
  CaretRight,
  ArrowDown,
  ArrowUp,
  Crosshair,
  ArrowsClockwise,
  NavigationArrow,
  Flag,
  MapPin,
  ArrowBendDownLeft,
  ArrowBendDownRight,
  ArrowUDownLeft,
  DownloadSimple,
} from '@phosphor-icons/react'
import type { FeatureCollection, LineString } from 'geojson'

import type { Playground } from '../types'
import type { RouteMode, LegStat, RouteStep } from '../hooks/useRoute'
import { haversineKm } from '../lib/geo'
import { downloadKml } from '../lib/kml'
import styles from './Sidebar.module.css'

interface Props {
  playgrounds: Playground[]
  isOpen: boolean
  onClose: () => void
  onSelectPlayground: (p: Playground) => void
  selectedId: string | null
  highlight?: { id: string; seq: number } | null
  routeOrder?: string[]
  pinnedEndId: string | null
  onTogglePinEnd: (id: string) => void
  pinnedStartId: string | null
  onTogglePinStart: (id: string) => void
  dark: boolean
  onToggleDark: () => void
  satellite: boolean
  onToggleSatellite: () => void
  routeMode?: RouteMode
  routeFetchState?: 'idle' | 'loading' | 'ready' | 'error'
  onSetRouteMode?: (mode: RouteMode) => void
  routeLegs?: LegStat[]
  routeGeoJSON?: FeatureCollection<LineString> | null
  cityLabel: string
  pinLocation: { lat: number; lng: number } | null
  radiusKm: number
  onClearPin: () => void
  suburbFilter: string
  onSuburbFilter: (s: string) => void
}

interface SuburbGroup {
  suburb: string
  playgrounds: Playground[]
}

function fmtStepDist(m: number): string {
  if (m < 950) return Math.round(m / 5) * 5 + ' m'
  return (m / 1000).toFixed(1) + ' km'
}

function stepIcon(step: RouteStep) {
  const p = { size: 13 } as const
  switch (step.type) {
    case 0:
    case 2:
    case 4:
    case 12:
      return <ArrowBendDownLeft {...p} />
    case 1:
    case 3:
    case 5:
    case 13:
      return <ArrowBendDownRight {...p} />
    case 6:
      return <ArrowUp {...p} />
    case 7:
    case 8:
      return <ArrowsClockwise {...p} />
    case 9:
      return <ArrowUDownLeft {...p} />
    case 10:
      return <Flag {...p} weight="fill" />
    case 11:
      return <NavigationArrow {...p} weight="fill" />
    default:
      return <ArrowUp {...p} />
  }
}

export default function Sidebar({
  playgrounds,
  isOpen,
  onClose,
  onSelectPlayground,
  selectedId,
  highlight,
  routeOrder,
  pinnedEndId,
  onTogglePinEnd,
  pinnedStartId,
  onTogglePinStart,
  dark,
  onToggleDark,
  satellite,
  onToggleSatellite,
  routeMode = 'off',
  routeFetchState = 'idle',
  onSetRouteMode,
  routeLegs,
  routeGeoJSON,
  cityLabel,
  pinLocation,
  radiusKm,
  onClearPin,
  suburbFilter,
  onSuburbFilter,
}: Props) {
  const [expandedSuburbs, setExpandedSuburbs] = useState<Set<string>>(new Set())
  const [flashId, setFlashId] = useState<string | null>(null)
  const itemRefs = useRef<Map<string, HTMLElement>>(new Map())
  const bodyRef = useRef<HTMLDivElement>(null)

  const totalDistKm =
    routeLegs && routeLegs.length > 1
      ? routeLegs.slice(1).reduce((sum, l) => sum + l.distance, 0) / 1000
      : null

  const suburbGroups = useMemo((): SuburbGroup[] => {
    const map = new Map<string, Playground[]>()
    for (const p of playgrounds) {
      const suburb = p.suburb && p.suburb !== 'Unknown' ? p.suburb : null
      if (!suburb) continue
      if (!map.has(suburb)) map.set(suburb, [])
      map.get(suburb)!.push(p)
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([suburb, pgs]) => ({
        suburb,
        playgrounds: [...pgs].sort((a, b) => a.name.localeCompare(b.name)),
      }))
  }, [playgrounds])

  const hasNamedSuburbs = suburbGroups.length >= 2

  const routeLegMap = useMemo(() => new Map((routeLegs ?? []).map((l) => [l.id, l])), [routeLegs])

  const sortedAlpha = useMemo(
    () => [...playgrounds].sort((a, b) => a.name.localeCompare(b.name)),
    [playgrounds],
  )

  const displayCount = suburbFilter
    ? (suburbGroups.find((g) => g.suburb === suburbFilter)?.playgrounds.length ?? 0)
    : playgrounds.length
  const displayLabel = pinLocation
    ? 'nearby'
    : suburbFilter && hasNamedSuburbs
      ? 'in suburb'
      : 'total'

  useEffect(() => {
    if (suburbFilter) {
      setExpandedSuburbs((prev) => new Set([...prev, suburbFilter]))
    }
  }, [suburbFilter])

  const sortedByDistance = useMemo(() => {
    if (!pinLocation) return null
    return [...playgrounds]
      .map((p) => ({ ...p, distKm: haversineKm(p.lat, p.lng, pinLocation.lat, pinLocation.lng) }))
      .sort((a, b) => a.distKm - b.distKm)
  }, [playgrounds, pinLocation])

  const sortedByRoute = useMemo(() => {
    if (!routeOrder) return null
    return routeOrder
      .map((id) => playgrounds.find((p) => p.id === id))
      .filter((p): p is Playground => p !== undefined)
  }, [routeOrder, playgrounds])

  useEffect(() => {
    if (suburbGroups.length > 0 && expandedSuburbs.size === 0) {
      setExpandedSuburbs(new Set(suburbGroups.map((g) => g.suburb)))
    }
  }, [suburbGroups]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!highlight) return
    const { id } = highlight

    const group = suburbGroups.find((g) => g.playgrounds.some((p) => p.id === id))
    if (group) setExpandedSuburbs((prev) => new Set([...prev, group.suburb]))

    setFlashId(id)
    const scrollTimer = setTimeout(() => {
      const bodyEl = bodyRef.current
      const itemEl = itemRefs.current.get(id)
      if (bodyEl && itemEl) {
        const bodyRect = bodyEl.getBoundingClientRect()
        const itemRect = itemEl.getBoundingClientRect()
        const offset =
          itemRect.top - bodyRect.top - bodyEl.clientHeight / 2 + itemEl.clientHeight / 2
        bodyEl.scrollBy({ top: offset, behavior: 'smooth' })
      }
    }, 320)
    const flashTimer = setTimeout(() => setFlashId(null), 1400)
    return () => {
      clearTimeout(scrollTimer)
      clearTimeout(flashTimer)
    }
  }, [highlight?.seq]) // eslint-disable-line react-hooks/exhaustive-deps

  function toggleSuburb(suburb: string) {
    setExpandedSuburbs((prev) => {
      const next = new Set(prev)
      if (next.has(suburb)) next.delete(suburb)
      else next.add(suburb)
      return next
    })
  }

  function fmtDist(km: number) {
    return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`
  }

  const isRouteLoading = routeFetchState === 'loading'
  const isRouteError = routeFetchState === 'error'
  const routeOn = routeMode !== 'off'
  const isCustomRoute = !!(pinnedStartId && pinnedEndId)

  const ThemeIcon = dark ? Moon : Sun
  const themeLabel = dark ? 'Switch to light mode' : 'Switch to dark mode'

  function renderItem(p: Playground & { distKm?: number }) {
    return (
      <li
        key={p.id}
        ref={(el) => {
          if (el) itemRefs.current.set(p.id, el)
          else itemRefs.current.delete(p.id)
        }}
      >
        <div
          className={[
            styles.item,
            flashId === p.id ? styles.itemFlash : '',
            selectedId === p.id ? styles.itemSelected : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <div className={styles.itemMain} onClick={() => onSelectPlayground(p)}>
            <span className={styles.dot} />
            <span className={styles.itemName}>{p.name}</span>
            {p.distKm !== undefined && <span className={styles.itemDist}>{fmtDist(p.distKm)}</span>}
          </div>
          {routeOrder && (
            <>
              <button
                className={`${styles.pinStartBtn} ${pinnedStartId === p.id ? styles.pinStartBtnActive : ''}`}
                onClick={(e) => {
                  e.stopPropagation()
                  onTogglePinStart(p.id)
                }}
                title={pinnedStartId === p.id ? 'Clear start point' : 'Set as route start'}
              >
                <NavigationArrow size={14} weight={pinnedStartId === p.id ? 'fill' : 'regular'} />
              </button>
              <button
                className={`${styles.pinEndBtn} ${pinnedEndId === p.id ? styles.pinEndBtnActive : ''}`}
                onClick={(e) => {
                  e.stopPropagation()
                  onTogglePinEnd(p.id)
                }}
                title={pinnedEndId === p.id ? 'Clear end point' : 'Set as route end'}
              >
                <Flag size={14} weight={pinnedEndId === p.id ? 'fill' : 'regular'} />
              </button>
            </>
          )}
        </div>
      </li>
    )
  }

  return (
    <>
      {isOpen && <div className={styles.backdrop} onClick={onClose} />}
      <aside className={`${styles.sidebar} ${isOpen ? styles.open : ''}`}>
        <div className={styles.header}>
          <div className={styles.headerRow1}>
            <div className={styles.headerText}>
              <span className={styles.title}>Playgrounds</span>
              <div className={styles.countRow}>
                <span className={styles.progress}>
                  {displayCount} {displayLabel}
                </span>
                <button
                  className={styles.exportBtn}
                  onClick={() => downloadKml(playgrounds, cityLabel, routeGeoJSON)}
                  aria-label="Export KML"
                  title="Export KML"
                >
                  <DownloadSimple size={12} />
                </button>
              </div>
            </div>
            <div className={styles.headerIcons}>
              <button className={styles.themeBtn} onClick={onToggleDark} aria-label={themeLabel}>
                <ThemeIcon size={18} weight="fill" />
              </button>
              <button
                className={`${styles.themeBtn} ${satellite ? styles.themeBtnActive : ''}`}
                onClick={onToggleSatellite}
                aria-label={satellite ? 'Switch to map view' : 'Switch to satellite view'}
              >
                <GlobeHemisphereWest size={18} weight={satellite ? 'fill' : 'regular'} />
              </button>
              <button className={styles.closeBtn} onClick={onClose} aria-label="Close sidebar">
                <X size={18} weight="bold" />
              </button>
            </div>
          </div>

          {onSetRouteMode && (
            <div className={styles.headerRow2}>
              <button
                className={[
                  styles.routeBtn,
                  routeOn ? styles.routeBtnActive : '',
                  isRouteLoading ? styles.routeBtnLoading : '',
                  isRouteError ? styles.routeBtnError : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => onSetRouteMode(routeOn ? 'off' : 'north')}
                title={
                  isRouteError ? 'Route unavailable' : routeOn ? 'Turn route off' : 'Turn route on'
                }
              >
                {isRouteLoading ? <ArrowsClockwise size={14} className={styles.spin} /> : null}
                Route
              </button>
              {routeOn &&
                (isCustomRoute ? (
                  <span className={styles.routeDirectionCustom}>Custom</span>
                ) : (
                  <span className={styles.routeDirectionGroup}>
                    <button
                      className={`${styles.routeDirectionBtn} ${routeMode === 'north' ? styles.routeDirectionBtnActive : ''}`}
                      onClick={() => onSetRouteMode('north')}
                      title="Start from northernmost"
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      className={`${styles.routeDirectionBtn} ${routeMode === 'south' ? styles.routeDirectionBtnActive : ''}`}
                      onClick={() => onSetRouteMode('south')}
                      title="Start from southernmost"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      className={`${styles.routeDirectionBtn} ${routeMode === 'location' ? styles.routeDirectionBtnActive : ''}`}
                      onClick={() => onSetRouteMode('location')}
                      title="Start from your location"
                    >
                      <Crosshair size={14} />
                    </button>
                  </span>
                ))}
              {routeFetchState === 'ready' && totalDistKm !== null && (
                <span className={styles.routeDist}>{totalDistKm.toFixed(1)} km</span>
              )}
            </div>
          )}

          {!pinLocation && hasNamedSuburbs && (
            <div className={styles.headerRow3}>
              <select
                className={styles.suburbSelect}
                value={suburbFilter}
                onChange={(e) => onSuburbFilter(e.target.value)}
              >
                <option value="">All suburbs</option>
                {suburbGroups.map(({ suburb }) => (
                  <option key={suburb} value={suburb}>
                    {suburb}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {pinLocation && (
          <div className={styles.filterBanner}>
            <MapPin size={12} weight="fill" />
            <span>
              {playgrounds.length} playground{playgrounds.length !== 1 ? 's' : ''} within {radiusKm}{' '}
              km
            </span>
            <button className={styles.filterClear} onClick={onClearPin} title="Clear filter">
              <X size={11} weight="bold" />
            </button>
          </div>
        )}

        <div className={styles.body} ref={bodyRef}>
          {sortedByRoute ? (
            <ul className={styles.flatList}>
              {sortedByRoute.map((p) => {
                const legStat = routeLegMap.get(p.id)
                const steps = legStat?.steps ?? []
                const isSelected = selectedId === p.id
                return (
                  <li
                    key={p.id}
                    ref={(el) => {
                      if (el) itemRefs.current.set(p.id, el)
                      else itemRefs.current.delete(p.id)
                    }}
                  >
                    <div
                      className={[
                        styles.item,
                        flashId === p.id ? styles.itemFlash : '',
                        isSelected ? styles.itemSelected : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      <div className={styles.itemRow}>
                        <div className={styles.itemMain} onClick={() => onSelectPlayground(p)}>
                          <span className={styles.dot} />
                          <span className={styles.itemName}>{p.name}</span>
                        </div>
                        <button
                          className={`${styles.pinStartBtn} ${pinnedStartId === p.id ? styles.pinStartBtnActive : ''}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            onTogglePinStart(p.id)
                          }}
                          title={
                            pinnedStartId === p.id ? 'Clear start point' : 'Set as route start'
                          }
                        >
                          <NavigationArrow
                            size={14}
                            weight={pinnedStartId === p.id ? 'fill' : 'regular'}
                          />
                        </button>
                        <button
                          className={`${styles.pinEndBtn} ${pinnedEndId === p.id ? styles.pinEndBtnActive : ''}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            onTogglePinEnd(p.id)
                          }}
                          title={pinnedEndId === p.id ? 'Clear end point' : 'Set as route end'}
                        >
                          <Flag size={14} weight={pinnedEndId === p.id ? 'fill' : 'regular'} />
                        </button>
                      </div>
                      {isSelected && steps.length > 0 && (
                        <ul className={styles.stepList}>
                          {steps.map((step, i) => (
                            <li key={i} className={styles.stepItem}>
                              <span
                                className={`${styles.stepIcon} ${step.type === 10 ? styles.stepIconArrive : ''}`}
                              >
                                {stepIcon(step)}
                              </span>
                              {step.type !== 10 && (
                                <span className={styles.stepDist}>
                                  {fmtStepDist(step.distance)}
                                </span>
                              )}
                              <span
                                className={`${styles.stepText} ${step.type === 10 ? styles.stepTextArrive : ''}`}
                              >
                                {step.instruction}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : pinLocation && sortedByDistance ? (
            <ul className={styles.flatList}>{sortedByDistance.map((p) => renderItem(p))}</ul>
          ) : hasNamedSuburbs ? (
            (suburbFilter
              ? suburbGroups.filter((g) => g.suburb === suburbFilter)
              : suburbGroups
            ).map(({ suburb, playgrounds: pgs }) => {
              const isExpanded = expandedSuburbs.has(suburb)
              return (
                <div key={suburb} className={styles.suburbSection}>
                  <button className={styles.suburbHeader} onClick={() => toggleSuburb(suburb)}>
                    <CaretRight
                      size={14}
                      weight="bold"
                      className={`${styles.chevron} ${isExpanded ? styles.chevronOpen : ''}`}
                    />
                    <span className={styles.suburbName}>{suburb}</span>
                    <span className={styles.suburbCount}>{pgs.length}</span>
                  </button>
                  {isExpanded && (
                    <ul className={styles.suburbList}>{pgs.map((p) => renderItem(p))}</ul>
                  )}
                </div>
              )
            })
          ) : (
            <ul className={styles.flatList}>{sortedAlpha.map((p) => renderItem(p))}</ul>
          )}
        </div>
      </aside>
    </>
  )
}
