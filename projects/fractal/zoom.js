(() => {
  const link = document.getElementById('zoom-play');
  const frame = document.getElementById('frame');
  const still = frame.src;
  const description = frame.alt;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = link.className;
  button.setAttribute('aria-controls', frame.id);
  button.textContent = link.textContent;
  link.replaceWith(button);

  function stop() {
    if (frame.src === still) return;
    frame.src = still;
    frame.alt = description;
    button.textContent = link.textContent;
  }

  button.addEventListener('click', () => {
    if (frame.src !== still) return stop();
    frame.src = link.href;
    frame.alt = '51 simulated frames zooming into the Mandelbrot boundary';
    button.textContent = 'Stop zoom';
  });
  document.addEventListener('motion', event => { if (event.detail) stop(); });
  frame.addEventListener('error', stop);
})();
