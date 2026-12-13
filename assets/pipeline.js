// Five-stage pipeline illustration. Hazard rules follow docs/architecture.md in rv32i-core:
// forwarding off = interlock until the producer reaches WB (WB-to-ID bypass);
// forwarding on = EX/MEM and MEM/WB forwarding, one stall for load-use;
// taken branches resolve in EX and clear IF/ID and ID/EX (2 bubbles).
(() => {
  const PROG = [
    { asm: 'lw   x5, 0(x10)',   dst: 5, src: [10], load: true },
    { asm: 'add  x6, x5, x7',   dst: 6, src: [5, 7] },
    { asm: 'addi x8, x6, 4',    dst: 8, src: [6] },
    { asm: 'bne  x8, x0, done', dst: 0, src: [8, 0], branch: true, target: 6 },
    { asm: 'sw   x6, 8(x10)',   dst: 0, src: [6, 10] },
    { asm: 'addi x9, x9, 1',    dst: 9, src: [9] },
    { asm: 'done: or x11, x6, x8', dst: 11, src: [6, 8] },
  ];
  const STAGES = ['IF', 'ID', 'EX', 'MEM', 'WB'];
  const short = i => PROG[i].asm.replace('done: ', '').split(/\s+/)[0];

  function simulate(fwd) {
    let pc = 0;
    const fetch = () => (pc < PROG.length ? { i: pc++ } : null);
    let S = { IF: fetch(), ID: null, EX: null, MEM: null, WB: null };
    const cycles = [];
    let stalls = 0;
    const killed = new Set();
    for (let c = 1; c < 80; c++) {
      const ex = S.EX && S.EX.i != null ? PROG[S.EX.i] : null;
      const redirect = !!(ex && ex.branch);
      let stall = false, reason = null, producer = null;
      if (S.ID && !redirect) {
        const srcs = PROG[S.ID.i].src.filter(r => r);
        const writes = st => st && st.i != null && PROG[st.i].dst && srcs.includes(PROG[st.i].dst);
        if (fwd) {
          if (writes(S.EX) && PROG[S.EX.i].load) { stall = true; reason = 'loaduse'; producer = S.EX.i; }
        } else if (writes(S.EX) || writes(S.MEM)) {
          stall = true; reason = 'raw'; producer = writes(S.EX) ? S.EX.i : S.MEM.i;
        }
      }
      const snap = {};
      STAGES.forEach(s => {
        const e = S[s];
        snap[s] = e ? { ...e } : null;
        if (e && e.i != null) {
          if (stall && (s === 'IF' || s === 'ID')) snap[s].stall = true;
          if (redirect && (s === 'IF' || s === 'ID')) { snap[s].kill = true; killed.add(e.i); }
        }
      });
      // forwarding sources for the instruction in EX
      let fwdNote = null;
      if (fwd && S.EX && S.EX.i != null) {
        const need = PROG[S.EX.i].src.filter(r => r);
        const from = [];
        if (S.MEM && S.MEM.i != null && need.includes(PROG[S.MEM.i].dst) && PROG[S.MEM.i].dst) from.push(['EX/MEM', S.MEM.i]);
        if (S.WB && S.WB.i != null && need.includes(PROG[S.WB.i].dst) && PROG[S.WB.i].dst && !(from[0] && PROG[from[0][1]].dst === PROG[S.WB.i].dst)) from.push(['MEM/WB', S.WB.i]);
        if (from.length) fwdNote = from;
      }
      cycles.push({ c, snap, stall, reason, producer, redirect, fwdNote });
      if (stall) stalls++;
      const empty = !STAGES.some(s => S[s] && S[s].i != null) && pc >= PROG.length;
      if (empty) { cycles.pop(); break; }
      const next = { WB: S.MEM, MEM: S.EX };
      if (redirect) {
        next.EX = { bubble: true }; next.ID = null; pc = ex.target; next.IF = fetch();
      } else if (stall) {
        next.EX = { bubble: true }; next.ID = S.ID; next.IF = S.IF;
      } else {
        next.EX = S.ID; next.ID = S.IF; next.IF = fetch();
      }
      S = next;
    }
    return { cycles, stalls, killed };
  }

  function note(cy, fwd) {
    if (!cy) return 'Press play or step through the program one clock at a time.';
    const n = [];
    if (cy.redirect) n.push(`<b>${short(cy.snap.EX.i)}</b> is taken in EX. The two younger instructions in IF and ID are flushed and fetch jumps to <b>done</b>.`);
    if (cy.stall && cy.reason === 'loaduse') n.push(`Load-use: <b>${short(cy.snap.ID.i)}</b> needs x${PROG[cy.producer].dst} from <b>lw</b>, which is still in EX. Decode holds one cycle.`);
    if (cy.stall && cy.reason === 'raw') n.push(`Interlock: <b>${short(cy.snap.ID.i)}</b> waits in ID until <b>${short(cy.producer)}</b> reaches WB and writes x${PROG[cy.producer].dst}.`);
    if (cy.fwdNote) n.push('Forwarding into EX from ' + cy.fwdNote.map(([p, i]) => `${p} (<b>${short(i)}</b>)`).join(' and ') + '.');
    if (!n.length) {
      const wb = cy.snap.WB && cy.snap.WB.i != null ? cy.snap.WB.i : null;
      n.push(wb != null ? `<b>${short(wb)}</b> writes back.` : fwd ? 'Pipeline filling.' : 'Pipeline filling.');
    }
    return n.join(' ');
  }

  function mount(root) {
    const compact = root.hasAttribute('data-compact');
    root.innerHTML = `
      <div class="pipe-top">
        <div class="pipe-ctrl">
          <button type="button" data-act="play">▶ Play</button>
          <button type="button" data-act="step">Step</button>
          <button type="button" data-act="reset">Reset</button>
        </div>
        <label class="switch"><input type="checkbox" checked data-act="fwd"> Forwarding</label>
      </div>
      <div class="stages">${STAGES.map(s => `<div data-s="${s}"><small>${s}</small><span>·</span></div>`).join('')}</div>
      <div class="pipe-grid"><table><thead></thead><tbody></tbody></table></div>
      <div class="pipe-note" aria-live="polite"></div>
      <div class="pipe-foot"><span>Cycle <b data-o="cyc">0</b>/<b data-o="tot">0</b></span><span>Stall cycles <b data-o="st">0</b></span><span>Flushed <b data-o="fl">0</b></span>${compact ? '' : '<span>Same program, forwarding on vs off: <b data-o="cmp"></b></span>'}</div>`;
    const $ = q => root.querySelector(q);
    const play = $('[data-act=play]');
    const fwdBox = $('[data-act=fwd]');
    let sim, cur = 0, timer = null, cells = [];

    function build() {
      sim = simulate(fwdBox.checked);
      const N = sim.cycles.length;
      $('thead').innerHTML = '<tr><th></th>' + sim.cycles.map(c => `<th>${c.c}</th>`).join('') + '</tr>';
      cells = PROG.map(() => []);
      const rows = PROG.map((p, i) => {
        const tds = sim.cycles.map((cy, k) => {
          const s = STAGES.find(st => cy.snap[st] && cy.snap[st].i === i);
          if (!s) return '<td class="c" data-k="' + k + '"></td>';
          const e = cy.snap[s];
          const cls = ['c', s, e.stall ? 'st' : '', e.kill ? 'x' : ''].join(' ');
          return `<td class="${cls}" data-k="${k}">${e.kill ? '✕' : s}</td>`;
        }).join('');
        return `<tr><td class="asm${sim.killed.has(i) ? ' dead-later' : ''}">${p.asm}</td>${tds}</tr>`;
      });
      $('tbody').innerHTML = rows.join('');
      cells = [...root.querySelectorAll('td.c')];
      $('[data-o=tot]').textContent = N;
      const cmp = $('[data-o=cmp]');
      if (cmp) {
        const on = simulate(true).cycles.length, off = simulate(false).cycles.length;
        cmp.textContent = `${on} vs ${off} cycles`;
      }
      render();
    }

    function render() {
      cells.forEach(td => {
        const k = +td.dataset.k;
        td.classList.toggle('hide', k >= cur);
        td.classList.toggle('now', k === cur - 1 && td.textContent !== '');
      });
      root.querySelectorAll('td.asm').forEach((td, i) => td.classList.toggle('dead', sim.killed.has(i) && cur > 0 && sim.cycles.slice(0, cur).some(cy => STAGES.some(s => cy.snap[s] && cy.snap[s].i === i && cy.snap[s].kill))));
      const cy = cur ? sim.cycles[cur - 1] : null;
      STAGES.forEach(s => {
        const box = root.querySelector(`.stages [data-s=${s}]`);
        const e = cy && cy.snap[s];
        box.className = !e ? '' : e.bubble ? 'bub' : e.kill ? 'kill' : e.stall ? 'stall' : 'busy';
        box.querySelector('span').textContent = !e ? '·' : e.bubble ? 'bubble' : short(e.i);
      });
      const seen = sim.cycles.slice(0, cur);
      $('[data-o=cyc]').textContent = cur;
      $('[data-o=st]').textContent = seen.filter(c => c.stall).length;
      $('[data-o=fl]').textContent = seen.reduce((n, c) => n + (c.redirect ? STAGES.filter(s => c.snap[s] && c.snap[s].kill).length : 0), 0);
      root.querySelector('.pipe-note').innerHTML = note(cy, fwdBox.checked);
      const now = root.querySelector('td.now');
      if (now && timer) {
        const g = root.querySelector('.pipe-grid');
        const x = now.offsetLeft - g.clientWidth * .6;
        if (x > g.scrollLeft) g.scrollLeft = x;
      }
    }

    function step() {
      if (cur >= sim.cycles.length) { stop(); return; }
      cur++; render();
      if (cur >= sim.cycles.length) stop();
    }
    function stop() { clearInterval(timer); timer = null; play.textContent = cur >= sim.cycles.length ? '↻ Replay' : '▶ Play'; }
    function start() {
      if (cur >= sim.cycles.length) { cur = 0; root.querySelector('.pipe-grid').scrollLeft = 0; render(); }
      timer = setInterval(step, 650); play.textContent = '❚❚ Pause';
    }
    play.addEventListener('click', () => (timer ? stop() : start()));
    $('[data-act=step]').addEventListener('click', () => { stop(); step(); });
    $('[data-act=reset]').addEventListener('click', () => { stop(); cur = 0; root.querySelector('.pipe-grid').scrollLeft = 0; render(); play.textContent = '▶ Play'; });
    fwdBox.addEventListener('change', () => { const was = !!timer; stop(); cur = 0; build(); root.querySelector('.pipe-grid').scrollLeft = 0; if (was) start(); });
    build();

    // autoplay once when first scrolled into view (unless reduced motion)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => {
        if (es[0].isIntersecting) { io.disconnect(); setTimeout(() => { if (!timer && cur === 0) start(); }, 500); }
      }, { threshold: .5 });
      io.observe(root);
    }
  }
  document.querySelectorAll('[data-pipeline]').forEach(mount);
})();
