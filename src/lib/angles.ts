/** Smallest difference between two compass directions, from 0 to 180°. */
export function angleDiff(a: number, b: number): number {
  return Math.abs(((((a - b) % 360) + 540) % 360) - 180);
}
