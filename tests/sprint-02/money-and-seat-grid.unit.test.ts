import {
  formatRupees,
  nextSeatLabel,
  paiseToRupeesInput,
  planSeatGrid,
  rupeesToPaise,
} from '@libms/shared';

describe('Sprint 2 · money', () => {
  it('converts rupees to paise without float errors', () => {
    expect(rupeesToPaise('1200')).toBe(120_000);
    expect(rupeesToPaise('1,200.5')).toBe(120_050);
    expect(rupeesToPaise('₹ 0.10')).toBe(10);
    expect(rupeesToPaise(999)).toBe(99_900);
    expect(rupeesToPaise('19.99')).toBe(1999);
    for (const bad of ['-5', '1.234', 'abc', '']) expect(rupeesToPaise(bad)).toBeNull();
  });

  it('formats paise as Indian rupees', () => {
    expect(formatRupees(120_000)).toBe('₹1,200');
    expect(formatRupees(12_345_678)).toBe('₹1,23,456.78');
    expect(paiseToRupeesInput(120_050)).toBe('1200.50');
    expect(paiseToRupeesInput(120_000)).toBe('1200');
  });
});

describe('Sprint 2 · seat grid', () => {
  it('numbers every cell row by row', () => {
    const seats = planSeatGrid({ rows: 2, cols: 3, prefix: 'A' });
    expect(seats.map((s) => s.label)).toEqual(['A1', 'A2', 'A3', 'A4', 'A5', 'A6']);
    expect(seats[3]).toEqual({ row: 1, col: 0, label: 'A4' });
  });

  it('skips taken cells and used numbers when filling gaps', () => {
    const seats = planSeatGrid({
      rows: 1,
      cols: 4,
      startNumber: 1,
      taken: [{ row: 0, col: 1 }],
      usedLabels: ['1', '2'],
    });
    expect(seats).toEqual([
      { row: 0, col: 0, label: '3' },
      { row: 0, col: 2, label: '4' },
      { row: 0, col: 3, label: '5' },
    ]);
  });

  it('picks the next free seat number', () => {
    expect(nextSeatLabel([])).toBe('1');
    expect(nextSeatLabel(['1', '2', '7'])).toBe('8');
    expect(nextSeatLabel(['A1', 'A2', 'B9'], 'A')).toBe('A3');
  });
});
