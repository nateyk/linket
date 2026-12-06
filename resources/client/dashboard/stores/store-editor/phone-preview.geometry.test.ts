import {describe, expect, test} from 'vitest';
import {
  PHONE_FRAME_ASPECT,
  PHONE_FRAME_ASPECT_RATIO,
  PHONE_GEOMETRY,
  PHONE_PREVIEW_SCREEN_STYLE,
  scaleFor,
} from './phone-preview.constants';

describe('phone preview geometry', () => {
  test('the screen fits the device viewport with an even bezel', () => {
    const [frameWidth, frameHeight] = PHONE_FRAME_ASPECT.split(' / ').map(Number);
    const [verticalInset, horizontalInset] = PHONE_PREVIEW_SCREEN_STYLE.inset
      .split(' ')
      .map(value => Number.parseFloat(value) / 100);

    const bezelX = frameWidth * horizontalInset;
    const bezelY = frameHeight * verticalInset;

    expect(bezelX).toBeGreaterThan(0);
    expect(bezelX).toBeCloseTo(bezelY);
    expect(frameWidth - 2 * bezelX).toBeCloseTo(PHONE_GEOMETRY.viewport.width);
    expect(frameHeight - 2 * bezelY).toBeCloseTo(PHONE_GEOMETRY.viewport.height);
    expect(PHONE_FRAME_ASPECT_RATIO).toBeCloseTo(frameWidth / frameHeight, 12);
  });

  test('scale maps the page viewport onto the screen width', () => {
    expect(scaleFor(PHONE_GEOMETRY.viewport.width)).toBe(1);
    expect(scaleFor(0)).toBe(0);
    expect(scaleFor(196.5)).toBe(0.5);
  });

  test('safe areas sit inside the viewport', () => {
    const {viewport, safeArea} = PHONE_GEOMETRY;
    expect(safeArea.top).toBeGreaterThan(0);
    expect(safeArea.bottom).toBeGreaterThan(0);
    expect(safeArea.top + safeArea.bottom).toBeLessThan(viewport.height);
  });
});
