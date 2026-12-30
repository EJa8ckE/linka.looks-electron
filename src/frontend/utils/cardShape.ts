/** The inset is drawn inside a card, so it never changes the gaze zone. */
export function cardShape(columns: number, rows: number) {
  const density = Math.max(columns, rows);
  const [gap, radius] = density >= 8 ? [1, 8] : density >= 5 ? [2, 10] : [3, 16];
  return { "--card-gap": `${gap}px`, "--card-radius": `${radius}px` };
}
