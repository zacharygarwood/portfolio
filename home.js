// Hover a section link on the home page and something from that page dithers in beside the text.
import { el, loadImage, reducedMotion, scoreLabel, wait } from '/elements.js';

const SHOWN = 8;          // how many things each link cycles through
const PIXEL = 2;          // css px per dither dot
const INK = '#1c1c1a';
const PAPER = '#fdfdfc';

// 8x8 ordered dither thresholds, 0 to 1
const BAYER = [
    [0, 32, 8, 40, 2, 34, 10, 42],
    [48, 16, 56, 24, 50, 18, 58, 26],
    [12, 44, 4, 36, 14, 46, 6, 38],
    [60, 28, 52, 20, 62, 30, 54, 22],
    [3, 35, 11, 43, 1, 33, 9, 41],
    [51, 19, 59, 27, 49, 17, 57, 25],
    [15, 47, 7, 39, 13, 45, 5, 37],
    [63, 31, 55, 23, 61, 29, 53, 21],
].map(row => row.map(v => (v + 0.5) / 64));

const covers = (folder, items) => items.slice(0, SHOWN)
    .map(item => ({ src: `/images/${folder}/${item.image}.webp`, title: item.title, score: item.score }));

// Photos and projects are written straight into their pages, so read them from there.
async function fromPage(url, selector, read) {
    const html = await (await fetch(url)).text();
    const page = new DOMParser().parseFromString(html, 'text/html');
    return [...page.querySelectorAll(selector)].slice(0, SHOWN).map(read);
}

// size is in dither dots
const SECTIONS = {
    '/projects.html': {
        size: [80, 60],
        load: () => fromPage('/projects.html', '.release-row', row => {
            const media = row.querySelector('.dither-image img, .dither-image video');
            return { src: media.getAttribute('poster') || media.getAttribute('src'), title: row.querySelector('h3').textContent };
        }),
    },
    '/games.html': { size: [72, 108], load: async () => covers('games', (await import('/games.js')).games) },
    '/movies.html': { size: [72, 108], load: async () => covers('movies', (await import('/movies.js')).movies) },
    '/books.html': { size: [72, 108], load: async () => covers('books', (await import('/books.js')).books) },
    '/photos.html': {
        size: [80, 80],
        // the first srcset entry is the small version
        load: () => fromPage('/photos.html', '.photos img', img => ({ src: img.getAttribute('srcset').split(' ')[0] })),
    },
};

// Cover-fit the picture and return each dot's brightness, stretched so dull pictures still use the whole range.
function brightness(img, w, h) {
    const canvas = el('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const iw = img.naturalWidth * scale, ih = img.naturalHeight * scale;
    ctx.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih);
    const p = ctx.getImageData(0, 0, w, h).data;
    const dots = Array.from({ length: w * h }, (_, i) => 0.299 * p[i * 4] + 0.587 * p[i * 4 + 1] + 0.114 * p[i * 4 + 2]);
    const sorted = [...dots].sort((a, b) => a - b);
    const low = sorted[Math.floor(sorted.length * 0.03)], high = sorted[Math.floor(sorted.length * 0.97)];
    return dots.map(v => (v - low) / (high - low || 1));
}

// Draw only the dots whose turn falls between two moments, so a picture arrives as grain.
function drawGrain(ctx, dots, w, h, from, to) {
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const turn = BAYER[y % 8][x % 8];
            if (turn <= from || turn > to) continue;
            ctx.fillStyle = dots[y * w + x] > BAYER[y % 4][x % 4] ? PAPER : INK;
            ctx.fillRect(x, y, 1, 1);
        }
    }
}

const box = el('div', 'widget peek');
const canvas = el('canvas');
const caption = el('div', 'peek-caption');
box.setAttribute('aria-hidden', 'true');
box.append(canvas, caption);
box.hidden = true;
document.body.append(box);

let current = 0;   // bumped whenever the hovered link changes, which stops the previous slideshow

async function peek(link, section) {
    const mine = ++current;
    const [w, h] = section.size;
    const text = link.closest('p').getBoundingClientRect();
    const left = text.right + 40;
    if (left + w * PIXEL > innerWidth - 16) return;

    section.items ||= section.load();
    const items = await section.items;
    if (mine !== current) return;

    canvas.width = w;
    canvas.height = h;
    canvas.style.width = w * PIXEL + 'px';
    canvas.style.height = h * PIXEL + 'px';
    const middle = link.getBoundingClientRect().top + link.offsetHeight / 2;
    box.style.left = left + 'px';
    box.style.top = Math.max(16, Math.min(innerHeight - h * PIXEL - 60, middle - h * PIXEL / 2)) + 'px';

    const ctx = canvas.getContext('2d');
    const steps = reducedMotion.matches ? 1 : 16;
    for (let n = 0; ; n++) {
        const item = items[n % items.length];
        const dots = brightness(await loadImage(item.src), w, h);
        if (mine !== current) return;
        caption.replaceChildren();
        if (item.score) caption.append(scoreLabel(item.score));
        if (item.title) caption.append(el('span', '', item.title));
        box.hidden = false;
        for (let s = 1; s <= steps; s++) {
            drawGrain(ctx, dots, w, h, (s - 1) / steps, s / steps);
            await wait(24);
            if (mine !== current) return;
        }
        if (reducedMotion.matches) return;
        await wait(1000);
        if (mine !== current) return;
    }
}

function stop() {
    current++;
    box.hidden = true;
}

if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    for (const [href, section] of Object.entries(SECTIONS)) {
        const link = document.querySelector(`.summary a[href="${href}"]`);
        link.addEventListener('pointerenter', () => peek(link, section));
        link.addEventListener('focus', () => { if (link.matches(':focus-visible')) peek(link, section); });
        link.addEventListener('pointerleave', stop);
        link.addEventListener('blur', stop);
        link.addEventListener('click', stop);
    }
}
