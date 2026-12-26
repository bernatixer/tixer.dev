import { readFileSync, writeFileSync } from 'node:fs'

const notices = [
  ['GeoNames', 'public/NOTICE.txt'],
  ['React Bits', 'src/bits/LICENSE.md'],
  ['React and React DOM', 'node_modules/react/LICENSE'],
  ['Clerk React', 'node_modules/@clerk/react/LICENSE'],
  ['MapLibre GL JS', 'node_modules/maplibre-gl/LICENSE.txt'],
  ['Lucide', 'node_modules/lucide-react/LICENSE'],
  ['SunCalc', 'node_modules/suncalc/LICENSE'],
]

writeFileSync('dist/NOTICE.txt', notices.map(([label, file]) =>
  `${label}\n\n${readFileSync(file, 'utf8').trim()}\n`
).join('\n'))
