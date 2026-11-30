import { describe, expect, it } from 'vitest';

import { rectangleStyle } from '@/utils/excerptHighlight.js';

describe('rectangleStyle', () => {
  it('turns page fractions into percentages', () => {
    const style = rectangleStyle({ x0: 0.1, y0: 0.2, x1: 0.5, y1: 0.25 });

    expect(style).toEqual({ left: '10.00%', top: '20.00%', width: '40.00%', height: '5.00%' });
  });

  it('keeps the mark inside the page', () => {
    const style = rectangleStyle({ x0: -0.1, y0: 0.9, x1: 1.3, y1: 1.2 });

    expect(style).toEqual({ left: '0.00%', top: '90.00%', width: '100.00%', height: '10.00%' });
  });

  it('never gives the mark a negative size', () => {
    const style = rectangleStyle({ x0: 0.6, y0: 0.4, x1: 0.2, y1: 0.1 });

    expect(style.width).toBe('0.00%');
    expect(style.height).toBe('0.00%');
  });

  it('treats a missing rectangle as an empty mark at the corner', () => {
    const style = rectangleStyle(undefined);

    expect(style).toEqual({ left: '0.00%', top: '0.00%', width: '0.00%', height: '0.00%' });
  });
});
