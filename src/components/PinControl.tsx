import { useEffect, useState } from 'react'
import { MapPin, Crosshair, List, Check, PencilSimple, X } from '@phosphor-icons/react'
import styles from './PinControl.module.css'

interface Props {
  pinDropMode: boolean
  onTogglePinDrop: () => void
  pinLocation: { lat: number; lng: number } | null
  radiusKm: number
  onSetRadius: (km: number) => void
  onLocateMe: () => void
  onToggleSidebar: () => void
  onClearPin: () => void
  total: number
}

export default function PinControl({
  pinDropMode,
  onTogglePinDrop,
  pinLocation,
  radiusKm,
  onSetRadius,
  onLocateMe,
  onToggleSidebar,
  onClearPin,
  total,
}: Props) {
  const [confirmed, setConfirmed] = useState(false)
  const [inputDraft, setInputDraft] = useState(String(radiusKm))

  // New pin dropped → back to configuring
  useEffect(() => {
    if (pinLocation) setConfirmed(false)
  }, [pinLocation?.lat, pinLocation?.lng]) // eslint-disable-line react-hooks/exhaustive-deps

  // Keep draft in sync when slider moves
  useEffect(() => {
    setInputDraft(String(radiusKm))
  }, [radiusKm])

  function commitInput() {
    const v = Math.min(10, Math.max(0.5, Number(inputDraft) || radiusKm))
    const rounded = Math.round(v * 2) / 2
    onSetRadius(rounded)
    setInputDraft(String(rounded))
  }

  return (
    <div className={styles.container}>
      {pinLocation ? (
        confirmed ? (
          <div className={styles.confirmedPill}>
            <MapPin size={13} weight="fill" className={styles.filterIcon} />
            <span className={styles.confirmedLabel}>{radiusKm} km</span>
            <button
              className={styles.editBtn}
              onClick={() => setConfirmed(false)}
              title="Edit radius"
            >
              <PencilSimple size={12} />
            </button>
            <button
              className={styles.clearBtn}
              onClick={onClearPin}
              title="Clear pin"
            >
              <X size={12} weight="bold" />
            </button>
          </div>
        ) : (
          <div className={styles.filterPill}>
            <MapPin size={14} weight="fill" className={styles.filterIcon} />
            <input
              type="range"
              className={styles.slider}
              min={0.5}
              max={10}
              step={0.5}
              value={radiusKm}
              onChange={(e) => onSetRadius(Number(e.target.value))}
            />
            <input
              type="number"
              className={styles.radiusInput}
              min={0.5}
              max={10}
              step={0.5}
              value={inputDraft}
              onChange={(e) => setInputDraft(e.target.value)}
              onBlur={commitInput}
              onKeyDown={(e) => e.key === 'Enter' && commitInput()}
            />
            <span className={styles.kmLabel}>km</span>
            <button
              className={styles.confirmBtn}
              onClick={() => setConfirmed(true)}
              title="Confirm"
            >
              <Check size={12} weight="bold" />
            </button>
          </div>
        )
      ) : (
        <>
          <button
            className={`${styles.pill} ${pinDropMode ? styles.pillActive : ''}`}
            onClick={onTogglePinDrop}
            title={pinDropMode ? 'Cancel' : 'Filter by location'}
          >
            <MapPin size={13} weight={pinDropMode ? 'fill' : 'regular'} />
            Near me
          </button>
          {pinDropMode && (
            <button className={styles.locateBtn} onClick={onLocateMe} title="Use my location">
              <Crosshair size={15} weight="bold" />
            </button>
          )}
        </>
      )}

      <button
        className={styles.listBtn}
        onClick={onToggleSidebar}
        aria-label="Toggle playground list"
      >
        <List size={18} weight="bold" />
        <span className={styles.listCount}>{total}</span>
      </button>
    </div>
  )
}
