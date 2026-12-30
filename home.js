// Hover a section link on the home page and something from that page shows beside the text.
import { el, loadImage, reducedMotion, scoreLabel, wait } from '/elements.js';

const SHOWN = 8;    // how many things each link cycles through
const FADE = 500;   // ms
const HOLD = 1300;  // ms each picture stays once it has faded in

const covers = (folder, items) => items.slice(0, SHOWN)
    .map(item => ({ src: `/images/${folder}/${item.image}.webp`, title: item.title, score: item.score }));

// Photos and projects are written straight into their pages, so read them from there.
async function fromPage(url, selector, read) {
    const html = await (await fetch(url)).text();
    const page = new DOMParser().parseFromString(html, 'text/html');
    return [...page.querySelectorAll(selector)].slice(0, SHOWN).map(read);
}

// size is in css px
const SECTIONS = {
    '/projects.html': {
        size: [160, 120],
        load: () => fromPage('/projects.html', '.release-row', row => {
            const media = row.querySelector('.dither-image img, .dither-image video');
            return { src: media.getAttribute('poster') || media.getAttribute('src'), title: row.querySelector('h3').textContent };
        }),
    },
    '/games.html': { size: [144, 216], load: async () => covers('games', (await import('/games.js')).games) },
    '/movies.html': { size: [144, 216], load: async () => covers('movies', (await import('/movies.js')).movies) },
    '/books.html': { size: [144, 216], load: async () => covers('books', (await import('/books.js')).books) },
    '/photos.html': {
        size: [160, 160],
        // the first srcset entry is the small version
        load: () => fromPage('/photos.html', '.photos img', img => ({ src: img.getAttribute('srcset').split(' ')[0] })),
    },
};

const box = el('div', 'widget peek');
const frame = el('div', 'peek-frame');
const caption = el('div', 'peek-caption');
box.append(frame, caption);
box.setAttribute('aria-hidden', 'true');
box.hidden = true;
document.body.append(box);

let current = 0;   // bumped whenever the hovered link changes, which stops the previous slideshow

async function peek(link, section) {
    const mine = ++current;
    const [w, h] = section.size;
    const text = link.closest('p').getBoundingClientRect();
    const left = text.right + 40;
    if (left + w > innerWidth - 16) return;

    section.items ||= section.load();
    const items = await section.items;
    if (mine !== current) return;

    const middle = link.getBoundingClientRect().top + link.offsetHeight / 2;
    box.style.left = left + 'px';
    box.style.top = Math.max(16, Math.min(innerHeight - h - 60, middle - h / 2)) + 'px';

    const fadeIn = node => node.animate({ opacity: [0, 1] }, { duration: FADE, easing: 'ease-in-out' });
    let previous = [];
    for (let n = 0; ; n++) {
        const item = items[n % items.length];
        const img = await loadImage(item.src);
        img.width = w;
        img.height = h;
        if (mine !== current) return;
        caption.replaceChildren();
        if (item.score) caption.append(scoreLabel(item.score));
        if (item.title) caption.append(el('span', '', item.title));
        // the old picture stays underneath, so the new one fades in over it and not over the page
        frame.replaceChildren(...previous, img);
        previous = [img];
        box.hidden = false;
        if (reducedMotion.matches) return;
        fadeIn(img);
        fadeIn(caption);
        await wait(FADE + HOLD);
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
