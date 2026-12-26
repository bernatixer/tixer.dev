import { uid, type Trip, type Activity, type Item } from './model.ts'

export const sampleId = 'sri-lanka-example'

const stops: [string, number, number, string][] = [
  ['Negombo', 7.208, 79.836, 'Lagoon guesthouse'],
  ['Sigiriya', 7.949, 80.75, 'Treehouse lodge'],
  ['Kandy', 7.291, 80.634, 'Lakeview inn'],
  ['Nuwara Eliya', 6.971, 80.783, 'Tea garden cottage'],
  ['Ella', 6.876, 81.046, 'Hillside homestay'],
  ['Ella', 6.876, 81.046, 'Hillside homestay'],
  ['Udawalawe', 6.45, 80.833, 'Safari camp'],
  ['Mirissa', 5.947, 80.458, 'Palm beach villa'],
  ['Colombo', 6.935, 79.849, ''],
]

const plans: [number, number, Activity['kind'], string, string?][][] = [
  [[8, 10, 'Flight', 'Land in Colombo', 'Pick up the tuk-tuk'], [11, 12.5, 'Visit', 'Fish market'], [13, 14, 'Food', 'Rice & curry'], [16, 18, 'Outdoors', 'Lagoon boat trip'], [19, 20.5, 'Food', 'Beach dinner']],
  [[7, 9.5, 'Travel', 'Drive to Sigiriya'], [10, 12, 'Visit', 'Cave temples', 'Dambulla'], [12.5, 14, 'Food', 'Village lunch'], [16, 18.5, 'Outdoors', 'Pidurangala Rock', 'Stay for sunset']],
  [[6, 8.5, 'Outdoors', 'Sigiriya Rock', 'Start before the heat'], [9, 10.5, 'Food', 'Breakfast'], [11, 14, 'Travel', 'Drive to Kandy', 'Stop in Matale'], [15.5, 17.5, 'Visit', 'Temple of the Tooth'], [18, 19, 'Outdoors', 'Lake walk']],
  [[8, 9, 'Food', 'Market breakfast'], [10, 12, 'Outdoors', 'Ramboda Falls'], [13, 15, 'Visit', 'Tea factory tour'], [16, 18, 'Outdoors', 'Gregory Lake'], [19, 20, 'Food', 'Dinner in town']],
  [[7, 9, 'Visit', 'Tea gardens'], [9.5, 10.5, 'Travel', 'To Nanu Oya'], [11, 14, 'Travel', 'Train to Ella', 'Sit on the left for the views'], [15, 17, 'Visit', 'Explore Ella'], [18.5, 20, 'Food', 'Cooking class']],
  [[6, 8, 'Outdoors', 'Little Adam’s Peak'], [9, 11, 'Visit', 'Nine Arch Bridge'], [12, 13, 'Food', 'Café lunch'], [14, 16, 'Outdoors', 'Ravana Falls'], [17, 18.5, 'Other', 'Ayurvedic massage']],
  [[8, 11, 'Travel', 'To Udawalawe'], [12, 13, 'Food', 'Lunch at camp'], [14, 18, 'Outdoors', 'Elephant safari']],
  [[8, 11, 'Travel', 'Drive to the coast'], [12, 13, 'Visit', 'Coconut Tree Hill'], [14, 18, 'Outdoors', 'Secret Beach']],
  [[7, 10, 'Travel', 'To the airport'], [11, 15, 'Flight', 'Flight home']],
]

export function example(): Trip {
  const list: [Item['group'], string[]][] = [
    ['Essentials', ['Passport', 'Travel insurance', 'Driving permit', 'Bank card']],
    ['Clothes', ['Light shirts', 'Swimwear', 'Walking shoes', 'Rain jacket']],
    ['Toiletries', ['Sunscreen', 'Toothbrush', 'Mosquito repellent']],
    ['Tech', ['Phone charger', 'Type G adapter', 'Power bank']],
    ['Extras', ['Travel towel', 'Sun hat', 'Daypack']],
  ]
  return {
    id: sampleId, title: 'Sri Lanka', start: '2027-09-09', end: '2027-09-17', cover: 'rail',
    days: Object.fromEntries(stops.map(([city, lat, lon, stay], i) => [i, {
      place: { city, lat, lon, country: 'Sri Lanka', zone: 'Asia/Colombo' }, stay,
      events: plans[i].map(([a, b, kind, title, notes = '']) => ({ id: uid(), title, kind, start: a * 60, end: b * 60, notes })),
    }])),
    items: list.flatMap(([group, entries]) => entries.map((title, i) => ({ id: uid(), group, title, packed: i === 0 }))),
  }
}
