import { useState, useRef } from 'react'
import type { City } from '../cities'
import CitySwitcher from './CitySwitcher'
import styles from './Wordmark.module.css'

interface Props {
  city: City
  panDelta: { x: number; y: number }
  mapMoving: boolean
}

const SPRING = 'transform 0.55s cubic-bezier(0.34, 1.56, 0.64, 1)'
const NONE = 'none'

export default function Wordmark({ city, panDelta, mapMoving }: Props) {
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [pressed, setPressed] = useState(false)
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function handleClick() {
    setPressed(true)
    if (pressTimer.current) clearTimeout(pressTimer.current)
    pressTimer.current = setTimeout(() => setPressed(false), 280)
    setSwitcherOpen((o) => !o)
  }

  const tx = -panDelta.x * 0.09
  const ty = -panDelta.y * 0.06
  const pressRotate = pressed ? 1.5 : 0

  return (
    <div className={styles.container}>
      <div className={styles.wordmarkWrap}>
        <button
          className={styles.wordmarkStack}
          onClick={handleClick}
          aria-label="Switch city"
          style={{
            transform: `translate(${tx}px, ${ty}px) rotate(${pressRotate}deg)`,
            transition: pressed ? 'transform 0.08s ease' : (mapMoving ? NONE : SPRING),
          }}
        >
          <div
            className={styles.tourDe}
            style={{
              transform: `rotate(${mapMoving ? -4 : -2}deg)`,
              transition: mapMoving ? NONE : SPRING,
            }}
          >
            Playgrounds
          </div>
          <div
            className={styles.playground}
            style={{
              transform: `rotate(${mapMoving ? 3.5 : 1.5}deg)`,
              transition: mapMoving ? NONE : SPRING,
            }}
          >
            {city.label}
          </div>
        </button>
        {switcherOpen && (
          <CitySwitcher
            currentSlug={city.slug}
            onClose={() => setSwitcherOpen(false)}
          />
        )}
      </div>
    </div>
  )
}
