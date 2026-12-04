/**
 * One colour per trip number, used on every screen (load entry, truck details),
 * so Trip 2 is always the same colour, Trip 3 always the same, and so on.
 * bg = fill, line = border, ink = text on that fill. After Trip 10 the colours repeat.
 */
export const TRIP_COLORS = [
  { bg: '#067647', line: '#067647', ink: '#FFFFFF', name: 'dark green' }, // Trip 1
  { bg: '#BAE6FD', line: '#38BDF8', ink: '#0C4A6E', name: 'light blue' }, // Trip 2
  { bg: '#FED7AA', line: '#FB923C', ink: '#7C2D12', name: 'light orange' }, // Trip 3
  { bg: '#E9D5FF', line: '#C084FC', ink: '#581C87', name: 'light purple' }, // Trip 4
  { bg: '#FBCFE8', line: '#F472B6', ink: '#831843', name: 'pink' }, // Trip 5
  { bg: '#FEF08A', line: '#FACC15', ink: '#713F12', name: 'yellow' }, // Trip 6
  { bg: '#99F6E4', line: '#2DD4BF', ink: '#134E4A', name: 'teal' }, // Trip 7
  { bg: '#D9F99D', line: '#84CC16', ink: '#365314', name: 'lime' }, // Trip 8
  { bg: '#C7D2FE', line: '#818CF8', ink: '#312E81', name: 'indigo' }, // Trip 9
  { bg: '#E7D5C1', line: '#B08968', ink: '#4A2C17', name: 'light brown' }, // Trip 10
];

export function tripTone(trip) {
  const number = Math.max(1, Number(trip) || 1);
  return TRIP_COLORS[(number - 1) % TRIP_COLORS.length];
}
