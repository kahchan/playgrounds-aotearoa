import { readFileSync, writeFileSync, readdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const publicDir = join(__dirname, '../public')

const THRESHOLD_M = 20

function haversineM(lat1, lng1, lat2, lng2) {
  const R = 6371000
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

// Score a name — prefer specific names over generic ones
function nameScore(name) {
  if (!name || name === 'Playground') return 0
  return name.length
}

function dedup(playgrounds) {
  const used = new Set()
  const result = []

  for (let i = 0; i < playgrounds.length; i++) {
    if (used.has(i)) continue
    const group = [i]
    for (let j = i + 1; j < playgrounds.length; j++) {
      if (used.has(j)) continue
      const d = haversineM(
        playgrounds[i].lat,
        playgrounds[i].lng,
        playgrounds[j].lat,
        playgrounds[j].lng,
      )
      if (d <= THRESHOLD_M) {
        group.push(j)
        used.add(j)
      }
    }
    used.add(i)
    // Pick the best representative from the group
    const best = group.reduce((a, b) =>
      nameScore(playgrounds[b].name) > nameScore(playgrounds[a].name) ? b : a,
    )
    result.push(playgrounds[best])
  }

  return result
}

const files = readdirSync(publicDir).filter((f) => f.endsWith('.json'))
let totalBefore = 0,
  totalAfter = 0

for (const file of files) {
  const path = join(publicDir, file)
  const data = JSON.parse(readFileSync(path, 'utf8'))
  if (!Array.isArray(data)) continue
  const before = data.length
  const deduped = dedup(data)
  const after = deduped.length
  totalBefore += before
  totalAfter += after
  if (before !== after) {
    console.log(`${file}: ${before} → ${after} (removed ${before - after})`)
    writeFileSync(path, JSON.stringify(deduped, null, 2))
  }
}

console.log(`\nTotal: ${totalBefore} → ${totalAfter} (removed ${totalBefore - totalAfter})`)
