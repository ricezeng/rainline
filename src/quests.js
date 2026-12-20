// The six quests. To add another: give it a new id here and put the same id at the end of QUEST_IDS in save.js.
// at: where its light stands, as x, z and the way the car faces. Places are moved into the nearest kerb lane when the game loads.
// kind: stops (reach every place), slide (drift points), speed (be fast enough at one place), passes (skim past traffic).
// goal: what one, two and three stars take. For stops that is seconds, or knocks when the load is fragile.
const E = Math.PI / 2, W = -E, N = Math.PI, S = 0;
export const QUESTS = [
  { id: 'mail', name: 'Night Mail', kind: 'stops', brief: 'Take a parcel to the crane yard at the Docks before the ship leaves.', tip: 'Follow the line on the map. Stop in the light to deliver.', at: [-270, -100, S], stops: [[555, 40, E]], time: 110, goal: [110, 82, 70], paint: 'sunset' },
  { id: 'noodles', name: 'Hot Noodles', kind: 'stops', brief: 'Four bowls, four doors in Lantern Row. Go in any order, before they go cold.', tip: 'Stop in each light. The map points to the closest one.', at: [-150, -292, E], stops: [[-25, -180, S], [-185, -470, N], [-395, -292, W], [-355, -110, S]], time: 140, goal: [140, 105, 90], paint: 'ember' },
  { id: 'shave', name: 'Close Shave', kind: 'passes', brief: 'Skim past other cars, close and fast, without touching them.', tip: 'Overtake close, or brush past the cars coming the other way.', at: [-400, 0, E], time: 90, goal: [3, 6, 9], paint: 'beetle' },
  { id: 'glass', name: 'Glass Cargo', kind: 'stops', brief: 'Get a fish tank to the middle of Falls bridge. The third knock breaks it.', tip: 'No rush. Give the traffic room and stop in the light.', at: [-440, 225, N], stops: [[253, -584, E]], time: 170, fragile: 3, goal: [2, 1, 0], paint: 'lagoon' },
  { id: 'flyer', name: 'Bridge Flyer', kind: 'speed', brief: 'Be doing 140 km/h or more in the middle of the long bridge.', tip: 'A longer run-up makes you faster. Turn round if you need one.', at: [-60, 300, E], trap: [267, 300], time: 75, goal: [140, 160, 180], paint: 'frost' },
  { id: 'sideways', name: 'Sideways', kind: 'slide', brief: 'Score drift points anywhere you like before the clock runs out.', tip: 'Turn hard at speed and tap the handbrake. Long slides multiply.', at: [620, 380, S], time: 75, goal: [500, 2000, 5000], paint: 'orchid' },
];
export const LOW = q => q.kind === 'stops'; // fewer seconds or knocks is better
export const rank = (q, v) => q.goal.filter(g => LOW(q) ? v <= g : v >= g).length;
const s = v => `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}`;
// a goal in words, such as "under 1:12"
export const goalText = (q, k) => { const g = q.goal[k]; return q.fragile ? g ? `${g} knock${g > 1 ? 's' : ''} at most` : 'no knocks' : q.kind === 'stops' ? `under ${s(g)}` : q.kind === 'slide' ? `${g.toLocaleString('en-AU')} points` : q.kind === 'speed' ? `${g} km/h` : `${g} cars`; };
