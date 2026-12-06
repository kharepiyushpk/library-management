import {
  formatShiftRange,
  formatTime,
  formatTime12h,
  parseTime,
  shiftDurationMinutes,
  shiftsOverlap,
} from '@libms/shared';

const shift = (start: string, end: string) => ({
  startMinute: parseTime(start)!,
  endMinute: parseTime(end)!,
});

describe('Sprint 2 · shift times', () => {
  it('parses and formats HH:MM', () => {
    expect(parseTime('06:30')).toBe(390);
    expect(parseTime('00:00')).toBe(0);
    expect(parseTime('23:59')).toBe(1439);
    expect(parseTime('24:00')).toBe(0);
    for (const bad of ['6:30', '24:01', '12:60', 'noon', '']) expect(parseTime(bad)).toBeNull();
    expect(formatTime(390)).toBe('06:30');
    expect(formatTime12h(0)).toBe('12:00 AM');
    expect(formatTime12h(720)).toBe('12:00 PM');
    expect(formatTime12h(1380)).toBe('11:00 PM');
  });

  it('measures shifts, including ones past midnight and 24 hours', () => {
    expect(shiftDurationMinutes(shift('06:00', '12:00'))).toBe(360);
    expect(shiftDurationMinutes(shift('22:00', '06:00'))).toBe(480);
    expect(shiftDurationMinutes(shift('00:00', '00:00'))).toBe(1440);
    expect(formatShiftRange(shift('06:00', '12:00'))).toBe('6:00 AM – 12:00 PM');
    expect(formatShiftRange(shift('08:00', '08:00'))).toBe('24 hours');
  });

  it('knows which shifts clash', () => {
    const morning = shift('06:00', '12:00');
    const afternoon = shift('12:00', '18:00');
    const fullDay = shift('06:00', '23:00');
    const night = shift('22:00', '06:00');
    const allDay = shift('00:00', '00:00');

    expect(shiftsOverlap(morning, afternoon)).toBe(false); // back to back
    expect(shiftsOverlap(morning, fullDay)).toBe(true);
    expect(shiftsOverlap(night, morning)).toBe(false); // night ends as morning starts
    expect(shiftsOverlap(night, fullDay)).toBe(true); // 22:00-23:00
    expect(shiftsOverlap(night, shift('05:00', '07:00'))).toBe(true); // after midnight part
    expect(shiftsOverlap(allDay, afternoon)).toBe(true);
    expect(shiftsOverlap(shift('23:00', '01:00'), shift('00:30', '02:00'))).toBe(true);
  });
});
