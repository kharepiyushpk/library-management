/** Seat grid helpers shared by the API (to create seats) and the web app (to preview them). */

export const MAX_FLOOR_ROWS = 50;
export const MAX_FLOOR_COLS = 50;

export interface GridCell {
  row: number;
  col: number;
}

export interface PlannedSeat extends GridCell {
  label: string;
}

export interface SeatGridOptions {
  rows: number;
  cols: number;
  /** Put before each number, e.g. "A" gives A1, A2 … */
  prefix?: string;
  /** First seat number. */
  startNumber?: number;
  /** Cells that already hold a seat; they are skipped. */
  taken?: Iterable<GridCell>;
  /** Labels already used on the floor; numbering skips past them. */
  usedLabels?: Iterable<string>;
}

/** Numbers every free cell row by row, left to right: 1, 2, 3 … */
export function planSeatGrid({
  rows,
  cols,
  prefix = '',
  startNumber = 1,
  taken = [],
  usedLabels = [],
}: SeatGridOptions): PlannedSeat[] {
  const takenKeys = new Set([...taken].map(cellKey));
  const labels = new Set(usedLabels);
  const seats: PlannedSeat[] = [];
  let next = startNumber;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (takenKeys.has(cellKey({ row, col }))) continue;
      while (labels.has(`${prefix}${next}`)) next++;
      const label = `${prefix}${next}`;
      labels.add(label);
      seats.push({ row, col, label });
      next++;
    }
  }
  return seats;
}

/** The next free number for a single new seat, e.g. after A1…A40 it is A41. */
export function nextSeatLabel(usedLabels: Iterable<string>, prefix = ''): string {
  const labels = new Set(usedLabels);
  let highest = 0;
  for (const label of labels) {
    if (!label.startsWith(prefix)) continue;
    const number = Number(label.slice(prefix.length));
    if (Number.isInteger(number) && number > highest) highest = number;
  }
  let next = highest + 1;
  while (labels.has(`${prefix}${next}`)) next++;
  return `${prefix}${next}`;
}

export function cellKey({ row, col }: GridCell): string {
  return `${row}:${col}`;
}
