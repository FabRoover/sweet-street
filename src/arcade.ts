// OpenAI Sound effects and stingers. Each marker is [start, duration] in
// decoded seconds, with a short silent guard between cues.
export const arcade: Record<string, [number, number]> = {
  dash: [0.125, 0.76],
  steal: [1.045, 1.1],
  power: [2.305, 0.87],
  use: [3.335, 0.63],
  smash: [4.125, 0.435],
  block: [4.72, 0.62],
  bossDown: [5.5, 1.4],
  grab: [7.06, 0.95],
  fruit: [8.17, 0.315],
  veg: [8.645, 0.58],
  boss: [9.385, 2.3],
  countdown: [11.845, 9.8],
  victory: [21.805, 4.8]
}
