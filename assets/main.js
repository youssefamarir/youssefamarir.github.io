(() => {
  const root = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const toggle = document.querySelector('.motion-toggle');
  let paused = reduced.matches;
  let visible = !document.hidden;
  let boardVisible = true;
  let frame = 0;
  let elapsed = 0;
  let last = 0;
  let scrollPending = false;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, down: false, start: 0, angle: 0 };
  const pcb = document.querySelector('canvas#pcb');
  const circuit = document.getElementById('circuit-background');
  const boardCtx = pcb ? pcb.getContext('2d') : null;
  const circuitCtx = circuit ? circuit.getContext('2d') : null;
  const art = document.querySelector('.hero-art');
  const progress = document.querySelector('.page-progress');
  const dimensions = { w: 0, h: 0, bw: 0, bh: 0, ratio: 1 };
  let routes = [];
  let faces = [];
  let lastBackground = -100;

  const yrEl = document.getElementById('yr'); if (yrEl) yrEl.textContent = new Date().getFullYear();

  if ('IntersectionObserver' in window) {
    root.classList.add('js');
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: .08 });
    document.querySelectorAll('.section-head, .card, .skill-group, .contact-inner, .stat, .tl, .reveal-me, .fig, .kpis > div, .two > *, .table-wrap').forEach((element, index) => {
      element.classList.add('reveal');
      element.style.setProperty('--delay', element.matches('.card, .stat, .skill-group, .kpis > div') ? `${index % 4 * 80}ms` : '0ms');
      observer.observe(element);
    });
    const boardObserver = new IntersectionObserver(entries => {
      boardVisible = entries[0].isIntersecting;
      schedule();
    }, { rootMargin: '50px' });
    if (art) boardObserver.observe(art);
  }

  function updateScroll() {
    const total = root.scrollHeight - window.innerHeight;
    progress.style.transform = `scaleX(${total > 0 ? window.scrollY / total : 0})`;
    const marker = window.scrollY + window.innerHeight * .38;
    let active = '';
    document.querySelectorAll('section[id]').forEach(section => {
      if (section.offsetTop <= marker) active = section.id;
    });
    document.querySelectorAll('.nav ul a').forEach(link => {
      const current = link.hash === `#${active}`;
      link.classList.toggle('active', current);
      if (current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    scrollPending = false;
  }

  window.addEventListener('scroll', () => {
    if (!scrollPending) {
      scrollPending = true;
      requestAnimationFrame(updateScroll);
    }
  }, { passive: true });

  document.querySelectorAll('.card, .skill-group').forEach(card => {
    card.addEventListener('pointermove', event => {
      if (paused || event.pointerType !== 'mouse') return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
      card.style.setProperty('--my', `${event.clientY - rect.top}px`);
    }, { passive: true });
  });

  function random(seed) {
    let value = seed;
    return () => {
      value = (value * 1664525 + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  function resize() {
    dimensions.w = window.innerWidth;
    dimensions.h = window.innerHeight;
    const rect = art ? art.getBoundingClientRect() : { width: 0, height: 0 };
    dimensions.bw = rect.width;
    dimensions.bh = rect.height;
    dimensions.ratio = Math.min(window.devicePixelRatio || 1, 2);
    dimensions.boardRatio = Math.min(window.devicePixelRatio || 1, 3);
    [[circuit, dimensions.w, dimensions.h, dimensions.ratio], [pcb, dimensions.bw, dimensions.bh, dimensions.boardRatio]].forEach(([canvas, w, h, r]) => {
      if (!canvas) return;
      canvas.width = Math.round(w * r);
      canvas.height = Math.round(h * r);
    });
    const rng = random(127);
    const grid = 34;
    routes = Array.from({ length: dimensions.w < 720 ? 12 : 22 }, (_, index) => {
      let x = Math.round(rng() * dimensions.w / grid) * grid;
      let y = Math.round(rng() * dimensions.h / grid) * grid;
      const points = [[x, y]];
      let length = 0;
      for (let i = 0; i < 3 + index % 3; i++) {
        const step = (1 + Math.floor(rng() * 4)) * grid;
        if (i % 2) x += (rng() > .5 ? 1 : -1) * step;
        else y += (rng() > .5 ? 1 : -1) * step;
        points.push([x, y]);
        length += step;
      }
      return { points, length, offset: rng() * 1000, speed: 10 + rng() * 12 };
    });
    drawBackground(elapsed);
    if (boardCtx) drawBoard(elapsed);
    updateScroll();
  }

  function drawBackground(time) {
    const ctx = circuitCtx;
    if (!ctx) return;
    const { w, h, ratio } = dimensions;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = .7;
    routes.forEach((route, index) => {
      ctx.strokeStyle = index % 4 === 0 ? '#91624445' : '#607b6936';
      ctx.beginPath();
      route.points.forEach((point, i) => { if (!i) ctx.moveTo(...point); else ctx.lineTo(...point); });
      ctx.stroke();
      const tail = route.points[route.points.length - 1];
      ctx.beginPath();
      ctx.arc(tail[0], tail[1], 2.5, 0, Math.PI * 2);
      ctx.stroke();
      let distance = (time * route.speed + route.offset) % route.length;
      for (let i = 1; i < route.points.length; i++) {
        const a = route.points[i - 1];
        const b = route.points[i];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (distance <= length) {
          const amount = distance / length;
          const x = a[0] + (b[0] - a[0]) * amount;
          const y = a[1] + (b[1] - a[1]) * amount;
          const glow = ctx.createRadialGradient(x, y, 0, x, y, 15);
          glow.addColorStop(0, '#ff863e25');
          glow.addColorStop(1, '#ff863e00');
          ctx.fillStyle = glow;
          ctx.fillRect(x - 15, y - 15, 30, 30);
          ctx.fillStyle = '#e496624e';
          ctx.beginPath();
          ctx.arc(x, y, 1.3, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        distance -= length;
      }
    });
  }

  let rotation;
  function project(point) {
    let [x, y, z] = point;
    const [cx, sx, cy, sy, cz, sz, scale] = rotation;
    const y1 = y * cx - z * sx;
    const z1 = y * sx + z * cx;
    const x2 = x * cy + z1 * sy;
    const z2 = -x * sy + z1 * cy;
    const x3 = x2 * cz - y1 * sz;
    const y3 = x2 * sz + y1 * cz;
    const perspective = 720 / (720 - z2);
    return [dimensions.bw / 2 + x3 * scale * perspective, dimensions.bh * .47 + y3 * scale * perspective, z2];
  }

  function polygon(points, fill, stroke = null, width = .7) {
    const vertices = points.map(project);
    faces.push({ kind: 'poly', vertices, depth: vertices.reduce((sum, point) => sum + point[2], 0) / vertices.length, fill, stroke, width });
  }

  function path(points, stroke, width = .8, glow = false) {
    const vertices = points.map(project);
    faces.push({ kind: 'line', vertices, depth: vertices.reduce((sum, point) => sum + point[2], 0) / vertices.length + .01, stroke, width, glow });
  }

  function box(x, y, w, h, z, depth, top, side) {
    const a = [x, y, z], b = [x + w, y, z], c = [x + w, y + h, z], d = [x, y + h, z];
    const aa = [x, y, z + depth], bb = [x + w, y, z + depth], cc = [x + w, y + h, z + depth], dd = [x, y + h, z + depth];
    polygon([a, d, c, b], side);
    polygon([a, b, bb, aa], side);
    polygon([b, c, cc, bb], side);
    polygon([c, d, dd, cc], side);
    polygon([d, a, aa, dd], side);
    polygon([aa, bb, cc, dd], top, '#ffffff0b', .5);
  }

  function circle(x, y, r, z, fill, stroke = null, width = .7) {
    polygon(Array.from({ length: 20 }, (_, i) => [x + Math.cos(i / 20 * Math.PI * 2) * r, y + Math.sin(i / 20 * Math.PI * 2) * r, z]), fill, stroke, width);
  }

  function label(text, x, y, z, size, color, reverse = false) {
    const center = project([x, y, z]);
    const right = project([x + (reverse ? -10 : 10), y, z]);
    const down = project([x, y + 10, z]);
    faces.push({ kind: 'text', depth: center[2] + .03, center, right, down, text, size, color });
  }

  function drawBoard(time) {
    const ctx = boardCtx;
    if (!ctx || !dimensions.bw) return;
    const rx = .52 + Math.sin(time * .2) * .10 + pointer.y * .09;
    const ry = -.35 + time * .175 + pointer.x * .14 + pointer.angle;
    const rz = -.26 + Math.sin(time * .16) * .065;
    const scale = Math.min(dimensions.bw / 330, dimensions.bh / 360);
    rotation = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz), scale];
    ctx.setTransform(dimensions.boardRatio, 0, 0, dimensions.boardRatio, 0, 0);
    ctx.clearRect(0, 0, dimensions.bw, dimensions.bh);
    ctx.save();
    ctx.translate(dimensions.bw / 2, dimensions.bh * .71);
    ctx.scale(1, .2);
    const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, dimensions.bw * .35);
    shadow.addColorStop(0, '#00000099');
    shadow.addColorStop(1, '#00000000');
    ctx.fillStyle = shadow;
    ctx.fillRect(-dimensions.bw / 2, -dimensions.bw / 2, dimensions.bw, dimensions.bw);
    ctx.restore();
    faces = [];
    const outline = [[-130,-94], [130,-94], [137,-87], [137,87], [130,94], [-130,94], [-137,87], [-137,-87]];
    polygon(outline.map(([x,y]) => [x,y,3]), '#173d34', '#688e633d');
    polygon(outline.map(([x,y]) => [x,y,-3]), '#112b25', '#688e6328');
    outline.forEach(([x,y], i) => {
      const next = outline[(i+1) % outline.length];
      polygon([[x,y,-3], [...next,-3], [...next,3], [x,y,3]], i % 2 ? '#1a2e25' : '#284330');
    });
    const baseCount = faces.length;
    const frontVisible = Math.cos(rx) * Math.cos(ry) > 0;
    if (frontVisible) {
      for (let i = 0; i < 11; i++) {
        const y = -63 + i * 12;
        const bend = -57 - i * 2;
        const route = [[-119,y,3.3], [bend,y,3.3], [bend+18,y+(i<5 ? 15 : -15),3.3], [-32,y+(i<5 ? 15 : -15),3.3]];
        path(route, '#82a56855', .8);
        path([[33,y,3.3], [67,y,3.3], [83,y+(i<5?-16:16),3.3], [119,y+(i<5?-16:16),3.3]], '#82a56855', .8);
        circle(bend,y,1.6,3.4,'#b6ad69');
        if (i % 3 === 1) {
          const amount = (time * .3 + i * .19) % 1;
          const x = -119 + amount * 80;
          path([[x-4,y,3.5],[x+2,y,3.5]],'#ffc487',1.4,true);
        }
      }
      path([[-126,-82,3.3],[-55,-82,3.3],[-42,-69,3.3],[-42,63,3.3],[-31,75,3.3],[99,75,3.3]], '#b79d5355', 1);
      path([[107,-81,3.3],[73,-81,3.3],[60,-68,3.3],[60,59,3.3],[102,59,3.3]], '#b79d5355', 1);
      [[-126,-83],[126,-83],[-126,83],[126,83]].forEach(([x,y]) => {
        circle(x,y,5.5,3.4,'#b7a46b');
        circle(x,y,3.2,3.5,'#080e0d');
      });
      box(-31,-31,62,62,4,9,'#20282b','#0d1215');
      box(-28,-28,56,56,13,1,'#2a3336','#121a1c');
      circle(-22,-22,1.5,14.1,'#9ea39a');
      label('FPGA',1,-3,14.3,9,'#e1ded0');
      label('RTL + C',1,9,14.3,4.3,'#a4aaa3');
      for (let i=0;i<8;i++) {
        const p = -23+i*6.6;
        box(p,-40,3.3,9,4.3,1.8,'#b4b79b','#565c4b');
        box(p,31,3.3,9,4.3,1.8,'#b4b79b','#565c4b');
        box(-40,p,9,3.3,4.3,1.8,'#b4b79b','#565c4b');
        box(31,p,9,3.3,4.3,1.8,'#b4b79b','#565c4b');
      }
      box(-100,-65,43,42,4,9,'#929c97','#424d4b');
      box(-98,-63,39,38,13,1,'#a3ada7','#59615c');
      label('RF',-78,-46,14.2,6,'#46534c');
      label('2.4 GHz',-78,-36,14.2,3.5,'#46534c');
      box(-99,25,32,24,4,7,'#242c2c','#0e1514');
      for(let i=0;i<4;i++) {
        box(-104,28+i*5,5,2,4,2,'#b8baa2','#6a705a');
        box(-67,28+i*5,5,2,4,2,'#b8baa2','#6a705a');
      }
      label('FLASH',-83,38,11.3,4,'#b5bcb1');
      box(73,-59,31,24,4,8,'#323a37','#151d18');
      box(77,-55,23,16,12,1,'#526055','#293c2a');
      for (let i=0;i<3;i++) {
        box(73,-18+i*17,14,6,4,3,'#c0b898','#757660');
        box(75,-18+i*17,10,6,7,1,'#4d5148','#30382e');
      }
      box(91,27,13,12,4,6,'#a3a79a','#444f41');
      circle(97.5,33,4,10.2,'#677063');
      for(let i=0;i<12;i++) {
        const x = -100+i*18;
        box(x,-84,11,10,3.5,8,'#202c25','#0b1712');
        box(x+3,-81,4,4,11.5,4,'#d3ae65','#82672f');
        box(x,74,11,10,3.5,8,'#202c25','#0b1712');
        box(x+3,77,4,4,11.5,4,'#d3ae65','#82672f');
      }
      box(-15,74,30,24,4,10,'#b2bcb7','#59655e');
      polygon([[-12,98,6],[12,98,6],[12,98,11],[-12,98,11]],'#111b19','#758478');
      box(-11,96,22,2,6,1,'#c6a96e','#746342');
      box(48,49,10,6,4,3,'#234b31','#132b1c');
      circle(53,52,2,7.2,Math.sin(time*3)>.2?'#a2f9ad':'#3c8957');
      box(-56,50,10,6,4,3,'#784322','#3c271b');
      circle(-51,53,2,7.2,Math.sin(time*2.2)>.3?'#ffb166':'#9f5731');
      label('YOUSSEF',0,-60,3.8,7,'#cfdbbf');
      label('FPGA + EMBEDDED',0,61,3.8,4.6,'#a2b697');
      label('REV. 02',100,52,3.8,3.7,'#a2b697');
      label('3V3',-118,65,3.8,3.8,'#a2b697');
    } else {
      for (let i=0;i<10;i++) {
        const y=-66+i*14;
        path([[-117,y,-3.3],[-69,y,-3.3],[-48,y+13,-3.3],[43,y+13,-3.3],[58,y,-3.3],[116,y,-3.3]],'#82a56844',.8);
        circle(-48,y+13,1.7,-3.4,'#9c9b61');
        circle(58,y,1.7,-3.4,'#9c9b61');
      }
      label('DESIGNED TO BUILD',0,-10,-3.7,7,'#a9bea1',true);
      label('HARDWARE + FIRMWARE',0,7,-3.7,4.7,'#849c7c',true);
      [[-126,-83],[126,-83],[-126,83],[126,83]].forEach(([x,y])=>{
        circle(x,y,5.5,-3.4,'#ae9b63');
        circle(x,y,3.2,-3.5,'#080e0d');
      });
      for(let i=0;i<12;i++) {
        circle(-96+i*18,-79,2.6,-3.4,'#ae9b63');
        circle(-96+i*18,79,2.6,-3.4,'#ae9b63');
      }
    }
    faces.forEach((face,index) => { face.layer = index < baseCount ? 0 : 1; });
    faces.sort((a,b) => a.layer-b.layer || a.depth-b.depth);
    faces.forEach(face => {
      ctx.save();
      if(face.kind==='text') {
        const { center: c, right: r, down: d }=face;
        ctx.transform((r[0]-c[0])/10,(r[1]-c[1])/10,(d[0]-c[0])/10,(d[1]-c[1])/10,c[0],c[1]);
        ctx.font=`500 ${face.size}px monospace`;
        ctx.textAlign='center';
        ctx.textBaseline='middle';
        ctx.fillStyle=face.color;
        ctx.fillText(face.text,0,0);
      } else {
        ctx.beginPath();
        face.vertices.forEach(([x,y],i)=>{if(!i)ctx.moveTo(x,y);else ctx.lineTo(x,y)});
        if(face.kind==='poly')ctx.closePath();
        if(face.fill){ctx.fillStyle=face.fill;ctx.fill()}
        if(face.stroke){
          ctx.strokeStyle=face.stroke;
          ctx.lineWidth=face.width;
          ctx.lineJoin='round';
          if(face.glow){ctx.shadowBlur=8;ctx.shadowColor='#ffab66'}
          ctx.stroke();
        }
      }
      ctx.restore();
    });
  }

  function schedule() {
    if (!frame && !paused && visible && circuitCtx) frame = requestAnimationFrame(animate);
  }

  function animate(now) {
    frame = 0;
    if (paused || !visible) { last = 0; return; }
    const delta = last ? Math.min((now-last)/1000,.05) : 0;
    last = now;
    elapsed += delta;
    pointer.x += (pointer.tx-pointer.x)*.06;
    pointer.y += (pointer.ty-pointer.y)*.06;
    if (boardVisible && boardCtx) drawBoard(elapsed);
    if (elapsed-lastBackground>1/24) {
      drawBackground(elapsed);
      lastBackground=elapsed;
    }
    schedule();
  }

  function setPaused(value) {
    paused = value;
    document.dispatchEvent(new CustomEvent('motion', { detail: paused }));
    root.classList.toggle('motion-paused',paused);
    toggle.setAttribute('aria-pressed',String(paused));
    toggle.setAttribute('aria-label',paused?'Play animations':'Pause animations');
    toggle.title=paused?'Play animations':'Pause animations';
    if(paused){cancelAnimationFrame(frame);frame=0;last=0}
    else schedule();
  }

  if (circuitCtx) {
    toggle.hidden=false;
    toggle.addEventListener('click',()=>setPaused(!paused));
    reduced.addEventListener('change',event=>setPaused(event.matches));
    document.addEventListener('visibilitychange',()=>{
      visible=!document.hidden;
      if(!visible){cancelAnimationFrame(frame);frame=0;last=0}
      else schedule();
    });
    if (pcb) {
    pcb.addEventListener('pointermove',event=>{
      if(paused)return;
      if(event.pointerType!=='mouse'&&!pointer.down)return;
      const rect=pcb.getBoundingClientRect();
      pointer.tx=(event.clientX-rect.left)/rect.width-.5;
      pointer.ty=(event.clientY-rect.top)/rect.height-.5;
      if(pointer.down){pointer.angle+=(event.clientX-pointer.start)*.008;pointer.start=event.clientX}
    },{passive:true});
    pcb.addEventListener('pointerdown',event=>{
      if(paused)return;
      pointer.down=true;pointer.start=event.clientX;pcb.setPointerCapture(event.pointerId);
    });
    const release=()=>{pointer.down=false;pointer.tx=0;pointer.ty=0};
    pcb.addEventListener('pointerup',release);
    pcb.addEventListener('pointercancel',release);
    pcb.addEventListener('pointerleave',()=>{if(!pointer.down)release()});
    }
    let resizeFrame;
    window.addEventListener('resize',()=>{
      cancelAnimationFrame(resizeFrame);
      resizeFrame=requestAnimationFrame(resize);
    },{passive:true});
    resize();
    setPaused(paused);
  }
  updateScroll();
})();

(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const onView = (el, fn, threshold = .35) => {
    if (!('IntersectionObserver' in window)) return fn();
    const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { io.disconnect(); fn(); } }, { threshold });
    io.observe(el);
  };

  // Hero: rotating, decoding words
  const rot = document.querySelector('.rot[data-words]');
  if (rot) {
    const words = JSON.parse(rot.dataset.words);
    const glyphs = '01ABCDEF<>/#';
    let w = 0, motionPaused = false;
    document.addEventListener('motion', e => { motionPaused = e.detail; });
    const decode = target => new Promise(done => {
      const from = rot.textContent, len = Math.max(from.length, target.length);
      let f = 0; const frames = 18;
      const tick = () => {
        f++;
        let out = '';
        for (let i = 0; i < len; i++) {
          const settle = (i / len) * frames * .7 + frames * .3;
          out += f >= settle ? (target[i] || '') : (target[i] === ' ' ? ' ' : glyphs[(Math.random() * glyphs.length) | 0]);
        }
        rot.textContent = out;
        if (f < frames) requestAnimationFrame(tick); else { rot.textContent = target; done(); }
      };
      tick();
    });
    if (!reduced) setInterval(() => { if (!motionPaused && !document.hidden) { w = (w + 1) % words.length; decode(words[w]); } }, 3200);
  }

  // Count-up numbers
  document.querySelectorAll('[data-count]').forEach(el => {
    const end = parseFloat(el.dataset.count), dec = +(el.dataset.dec || 0);
    const fmt = v => v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    if (reduced) { el.textContent = fmt(end); return; }
    el.textContent = fmt(0);
    onView(el, () => {
      const t0 = performance.now(), dur = 1500;
      const tick = now => {
        const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 4);
        el.textContent = fmt(end * e);
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, .6);
  });

  // Project filters
  const filterBar = document.querySelector('.filters');
  if (filterBar) {
    const cards = [...document.querySelectorAll('.projects-grid .card')];
    filterBar.querySelectorAll('button').forEach(b => {
      const f = b.dataset.f;
      const n = f === 'all' ? cards.length : cards.filter(c => c.dataset.cat.split(' ').includes(f)).length;
      b.insertAdjacentHTML('beforeend', `<span class="count">${n}</span>`);
      b.addEventListener('click', () => {
        filterBar.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        const show = c => f === 'all' || c.dataset.cat.split(' ').includes(f);
        cards.forEach(c => c.classList.add('out'));
        setTimeout(() => {
          cards.forEach(c => { c.hidden = !show(c); c.classList.add('in'); });
          requestAnimationFrame(() => requestAnimationFrame(() => cards.forEach((c, i) => { if (!c.hidden) { c.style.transitionDelay = `${(i % 4) * 50}ms`; c.classList.remove('out'); } })));
          setTimeout(() => cards.forEach(c => (c.style.transitionDelay = '')), 700);
        }, reduced ? 0 : 280);
      });
    });
  }

  // Expandable details
  document.querySelectorAll('[data-more]').forEach(btn => {
    const panel = document.getElementById(btn.getAttribute('aria-controls'));
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      panel.classList.toggle('open', open);
      btn.querySelector('.lbl').textContent = open ? 'Less' : 'Details';
    });
  });

  // Mutant scoreboard
  document.querySelectorAll('[data-mutants]').forEach(box => {
    const cells = [...box.querySelectorAll('i')];
    const out = box.querySelector('[data-caught]');
    const total = cells.length;
    const finish = () => { cells.forEach(c => { c.classList.add('hit'); c.textContent = '✕'; }); out.textContent = total; };
    if (reduced) return finish();
    onView(box, () => {
      cells.forEach((c, i) => setTimeout(() => { c.classList.add('hit'); c.textContent = '✕'; out.textContent = i + 1; }, 250 + i * 110));
    }, .5);
  });

  // Ultrasonic range finder: HC-SR04 echo timed in 10 us ticks, 343 m/s
  document.querySelectorAll('[data-ranger]').forEach(box => {
    const input = box.querySelector('input'), lcd = box.querySelector('.lcd');
    const wall = box.querySelector('[data-wall]'), pulse = box.querySelector('[data-pulse]'), waves = box.querySelectorAll('[data-wave]');
    const o = k => box.querySelector(`[data-o=${k}]`);
    const update = () => {
      const d = +input.value;                 // true distance, mm
      const us = d * 2 / 0.343;              // round-trip echo, microseconds
      const ticks = Math.floor(us / 10);
      const mm = ticks * 10 * 0.343 / 2;
      const inch = mm / 25.4;
      const x = 70 + (d / 4000) * 420;
      wall.setAttribute('x', x);
      reach = x - 66;
      pulse.setAttribute('width', Math.max(2, us / 23500 * 420));
      lcd.textContent = `Junior Design   \n${Math.round(mm)}mm ${inch.toFixed(1)}in`.padEnd(16);
      o('us').textContent = Math.round(us).toLocaleString() + ' µs';
      o('ticks').textContent = ticks.toLocaleString();
      o('mm').textContent = mm.toFixed(1) + ' mm';
    };
    let reach = 200, motionPaused = false, visible = false;
    document.addEventListener('motion', e => { motionPaused = e.detail; });
    input.addEventListener('input', update);
    update();
    const anim = now => {
      if (!visible) return;
      if (!motionPaused && !reduced) waves.forEach((wv, i) => {
        const p = ((now / 1400) + i / 3) % 1;
        wv.setAttribute('transform', `translate(${p * reach} 0)`);
        wv.style.opacity = (1 - p) * .95;
      });
      requestAnimationFrame(anim);
    };
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) requestAnimationFrame(anim); }).observe(box);
  });

  // CAN timeout demo
  document.querySelectorAll('[data-can]').forEach(box => {
    const btn = box.querySelector('button'), frames = box.querySelector('[data-frames]'), state = box.querySelector('[data-state]'), rotor = box.querySelector('[data-rotor]');
    let linked = true, speed = 1, last = 0, angle = 0, motionPaused = false, visible = false;
    document.addEventListener('motion', e => { motionPaused = e.detail; });
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) requestAnimationFrame(loop); }).observe(box);
    btn.addEventListener('click', () => {
      linked = !linked;
      btn.textContent = linked ? 'Disconnect CAN' : 'Reconnect CAN';
      frames.style.opacity = linked ? 1 : 0;
      state.textContent = linked ? 'Commands arriving · motor running' : 'No frames · waiting for timeout';
      if (!linked) setTimeout(() => { if (!linked) state.textContent = 'Timeout · motor stopped'; }, 1400);
      last = performance.now();
    });
    function loop(now) {
      if (!visible) return;
      if (!motionPaused && !reduced) {
        const timedOut = !linked && now - last > 1400;
        speed += ((linked ? 1 : timedOut ? 0 : speed) - speed) * .05;
        angle = (angle + speed * 6) % 360;
        rotor.setAttribute('transform', `rotate(${angle} 0 0)`);
      }
      requestAnimationFrame(loop);
    }
  });

  // Timeline progress
  const tlRoot = document.querySelector('.timeline');
  if (tlRoot) {
    const fill = tlRoot.querySelector('.fill'), items = [...tlRoot.querySelectorAll('.tl')];
    const upd = () => {
      const r = tlRoot.getBoundingClientRect(), mark = innerHeight * .6;
      const h = Math.max(0, Math.min(r.height - 12, mark - r.top));
      fill.style.height = h + 'px';
      items.forEach(it => it.classList.toggle('lit', it.getBoundingClientRect().top + 8 < mark));
    };
    addEventListener('scroll', () => requestAnimationFrame(upd), { passive: true });
    upd();
  }

  // Native modal keeps keyboard focus inside the viewer and restores it on close.
  const zoomables = Array.from(document.querySelectorAll('[data-zoom]'));
  if (zoomables.length) {
    const lb = document.createElement('dialog');
    lb.className = 'lightbox';
    lb.setAttribute('aria-label', 'Project photos');
    lb.innerHTML = '<header><button type="button" aria-label="Previous image">←</button><span aria-live="polite"></span><button type="button" aria-label="Next image">→</button><button type="button" autofocus>Close ✕</button></header><figure><img alt=""><figcaption></figcaption></figure>';
    document.body.appendChild(lb);
    const img = lb.querySelector('img'), cap = lb.querySelector('figcaption');
    const position = lb.querySelector('span');
    const [prev, next, close] = lb.querySelectorAll('button');
    let items = [], index = 0;
    function show(n) {
      index = (n + items.length) % items.length;
      const el = items[index], original = el.matches('img') ? el : el.querySelector('img');
      img.alt = original.alt;
      img.src = el.dataset.zoom || original.src;
      const caption = el.closest('figure')?.querySelector('figcaption');
      cap.textContent = el.dataset.caption || caption?.textContent || img.alt;
      position.textContent = (index + 1) + ' / ' + items.length;
      prev.hidden = next.hidden = items.length === 1;
    }
    zoomables.forEach(el => {
      const original = el.matches('img') ? el : el.querySelector('img');
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', 'Enlarge image. ' + original.alt);
      el.setAttribute('aria-haspopup', 'dialog');
      const open = e => {
        e.preventDefault();
        items = zoomables.filter(item => !item.closest('[hidden]'));
        show(items.indexOf(el));
        lb.showModal();
      };
      el.addEventListener('click', open);
      el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') open(e); });
    });
    close.addEventListener('click', () => lb.close());
    prev.addEventListener('click', () => show(index - 1));
    next.addEventListener('click', () => show(index + 1));
    lb.addEventListener('click', e => { if (e.target === lb || e.target.tagName === 'FIGURE') lb.close(); });
    lb.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') show(index - 1);
      if (e.key === 'ArrowRight') show(index + 1);
    });
  }

  // PCB pan / zoom viewer
  document.querySelectorAll('[data-pcbview]').forEach(view => {
    const img = view.querySelector('img');
    let s = 1, x = 0, y = 0, fit = 1;
    const pts = new Map(); let lastDist = 0;
    const apply = () => { img.style.transform = `translate(${x}px,${y}px) scale(${s})`; };
    const reset = () => {
      const vw = view.clientWidth, vh = view.clientHeight, iw = img.naturalWidth || 1000, ih = img.naturalHeight || 860;
      img.style.width = iw + 'px';
      fit = Math.min(vw / iw, vh / ih); s = fit; x = (vw - iw * s) / 2; y = (vh - ih * s) / 2; apply();
    };
    const zoomAt = (px, py, k) => {
      const ns = Math.min(fit * 8, Math.max(fit * .8, s * k));
      x = px - (px - x) * ns / s; y = py - (py - y) * ns / s; s = ns; apply();
    };
    img.complete ? reset() : img.addEventListener('load', reset);
    addEventListener('resize', reset);
    view.addEventListener('wheel', e => { e.preventDefault(); const r = view.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
    view.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; view.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); });
    view.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) { x += e.clientX - prev[0]; y += e.clientY - prev[1]; apply(); }
      else if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = view.getBoundingClientRect();
        if (lastDist) zoomAt((a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top, d / lastDist);
        lastDist = d;
      }
    });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) lastDist = 0; };
    view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
    view.querySelectorAll('[data-z]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.z; if (k === '0') return reset();
      zoomAt(view.clientWidth / 2, view.clientHeight / 2, k === '+' ? 1.4 : 1 / 1.4);
    }));
  });

  // Pause SMIL animations with the global motion toggle
  document.addEventListener('motion', e => document.querySelectorAll('svg.flow-svg').forEach(svg => e.detail ? svg.pauseAnimations() : svg.unpauseAnimations()));
})();
