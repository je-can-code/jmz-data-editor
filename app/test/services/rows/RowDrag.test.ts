import { describe, expect, it } from 'vitest';
import { RowDrag } from '@services/rows/RowDrag.ts';

/**
 * Dragging a row by its grip is one more way to Move, and `RowDrag` owes it the decisions that make a drag feel right.
 * A press only becomes a drag past the same small distance the command list uses. A drag carries the selected run
 * when the grabbed row is in it, and the grabbed row alone otherwise. The pointer maps to the gap it is nearest, in a
 * list of fixed rows and in one of measured rows. The list scrolls near its edges and nowhere else. And the marker
 * sits on exactly one edge of one row.
 */
describe('RowDrag.passedThreshold', () =>
{
  it('waits while the pointer stays within the threshold', () =>
  {
    // Arrange- three pixels, one short.
    const clientY = 103;

    // Act
    const passed = RowDrag.passedThreshold(100, clientY);

    // Assert
    expect(passed)
      .toBe(false);
  });

  it('starts once the pointer travels the threshold, either way', () =>
  {
    // Arrange
    const clientY = 96;

    // Act
    const passed = RowDrag.passedThreshold(100, clientY);

    // Assert
    expect(passed)
      .toBe(true);
  });
});

describe('RowDrag.carried', () =>
{
  it('carries the whole run when the grabbed row is in it', () =>
  {
    // Arrange
    const selected = [ 3, 4, 5 ];

    // Act
    const carried = RowDrag.carried(selected, 4);

    // Assert
    expect(carried)
      .toEqual([ 3, 4, 5 ]);
  });

  it('carries the grabbed row alone when it is outside the run', () =>
  {
    // Arrange- a row right beside the run.
    const selected = [ 3, 4, 5 ];

    // Act
    const carried = RowDrag.carried(selected, 6);

    // Assert
    expect(carried)
      .toEqual([ 6 ]);
  });
});

describe('RowDrag.gapForFixedRows', () =>
{
  it('picks the gap nearest the pointer', () =>
  {
    // Arrange- 32 px rows, the pointer just past the middle of the third row.
    const offsetY = 81;

    // Act
    const gap = RowDrag.gapForFixedRows(offsetY, 32, 10);

    // Assert
    expect(gap)
      .toBe(3);
  });

  it('keeps a pointer above the list at the first gap', () =>
  {
    // Arrange
    const offsetY = -40;

    // Act
    const gap = RowDrag.gapForFixedRows(offsetY, 32, 10);

    // Assert
    expect(gap)
      .toBe(0);
  });

  it('keeps a pointer below the list at the last gap', () =>
  {
    // Arrange
    const offsetY = 900;

    // Act
    const gap = RowDrag.gapForFixedRows(offsetY, 32, 10);

    // Assert
    expect(gap)
      .toBe(10);
  });
});

describe('RowDrag.gapForRowBounds', () =>
{
  /**
   * Three rows of different heights, as a list of two-line rows draws them.
   */
  const BOUNDS = [ { top: 0, bottom: 40 }, { top: 40, bottom: 100 }, { top: 100, bottom: 140 } ];

  it('lands before the first row whose middle the pointer is above', () =>
  {
    // Arrange- below the first row's middle, above the second's.
    const clientY = 60;

    // Act
    const gap = RowDrag.gapForRowBounds(clientY, BOUNDS);

    // Assert
    expect(gap)
      .toBe(1);
  });

  it('lands after the last row when the pointer is below every middle', () =>
  {
    // Arrange
    const clientY = 130;

    // Act
    const gap = RowDrag.gapForRowBounds(clientY, BOUNDS);

    // Assert
    expect(gap)
      .toBe(3);
  });
});

describe('RowDrag.edgeScrollStep', () =>
{
  it('scrolls up near the top edge', () =>
  {
    // Arrange
    const clientY = 110;

    // Act
    const step = RowDrag.edgeScrollStep(clientY, 100, 600);

    // Assert
    expect(step)
      .toBe(-12);
  });

  it('scrolls down near the bottom edge', () =>
  {
    // Arrange
    const clientY = 590;

    // Act
    const step = RowDrag.edgeScrollStep(clientY, 100, 600);

    // Assert
    expect(step)
      .toBe(12);
  });

  it('holds still in between', () =>
  {
    // Arrange- just outside the top zone.
    const clientY = 132;

    // Act
    const step = RowDrag.edgeScrollStep(clientY, 100, 600);

    // Assert
    expect(step)
      .toBe(0);
  });
});

describe('RowDrag.markerEdge', () =>
{
  it('marks the top of the row a drop lands before', () =>
  {
    // Arrange
    const gap = 2;

    // Act
    const edges = [ 1, 2, 3 ].map(index => RowDrag.markerEdge(index, 5, gap));

    // Assert
    expect(edges)
      .toEqual([ null, 'top', null ]);
  });

  it('marks the bottom of the last row for a drop at the very end', () =>
  {
    // Arrange
    const gap = 5;

    // Act
    const edges = [ 3, 4 ].map(index => RowDrag.markerEdge(index, 5, gap));

    // Assert
    expect(edges)
      .toEqual([ null, 'bottom' ]);
  });

  it('marks nothing while nothing is being dragged', () =>
  {
    // Arrange
    const gap = null;

    // Act
    const edges = [ 0, 4 ].map(index => RowDrag.markerEdge(index, 5, gap));

    // Assert
    expect(edges)
      .toEqual([ null, null ]);
  });
});
