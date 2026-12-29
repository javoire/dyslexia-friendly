import { describe, expect, jest, test } from '@jest/globals';
import { createWordHighlight, wordsAtCaret } from '../wordHighlight';
import { DEFAULT_CONFIG, updateChangedConfigValues } from '../store';

describe('word highlighting', () => {
  test('is opt-in for both new and existing settings', () => {
    expect(DEFAULT_CONFIG.wordHighlightEnabled).toBe(false);
    expect(
      updateChangedConfigValues({ fontEnabled: true }, {}).wordHighlightEnabled,
    ).toBe(false);
  });

  test('finds a word once at its start, middle and trailing edge', () => {
    for (const offset of [0, 2, 4]) {
      expect(wordsAtCaret('Read slowly', offset)).toEqual([[0, 4]]);
    }
    expect(wordsAtCaret('Read slowly', 11)).toEqual([[5, 11]]);
  });

  test('uses text node offsets for accented words after emoji', () => {
    expect(wordsAtCaret('📖 café!', 5)).toEqual([[3, 7]]);
  });

  test('does not select punctuation or spaces', () => {
    expect(wordsAtCaret('Read   slowly', 6)).toEqual([]);
    expect(wordsAtCaret('...?', 2)).toEqual([]);
    expect(wordsAtCaret('', 0)).toEqual([]);
  });

  test('coalesces moves and cancels pending work on scroll or disable', () => {
    const request = jest
      .spyOn(window, 'requestAnimationFrame')
      .mockReturnValue(1);
    const cancel = jest.spyOn(window, 'cancelAnimationFrame');
    const highlight = createWordHighlight(document.body);
    const move = {
      target: document.body,
      clientX: 10,
      clientY: 20,
    } as JQuery.MouseMoveEvent;
    try {
      highlight.move(move);
      expect(request).not.toHaveBeenCalled();
      highlight.setEnabled(true);
      highlight.move(move);
      highlight.move(move);
      expect(request).toHaveBeenCalledTimes(1);
      window.dispatchEvent(new Event('scroll'));
      expect(cancel).toHaveBeenCalledTimes(1);
      highlight.move(move);
      highlight.setEnabled(false);
      expect(cancel).toHaveBeenCalledTimes(2);
    } finally {
      highlight.setEnabled(false);
      jest.restoreAllMocks();
    }
  });
});
