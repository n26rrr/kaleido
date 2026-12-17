// A little burst of shapes where you just clicked, for liking a song.
import { SHAPES, type ShapeName } from './shapes';

let at = { x: innerWidth / 2, y: innerHeight / 2 };
addEventListener('pointerdown', (e) => (at = { x: e.clientX, y: e.clientY }), { capture: true, passive: true });

const KINDS: ShapeName[] = ['cookie', 'flower', 'clover', 'sun'];

export function burst(n = 16) {
  if (document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const layer = document.createElement('div');
  layer.style.cssText = 'position:fixed;inset:0;z-index:9999;pointer-events:none;overflow:hidden';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  const host = document.querySelector('.np') ?? document.documentElement;
  const c = getComputedStyle(host);
  const shades = ['--accent', '--accent-2', '--play', '--text'].map((v) => c.getPropertyValue(v));
  const flights = Array.from({ length: n }, (_, i) => {
    const bit = document.createElement('i');
    const size = 10 + Math.random() * 18;
    bit.style.cssText = `position:absolute;left:${at.x - size / 2}px;top:${at.y - size / 2}px;width:${size}px;height:${size}px;background:${shades[i % shades.length]};clip-path:${SHAPES[KINDS[i % KINDS.length]]}`;
    layer.append(bit);
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const far = 60 + Math.random() * 90;
    const x = Math.cos(a) * far;
    const y = Math.sin(a) * far;
    const spin = (Math.random() - 0.5) * 500;
    return bit.animate(
      [
        { transform: 'scale(0.2)', easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)' },
        { transform: `translate(${x}px, ${y}px) rotate(${spin / 2}deg) scale(1)`, offset: 0.45, easing: 'ease-in' },
        { transform: `translate(${x * 1.1}px, ${y + 90}px) rotate(${spin}deg) scale(0)` },
      ],
      { duration: 750 + Math.random() * 350, fill: 'both' },
    ).finished;
  });
  void Promise.allSettled(flights).then(() => layer.remove());
}
