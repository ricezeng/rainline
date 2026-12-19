// Three quality levels. The game also lowers its own resolution when frames slow down.
export const LEVELS = {
  high: { name: 'high', pixels: 1920 * 1080, dpr: 2, scale: 1, msaa: 2, refl: .5, env: 128, faces: 2, shadow: 1024, glow: 2048, bloom: .075, blur: true, rain: 9000, people: 190, traffic: 64, reach: 1 },
  medium: { name: 'medium', pixels: 1440 * 810, dpr: 1.5, scale: 1, msaa: 2, refl: .4, env: 96, faces: 1, shadow: 1024, glow: 2048, bloom: .075, blur: true, rain: 5000, people: 120, traffic: 48, reach: .85 },
  low: { name: 'low', pixels: 1100 * 620, dpr: 1.5, scale: 1, msaa: 0, refl: .33, env: 64, faces: 1, shadow: 0, glow: 1024, bloom: .075, blur: false, rain: 2200, people: 60, traffic: 30, reach: .65 },
};
export const isTouch = () => matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
export const guess = () => isTouch() ? 'low' : 'high';
