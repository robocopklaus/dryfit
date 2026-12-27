// PROTOTYPE: writes made-up Homes that are hard on the page: a tiny one, a very wide one and one without Rooms.
import { writeFileSync } from 'node:fs'
const room = (name, x, y, w, d) => {
  const footprint = [
    [x, y],
    [x + w, y],
    [x + w, y + d],
    [x, y + d]
  ]
  return {
    name,
    footprint,
    edges: footprint.map(() => ({ kind: 'wall' })),
    ceiling: [footprint.map(([a, b]) => [a, b, 2400])],
    openings: [],
    fixtures: []
  }
}
const homes = {
  'garden-flat': {
    name: 'Garden flat',
    storeys: [
      {
        name: 'Flat',
        elevation: 0,
        rooms: [room('Room', 0, 0, 4200, 3600), room('Bath', 4300, 0, 1800, 2200), room('Hall', 4300, 2300, 1800, 1300)]
      }
    ]
  },
  'long-house': {
    name: 'Long house',
    storeys: [
      {
        name: 'Barn',
        elevation: 0,
        rooms: [
          room('Barn', 0, 0, 14000, 7000),
          room('Kitchen', 14200, 0, 5000, 7000),
          room('Parlour', 19400, 0, 4600, 7000)
        ]
      },
      { name: 'Loft', elevation: 2800, rooms: [room('Loft', 14200, 0, 9800, 5000)] }
    ]
  },
  'new-plot': { name: 'New plot', storeys: [] }
}
for (const [file, home] of Object.entries(homes))
  writeFileSync(new URL(`${file}.json`, import.meta.url), `${JSON.stringify(home, null, 2)}\n`)
