// The controls: the time of day (five moments), the current, the visibility; the dive and free swimming.
import { PRESETS } from './sky.js';

export function createUI(o) {
  const panel = document.getElementById('panel');
  const box = html => { const d = document.createElement('div'); d.className = 'box'; d.innerHTML = html; panel.appendChild(d); return d; };
  const tod = box('<div class="row"><span>Time of day</span><span class="v"></span></div><div class="seg"></div>'), seg = tod.querySelector('.seg'), btns = {};
  const labels = { dawn: 'Dawn', noon: 'Noon', golden: 'Golden', dusk: 'Dusk', night: 'Night' };
  for (const [k, h] of Object.entries(PRESETS)) { const b = document.createElement('button'); b.textContent = labels[k]; b.onclick = () => o.onHour(h); seg.appendChild(b); btns[k] = b; }
  const mark = h => { for (const [k, v] of Object.entries(PRESETS)) btns[k].classList.toggle('on', Math.abs(v - h) < 0.3); };
  const slider = (label, min, max, value, fmt, on) => {
    const l = document.createElement('label');
    l.innerHTML = `<div class="row"><span>${label}</span><span class="v"></span></div><input type="range" min="${min}" max="${max}" value="${value}">`;
    const input = l.querySelector('input'), v = l.querySelector('.v'), show = () => (v.textContent = fmt(+input.value));
    input.addEventListener('input', () => { show(); on(+input.value); }); show(); panel.appendChild(l); return { set: x => { input.value = x; show(); } };
  };
  slider('Current', 0, 100, 50, v => (v < 10 ? 'slack' : v < 40 ? 'gentle' : v < 70 ? 'running' : 'ripping'), v => o.onCurrent(v / 50));
  // (visibility in metres: the water's own, over the murk the slider sets; 60 is the water as it is)
  slider('Visibility', 0, 100, 60, v => `${Math.round(o.visibility / (2.2 - v / 50))} m`, v => o.onMurk(2.2 - v / 50));
  // the torch: off, white, blue (under blue light the corals fluoresce); T cycles it
  const tb = box('<div class="row"><span>Torch</span><span class="v">T</span></div><div class="seg"></div>'), tseg = tb.querySelector('.seg'), tbtn = [];
  ['Off', 'White', 'Blue'].forEach((label, k) => { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { o.onTorch?.(k); markTorch(k); }; tseg.appendChild(b); tbtn.push(b); });
  const markTorch = k => tbtn.forEach((b, i) => b.classList.toggle('on', i === k));
  markTorch(0);
  const button = (text, on) => { const b = document.createElement('button'); b.textContent = text; b.onclick = on; panel.appendChild(b); return b; };
  const snd = button('Sound on · M', () => { muted = !muted; o.onMute?.(muted); setMuted(muted); });
  let muted = false; const setMuted = m => { muted = m; snd.textContent = m ? 'Sound off · M' : 'Sound on · M'; snd.classList.toggle('on', !m); };
  button('Take the dive', () => o.onTour());
  button('Swim on your own', () => o.onSwim());
  mark(o.hour);
  return { setHour: mark, setTorch: markTorch, setMuted };
}
