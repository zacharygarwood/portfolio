// Turns the row of photos into a slideshow: arrows, arrow keys and a strip of thumbnails.
// The row itself scrolls and snaps with CSS alone.
import { button, el, iconButton, reducedMotion } from '/elements.js';

const reel = document.querySelector('.photos');
const photos = [...reel.querySelectorAll('img')];
const prev = iconButton('left', 'Previous photo', () => show(current - 1));
const next = iconButton('right', 'Next photo', () => show(current + 1));
const place = el('div', 'visually-hidden');
place.setAttribute('aria-live', 'polite');

const arrows = el('div', 'widget photo-arrows');
arrows.append(prev, next, place);

const strip = el('div', 'widget photo-strip');
const thumbs = photos.map((photo, i) => {
    const thumb = button('', () => show(i));
    const img = new Image();
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = '';
    img.src = photo.getAttribute('srcset').split(' ')[0];   // the small version comes first
    thumb.setAttribute('aria-label', photo.alt);
    thumb.append(img);
    return thumb;
});
strip.append(...thumbs);
reel.after(arrows, strip);

let current = -1;

function settleOn(i) {
    if (i === current) return;
    current = i;
    prev.disabled = i === 0;
    next.disabled = i === photos.length - 1;
    place.textContent = `Photo ${i + 1} of ${photos.length}`;
    thumbs.forEach((thumb, k) => thumb.setAttribute('aria-pressed', k === i));
    strip.scrollTo({
        left: thumbs[i].offsetLeft - (strip.clientWidth - thumbs[i].clientWidth) / 2,
        behavior: reducedMotion.matches ? 'auto' : 'smooth',
    });
    // fetch the neighbours now so the next swipe never lands on an empty frame
    for (const near of [photos[i - 1], photos[i + 1]]) if (near) near.loading = 'eager';
}

const pace = () => photos[1].offsetLeft - photos[0].offsetLeft;

function show(i) {
    if (i < 0 || i >= photos.length) return;
    reel.scrollTo({ left: i * pace(), behavior: 'instant' });
    settleOn(i);
}

reel.addEventListener('scroll', () => settleOn(Math.round(reel.scrollLeft / pace())), { passive: true });
document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    show(current + step);
});
// turning the phone keeps you on the same photo
new ResizeObserver(() => reel.scrollTo({ left: current * pace(), behavior: 'instant' })).observe(reel);
settleOn(0);
