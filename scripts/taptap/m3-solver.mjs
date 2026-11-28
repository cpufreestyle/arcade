/**
 * 从 match3 的 DOM 读出色盘，算出一个「交换后能成三」的合法走法。
 *
 * 为什么要算而不是乱点：商店截图需要看到真实消除与得分，
 * 而 8x8 随机点相邻对命中可行解的概率很低（实测点 40 对全无效）。
 * 糖果颜色本来就写在 DOM 上（.candy-red / data-row / data-col），
 * 所以不用碰游戏内部实例也能拿到盘面——它是玩家可见信息，不算作弊。
 *
 * 用法：在页面里调用 window.__m3find() 返回 {a:{row,col}, b:{row,col}} 或 null
 */
export const M3_SOLVER = `
window.__m3find = () => {
  const N = 8;
  const g = Array.from({length: N}, () => new Array(N).fill(null));
  document.querySelectorAll('.candy').forEach(e => {
    const r = +e.dataset.row, c = +e.dataset.col;
    const m = [...e.classList].find(x => x.startsWith('candy-') && x !== 'candy');
    if (!isNaN(r) && !isNaN(c) && m) g[r][c] = m;
  });
  const hasRun = (b) => {
    for (let r = 0; r < N; r++) {
      let run = 1;
      for (let c = 1; c < N; c++) {
        if (b[r][c] && b[r][c] === b[r][c-1]) { if (++run >= 3) return true; }
        else run = 1;
      }
    }
    for (let c = 0; c < N; c++) {
      let run = 1;
      for (let r = 1; r < N; r++) {
        if (b[r][c] && b[r][c] === b[r-1][c]) { if (++run >= 3) return true; }
        else run = 1;
      }
    }
    return false;
  };
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    for (const [dr, dc] of [[0,1],[1,0]]) {
      const nr = r + dr, nc = c + dc;
      if (nr >= N || nc >= N || !g[r][c] || !g[nr][nc]) continue;
      const b = g.map(row => row.slice());
      const t = b[r][c]; b[r][c] = b[nr][nc]; b[nr][nc] = t;
      if (hasRun(b)) return { a: { row: r, col: c }, b: { row: nr, col: nc }, color: g[r][c] };
    }
  }
  return null;
};
window.__m3point = (row, col) => {
  const e = document.querySelector('.candy[data-row="' + row + '"][data-col="' + col + '"]');
  if (!e) return null;
  const r = e.getBoundingClientRect();
  return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
};
`;
