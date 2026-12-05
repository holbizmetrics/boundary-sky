// label-layout.js -- where a name goes on screen, so that it is whole and never on another name.
//
// One LabelLayout per frame. It OWNS the rows already taken and enforces four rules:
//   1. a name goes on its own row, or -- for a star that is a sun (nudge) -- one row below or above,
//      so the thing you came to see is not crowded out by the ship's or station's name (2026-12-03);
//   2. a name too long for the room to the RIGHT of its point wraps there, hanging down from the point,
//      only where those rows are free (a sun's label is ~640 px; the operator's S10 is 360);
//   3. a name whose point is so close to the right edge that it cannot fit there goes to the LEFT of the
//      point instead, its ring at the right end beside the point (Planet Nine's cue, cut off at the right
//      edge on the operator's phone, 2026-12-04);
//   4. every row a name covers is reserved, so later names do not land on its second line.
// If none of that fits, the name stays on one line to the right and is cut at the edge rather than
// drawn over another name. Moved out of index.html on 2026-12-04 (rules 1, 2, 4 unchanged; 3 is new).
export class LabelLayout {
  static ROW = 13;          // px per line of label text
  static NEAR_X = 60;       // two points closer than this across, and less than a row apart, collide
  static MIN_ROOM = 120;    // below this, wrapping makes a ribbon of single words

  // W, H: the screen. covered(x, y): true where a panel or bar is drawn.
  constructor(W, H, covered = () => false) {
    this.W = W; this.H = H; this.covered = covered; this.placed = [];
  }

  free(x, yy) {
    return !this.placed.some(p => Math.abs(p[0] - x) < LabelLayout.NEAR_X && Math.abs(p[1] - yy) < LabelLayout.ROW) &&
      yy >= 0 && yy <= this.H && !this.covered(x, yy);
  }
  // the row a name may use, or null (crowded out)
  freeSpot(x, y, nudge = false) {
    for (const yy of nudge ? [y, y + 16, y - 16] : [y]) if (this.free(x, yy)) return yy;
    return null;
  }
  // reserve a point without drawing a label there (the station's name, placed by the page itself)
  reserve(x, y) { this.placed.push([x, y]); }

  // show element e for a point at (x, y); returns 'right', 'wrap', 'left' or 'cut' (for tests)
  fit(e, x, y) {
    const R = LabelLayout.ROW, roomR = this.W - x - 12, roomL = x - 12;
    e.style.left = x + 'px'; e.style.right = ''; e.style.top = y + 'px'; e.style.display = '';
    e.style.maxWidth = ''; e.style.whiteSpace = 'nowrap'; e.style.transform = ''; e.classList.remove('flip');
    const width = e.scrollWidth;
    if (width <= roomR) { this.placed.push([x, y]); return 'right'; }
    // rows below the first, for a block spanning [x0, x1]
    const rowsFree = (rows, x0, x1) => {
      for (let j = 1; j < rows; j++) {
        const yy = y + j * R;
        if (yy > this.H || this.covered(x, yy) || this.placed.some(p => p[0] > x0 - LabelLayout.NEAR_X && p[0] < x1 && Math.abs(p[1] - yy) < R)) return false;
      }
      return true;
    };
    const tryBlock = (room, side) => {
      if (room < LabelLayout.MIN_ROOM && width > room) return false;
      e.style.maxWidth = room + 'px'; e.style.whiteSpace = width > room ? 'normal' : 'nowrap';
      // On the left, the name is anchored by its RIGHT end. Anchored by its left end and pulled back with a
      // transform, the browser sized it to the ~30 px between the point and the screen's edge, and a long
      // name came out as a column of single words (seen in a screenshot, 2026-12-04).
      if (side === 'left') { e.classList.add('flip'); e.style.left = 'auto'; e.style.right = (this.W - x - 5) + 'px'; }
      const rows = Math.max(1, Math.round(e.offsetHeight / R)), x0 = side === 'left' ? x - room : x, x1 = side === 'left' ? x + 6 : x + room;
      if (!rowsFree(rows, x0, x1)) { e.style.maxWidth = ''; e.style.whiteSpace = 'nowrap'; e.classList.remove('flip'); e.style.left = x + 'px'; e.style.right = ''; return false; }
      e.style.transform = side === 'left' ? 'translate(0, -6.5px)' : 'translate(-5px, -6.5px)';
      for (let j = 0; j < rows; j++) this.placed.push([x, y + j * R]);
      return true;
    };
    if (roomR >= LabelLayout.MIN_ROOM && tryBlock(roomR, 'right')) return 'wrap';
    if (roomL > roomR && tryBlock(roomL, 'left')) return 'left';
    this.placed.push([x, y]);
    return 'cut';
  }
}
