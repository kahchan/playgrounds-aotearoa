import { useState } from 'react'
import type { City } from '../cities'
import CitySwitcher from './CitySwitcher'
import styles from './Wordmark.module.css'

interface Props {
  city: City
}

export default function Wordmark({ city }: Props) {
  const [switcherOpen, setSwitcherOpen] = useState(false)

  return (
    <div className={styles.container}>
      <div className={styles.wordmarkWrap}>
        <button
          className={styles.wordmarkStack}
          onClick={() => setSwitcherOpen((o) => !o)}
          aria-label="Switch city"
        >
          <div className={styles.tourDe}>Playgrounds</div>
          <div className={styles.playground}>{city.label}</div>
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
