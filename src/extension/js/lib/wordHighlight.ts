const HIGHLIGHT_ID = 'dyslexia-friendly-word-highlight';
let segmenter: Intl.Segmenter | undefined;

// A caret is an insertion point. The pointer may be on either side of it,
// including the right half of the last letter in a word.
export function wordsAtCaret(text: string, offset: number): [number, number][] {
  if (!Intl.Segmenter) return [];
  segmenter ??= new Intl.Segmenter(undefined, { granularity: 'word' });
  const segments = segmenter.segment(text);
  const right = segments.containing(offset);
  const left = segments.containing(offset - 1);
  const words: [number, number][] = [];
  for (const word of [right, left]) {
    if (word?.isWordLike && word.index !== words[0]?.[0]) {
      words.push([word.index, word.index + word.segment.length]);
    }
  }
  return words;
}

function wordBox(root: HTMLElement, x: number, y: number): DOMRect | undefined {
  const target = document.elementFromPoint(x, y);
  if (
    !target ||
    target.closest('input, textarea') ||
    (target instanceof HTMLElement && target.isContentEditable)
  )
    return;
  const range = document.caretRangeFromPoint?.(x, y);
  if (!range || !(range.startContainer instanceof Text)) return;
  const text = range.startContainer;
  if (!root.contains(text) || text.parentElement?.isContentEditable) return;

  for (const [start, end] of wordsAtCaret(text.data, range.startOffset)) {
    range.setStart(text, start);
    range.setEnd(text, end);
    // The nearest caret can be in a word even when the pointer is in a gap.
    for (const rect of range.getClientRects()) {
      if (
        x >= rect.left &&
        x < rect.right &&
        y >= rect.top &&
        y < rect.bottom
      ) {
        return rect;
      }
    }
  }
  return undefined;
}

export function createWordHighlight(root: HTMLElement) {
  const overlay = document.createElement('div');
  const siteDemo = root !== document.body;
  overlay.id = siteDemo ? `${HIGHLIGHT_ID}-site` : HIGHLIGHT_ID;
  overlay.setAttribute('aria-hidden', 'true');
  Object.assign(overlay.style, {
    position: 'fixed',
    pointerEvents: 'none',
    background: 'rgba(0, 0, 0, 0.18)',
    borderRadius: '2px',
    zIndex: '2147483647',
    margin: '0',
    padding: '0',
    border: 'none',
  });
  let frame: number | undefined;
  let x: number;
  let y: number;

  function hide(): void {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    overlay.style.display = 'none';
  }

  function draw(): void {
    frame = undefined;
    // Avoid two layers when an extension user tries the website demo.
    if (siteDemo && document.getElementById(HIGHLIGHT_ID)) return hide();
    const rect = wordBox(root, x, y);
    if (!rect) return hide();
    Object.assign(overlay.style, {
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      display: 'block',
    });
  }

  return {
    setEnabled(enabled: boolean): void {
      hide();
      if (enabled === overlay.isConnected) return;
      if (enabled) {
        root.append(overlay);
        root.addEventListener('mouseleave', hide);
        window.addEventListener('scroll', hide, true);
        window.addEventListener('resize', hide);
        window.addEventListener('blur', hide);
      } else {
        overlay.remove();
        root.removeEventListener('mouseleave', hide);
        window.removeEventListener('scroll', hide, true);
        window.removeEventListener('resize', hide);
        window.removeEventListener('blur', hide);
      }
    },
    move(event: JQuery.MouseMoveEvent): void {
      if (!overlay.isConnected) return;
      x = event.clientX;
      y = event.clientY;
      frame ??= requestAnimationFrame(draw);
    },
  };
}
