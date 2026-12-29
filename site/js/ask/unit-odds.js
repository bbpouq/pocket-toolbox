// How likely each unit is for a number typed without one. Everything that can be tuned is in this file.
//
// All points add up, and work like logarithms of odds: one more point is about 2.7 times as likely, two points 7 times.
//   common  how often people convert from this unit at all, whatever the number
//   ranges  [from, to, points, why]: numbers this unit is often used for. The best one that fits counts. A narrow range says more
//           than a wide one, so it gets more points.
//   exact   [numbers, points, why]: numbers that are well known in this unit
// With no range and no exact number, a unit gets OUTSIDE.
export const OUTSIDE = -1;

export const ODDS = {
  f: { common: 3.5, why: 'Weather, ovens and fevers: the most common conversion for people in or visiting the US', ranges: [
    [30, 96.9, 3, 'weather and rooms'], [97, 106, 4.5, 'body temperature'], [0, 29.9, 1.5, 'winter weather'], [-40, -1, 2.5, 'deep frost'],
  ], exact: [[[300, 325, 350, 375, 400, 425, 450, 475, 500], 4, 'ovens, which go up in steps of 25'], [[212], 6, 'water boils'], [[32], 4, 'water freezes'], [[165, 145], 3.5, 'safe temperatures for poultry and meat']] },
  c: { common: 2, why: 'The other half of every temperature question, mostly from outside the US', ranges: [
    [35.5, 39.9, 5, 'body temperature'], [15, 30, 2, 'weather and rooms'], [-25, -10, 4.5, 'freezers'], [160, 230, 1.5, 'ovens'],
  ], exact: [[[100], 4, 'water boils']] },
  in: { common: 3, why: 'Screens, lumber, furniture and parts', ranges: [
    [0.01, 11.9, 3, 'parts, lumber and paper'], [12, 48, 2.5, 'boards, furniture and studs'], [48.1, 100, 2.2, 'TVs and furniture'],
  ] },
  ft: { common: 2.5, why: 'Heights, rooms and altitudes', ranges: [
    [4, 9.9, 2, 'people, doors and ceilings'], [10, 100, 1.5, 'rooms and yards'], [4000, 60000, 4, 'mountains and planes'],
  ], exact: [[[5280], 6, 'a mile']] },
  lb: { common: 3, why: 'Body weight, gyms and groceries', ranges: [
    [100, 280, 4, 'body weight and barbells'], [1, 99.9, 2, 'groceries, luggage and parcels'], [281, 600, 1.5, 'heavy lifts and furniture'],
  ] },
  kg: { common: 2, why: 'Body weight and luggage, mostly from outside the US', ranges: [
    [40, 120, 2.5, 'body weight'], [1, 39.9, 1.5, 'groceries and parcels'],
  ], exact: [[[20, 23, 32], 4.5, 'limits for checked bags']] },
  cm: { common: 1.8, why: 'Heights and sizes of things made elsewhere', ranges: [
    // Adults differ far less in height than in weight, so this range is narrower than the one for pounds, and gets more.
    [155, 195, 5.5, 'the height of an adult'], [80, 154.9, 2, 'the height of a child, furniture'], [1, 79.9, 1.5, 'things that fit on a table'],
  ], exact: [[[2.54], 6, 'an inch'], [[30.48], 6, 'a foot']] },
  mm: { common: 1.5, why: 'Building plans, tools and cabinets', ranges: [
    [1000, 3999, 5, 'building plans, sheets and furniture'], [300, 999, 3.5, 'cabinets and tiles'], [1, 50, 1.5, 'drills, bolts and thickness'],
  ], exact: [[[25.4], 6, 'an inch'], [[304.8], 6, 'a foot']] },
  m: { common: 1.8, why: 'Rooms, pools and heights', ranges: [[1, 12, 1.5, 'people and rooms'], [25, 1000, 1, 'pools, tracks and buildings']] },
  mi: { common: 1.5, why: 'Distances by car and on foot', ranges: [[1, 100, 1, 'runs and drives']], exact: [[[26.2, 13.1, 6.2, 3.1], 6, 'a marathon, a half, 10K and 5K']] },
  km: { common: 1.2, why: 'Distances outside the US', ranges: [[1, 100, 1, 'runs and drives']], exact: [[[42.195, 42.2, 21.1, 21.0975], 6, 'a marathon and a half']] },
  oz: { common: 1.2, why: 'Food and post', ranges: [[1, 32, 1.5, 'portions and letters']] },
  g: { common: 1, why: 'Food, mostly from recipes', ranges: [[50, 1000, 1.5, 'ingredients']], exact: [[[28.35], 6, 'an ounce'], [[453.6, 453.59], 6, 'a pound']] },
  ml: { common: 1, why: 'Bottles, cans and doses', ranges: [[100, 1000, 2, 'drinks']], exact: [[[330, 355, 473, 500, 750], 4.5, 'the usual cans and bottles']] },
  l: { common: 0.8, why: 'Bottles, fuel and tanks', ranges: [[1, 80, 1, 'bottles and fuel']] },
  gal: { common: 0.8, why: 'Milk, fuel and tanks', ranges: [[1, 100, 1, 'milk and fuel']] },
  floz: { common: 0.6, why: 'Drinks', ranges: [[1, 64, 1, 'cups and bottles']] },
  cup: { common: 0.6, why: 'Recipes', ranges: [[0.25, 4, 1, 'recipes']] },
  mph: { common: 0.8, why: 'Speed limits', ranges: [[20, 85, 1, 'roads']] },
  kmh: { common: 0.6, why: 'Speed limits outside the US', ranges: [[30, 130, 1, 'roads']] },
  ft2: { common: 0.6, why: 'Homes', ranges: [[400, 4000, 2, 'apartments and houses']] },
  m2: { common: 0.4, why: 'Homes outside the US', ranges: [[20, 300, 1, 'apartments and houses']] },
  psi: { common: 0.4, why: 'Tires', ranges: [[28, 120, 1, 'tires']] },
  yd: { common: 0.4, why: 'Fabric and sports', ranges: [[1, 100, 0.5, 'fabric and fields']] },
};
/** Every other unit: rarely typed without its name. */
export const RARE = { common: -1, ranges: [], why: 'Rarely typed without its name' };

/** How much the picks made on this device count for. */
export const PICKS = {
  halfLife: 30, // Days until a pick counts for half. The half-life Firefox uses for visited pages.
  few: 3, // Up to here picks may be chance, so each adds only a little.
  little: 0.1,
  same: { weight: 2.5, most: 6 }, // The same unit for a number of about the same size says most.
  any: { weight: 0.7, most: 2 }, // The same unit for any number says less.
};
