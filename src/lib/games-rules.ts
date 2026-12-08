// Rules for the 2-player table games. Pure functions, shared by server and client.

export type GameKind = "xo" | "four" | "dots";

export const GAMES: Record<GameKind, { name: string; blurb: string; cells: number; cols: number; rows: number }> = {
  xo: { name: "XO", blurb: "Classic 3×3 — get three in a line", cells: 9, cols: 3, rows: 3 },
  four: { name: "Four in a Row", blurb: "Drop discs — first to line up four wins", cells: 42, cols: 7, rows: 6 },
  dots: { name: "Dots & Boxes", blurb: "Draw lines — complete boxes to score", cells: 33, cols: 3, rows: 3 },
};

/** 0 = empty, 1 = first player, 2 = second player */
export type Board = number[];

export const emptyBoard = (kind: GameKind): Board => Array(GAMES[kind].cells).fill(0);

/** Returns the new board, or null if the move isn't allowed. For "four", `move` is a column. */
export function applyMove(kind: GameKind, board: Board, mark: 1 | 2, move: number): Board | null {
  const next = [...board];
  if (kind === "xo") {
    if (move < 0 || move > 8 || board[move] !== 0) return null;
    next[move] = mark;
    return next;
  }
  if (kind === "dots") {
    if (move < 0 || move >= 24 || board[move] !== 0) return null;
    next[move] = mark;
    const n = GAMES.dots.cols;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const bi = 24 + r * n + c;
        if (next[bi] !== 0) continue;
        const top = next[r * n + c];
        const bottom = next[(r + 1) * n + c];
        const left = next[12 + r * (n + 1) + c];
        const right = next[12 + r * (n + 1) + (c + 1)];
        if (top && bottom && left && right) next[bi] = mark;
      }
    }
    return next;
  }
  const { cols, rows } = GAMES.four;
  if (move < 0 || move >= cols) return null;
  for (let r = rows - 1; r >= 0; r--) {
    const i = r * cols + move;
    if (board[i] === 0) {
      next[i] = mark;
      return next;
    }
  }
  return null; // column full
}

const XO_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

/** Winner mark + the winning cells, or a draw, or still playing. */
export function outcome(kind: GameKind, board: Board): { winner: 1 | 2 | null; line: number[]; draw: boolean } {
  if (kind === "xo") {
    for (const l of XO_LINES) {
      const m = board[l[0]];
      if (m && board[l[1]] === m && board[l[2]] === m) return { winner: m as 1 | 2, line: l, draw: false };
    }
  } else if (kind === "dots") {
    const boxes = board.slice(24);
    if (boxes.some((b) => b === 0)) return { winner: null, line: [], draw: false };
    const p1 = boxes.filter((b) => b === 1).length;
    const p2 = boxes.filter((b) => b === 2).length;
    return { winner: p1 > p2 ? 1 : p2 > p1 ? 2 : null, line: [], draw: p1 === p2 };
  } else {
    const { cols, rows } = GAMES.four;
    const at = (r: number, c: number) => (r >= 0 && r < rows && c >= 0 && c < cols ? board[r * cols + c] : -1);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const m = at(r, c);
        if (!m) continue;
        for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
          const cells = [0, 1, 2, 3].map((k) => [r + dr * k, c + dc * k]);
          if (cells.every(([rr, cc]) => at(rr, cc) === m)) {
            return { winner: m as 1 | 2, line: cells.map(([rr, cc]) => rr * cols + cc), draw: false };
          }
        }
      }
    }
  }
  return { winner: null, line: [], draw: board.every((v) => v !== 0) };
}

/** True if this move earned an extra turn (e.g. completing a box in Dots & Boxes). */
export function keepsTurn(kind: GameKind, prev: Board, next: Board): boolean {
  if (kind !== "dots") return false;
  return next.slice(24).filter(Boolean).length > prev.slice(24).filter(Boolean).length;
}
