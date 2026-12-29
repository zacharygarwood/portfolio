// A page of scored things (movies, games or books): a wall of covers you can search,
// open up close, scroll by score with the rail, or swap for stats.
import { button, coverImage, el, icon, iconButton, loadImage, reducedMotion, scoreLabel, setIcon } from '/elements.js';
import { createRail } from '/rail.js';
import { createStats } from '/stats.js';

const EASE = 'cubic-bezier(.2,.8,.2,1)';

// lowercase, straight quotes, no accents, so "pokemon" finds Pokémon
const searchable = text => text.toLowerCase().replace(/[‘’]/g, "'").normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

export function showLibrary(kind, list) {
    const items = list.map(entry => describe(kind, entry));
    const room = document.querySelector('.library');
    const wall = el('div', 'wall');
    room.append(wall);

    const setHash = hash => history.replaceState(history.state, '', hash ? '#' + hash : location.pathname + location.search);
    const enlarge = createCloseUp(() => setHash(statsOpen() ? 'stats' : ''));
    const open = (item, from) => { enlarge(item, from); setHash(item.image); };

    for (const item of items) item.node = wallCover(kind, item, open);

    let shown = items;
    const rail = createRail(wall, () => shown);
    const stats = createStats(kind, items, open);
    const statsOpen = () => stats.room.isConnected;

    function hang(query) {
        const words = query.split(' ');
        shown = items.filter(item => words.every(word => item.words.includes(word)));
        wall.replaceChildren(...shown.map(item => item.node));
        if (!shown.length) wall.append(el('p', 'nothing', 'Nothing here by that name'));
        rail.reset();
    }

    // ----- find and stats, across from the page title
    const find = el('div', 'find'), input = el('input');
    input.type = 'search';
    input.autocomplete = 'off';
    input.setAttribute('aria-label', `Find in ${kind}`);
    const findButton = iconButton('search', 'Find', () => find.classList.contains('open') ? closeFind() : openFind());
    find.append(input, findButton);
    const statsButton = iconButton('stats', 'Stats', () => toggleStats());
    const controls = el('div', 'widget controls');
    controls.append(find, statsButton);
    document.querySelector('.page-heading').append(controls);

    function openFind() {
        find.classList.add('open');
        setIcon(findButton, 'close', 'Clear');
        input.focus();
    }
    function closeFind() {
        find.classList.remove('open');
        setIcon(findButton, 'search', 'Find');
        if (input.value) { input.value = ''; search(); }
        input.blur();
    }
    function search() {
        if (statsOpen()) toggleStats(false);
        const covers = items.map(item => item.node);
        travel(covers, () => hang(searchable(input.value)), covers);
    }
    input.addEventListener('input', search);
    input.addEventListener('blur', () => { if (!input.value) closeFind(); });
    input.addEventListener('keydown', e => {
        if (e.key === 'Escape') closeFind();
        if (e.key === 'Enter' && input.value && shown.length === 1) { input.blur(); open(shown[0], shown[0].node); }
    });
    document.addEventListener('keydown', e => {
        if (e.key !== '/' || e.target === input) return;
        e.preventDefault();
        openFind();
    });

    let wallScroll = 0;   // where the wall was when the stats opened
    function toggleStats(animate = true) {
        const opening = !statsOpen();
        const wallCovers = items.map(item => item.node);
        const scoreCovers = () => items.map(item => stats.scoreCovers.get(item));
        setIcon(statsButton, opening ? 'grid' : 'stats', opening ? 'Covers' : 'Stats');
        if (opening) {
            if (input.value) { input.value = ''; hang(''); closeFind(); }
            wallScroll = scrollY;
            travel(wallCovers, () => {
                wall.hidden = true;
                room.append(stats.room);
                stats.build();
                scrollTo({ top: 0, behavior: 'instant' });
            }, scoreCovers);
            stats.reveal();
        } else {
            const close = () => {
                stats.room.remove();
                wall.hidden = false;
                scrollTo({ top: wallScroll, behavior: 'instant' });
            };
            if (animate) travel(scoreCovers(), close, wallCovers); else close();
        }
        setHash(opening ? 'stats' : '');
        rail.paint();
    }

    // ----- links straight to a cover (#parasite) or to the stats (#stats)
    function visitHash() {
        const hash = location.hash.slice(1);
        const item = items.find(i => i.image === hash);
        if (item) {
            if (statsOpen()) toggleStats(false);
            rail.goTo(item);
            open(item, item.node);
        } else if (hash === 'stats' && !statsOpen()) toggleStats(false);
    }

    hang('');
    visitHash();
    addEventListener('hashchange', visitHash);

    let width = room.clientWidth;
    new ResizeObserver(() => {
        rail.reset();
        if (room.clientWidth === width) return;
        width = room.clientWidth;
        if (statsOpen()) stats.build();
    }).observe(room);

    colourCovers(items, rail.paint).then(() => {
        // the lengths chart is drawn in the covers' colours, which a first visit has only just worked out
        if (kind === 'books' && statsOpen()) stats.build();
    });
}

// Fills in what every kind shares: src, makers, country, and the words search looks through.
function describe(kind, entry) {
    const item = { ...entry, src: `images/${kind}/${entry.image}.webp` };
    item.makers = { movies: entry.directors, games: [entry.studio], books: [entry.author] }[kind];
    if (kind === 'movies') item.country = entry.country || 'United States';
    item.words = searchable([item.title, ...item.makers, item.series, item.genre, item.country, item.year].filter(Boolean).join(' '));
    return item;
}

function wallCover(kind, item, open) {
    const node = button('item', () => open(item, node));
    const over = el('span', 'over');
    over.append(scoreLabel(item.score), el('span', '', item.title));
    if (item.cameo) {
        const cameo = new Image();
        cameo.src = `images/${kind}/${item.cameo.image}.webp`;
        cameo.alt = item.cameo.alt;
        cameo.className = 'cameo';
        over.append(cameo);
    }
    node.append(coverImage(item.src), over);
    node.setAttribute('aria-label', `${item.title}, ${item.score} out of 10`);
    return node;
}

// ---------- one cover, up close ----------

function facts(item) {
    const box = el('div', 'facts');
    const add = (name, label, value) => {
        if (!value) return;
        const fact = el('div', 'fact');
        fact.title = label;
        fact.append(icon(name), el('span', 'visually-hidden', label), el('span', '', value));
        box.append(fact);
    };
    add('year', 'Year', item.year);
    for (const director of item.directors || []) add('person', 'Directed by', director);
    add('person', 'Written by', item.author);
    add('studio', 'Made by', item.studio);
    add('series', 'Series', item.series);
    add('genre', 'Genre', item.genre);
    add('country', 'From', item.country);
    add('pages', 'Length', item.pages && `${item.pages} pages`);
    return box;
}

function createCloseUp(onclose) {
    const dialog = el('dialog', 'widget close-up');
    document.body.append(dialog);
    dialog.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', onclose);

    return (item, from) => {
        const img = new Image(), words = el('div', 'close-up-words');
        img.src = item.src;
        img.alt = '';
        words.append(scoreLabel(item.score), el('div', 'serif-title', item.title), facts(item));
        if (item.note) words.append(el('div', 'note', item.note));
        const close = iconButton('close', 'Close', () => dialog.close());
        close.classList.add('close-up-shut');
        dialog.setAttribute('aria-label', item.title);
        dialog.replaceChildren(img, words, close);
        const start = from.getBoundingClientRect();
        if (!dialog.open) dialog.showModal();
        if (!reducedMotion.matches && start.width) img.animate(moveFrom(start, img.getBoundingClientRect()), { duration: 380, easing: EASE });
    };
}

// ---------- movement ----------

const moveFrom = (a, b) => [
    { transformOrigin: '0 0', transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})` },
    { transformOrigin: '0 0', transform: 'none' },
];

// Runs change(), then animates each cover from where it was to where it ended up.
// before and after list the same items in the same order; after may be a function, for covers change() creates.
function travel(before, change, after) {
    const boxOf = node => node?.isConnected && node.getClientRects().length ? node.getBoundingClientRect() : null;
    const starts = reducedMotion.matches ? null : before.map(boxOf);
    change();
    if (!starts) return;
    const offScreen = box => box.bottom < -100 || box.top > innerHeight + 100;
    (typeof after === 'function' ? after() : after).forEach((node, i) => {
        node.getAnimations().forEach(running => running.id === 'travel' && running.cancel());
        const start = starts[i], end = boxOf(node);
        if (!end || offScreen(end)) return;
        const isSameNode = before[i] === node;
        if (start && (isSameNode || !offScreen(start))) node.animate(moveFrom(start, end), { id: 'travel', duration: 560, easing: EASE });
        else if (!isSameNode) node.animate([{ opacity: 0 }, { opacity: 1 }], { id: 'travel', duration: 400, delay: 200, fill: 'backwards' });
    });
}

// ---------- each cover's average colour ----------

const TINTS = 'cover-tints';

async function averageColour(src) {
    const img = await loadImage(src), canvas = el('canvas');
    canvas.width = 16;
    canvas.height = 24;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, 16, 24);
    const p = ctx.getImageData(0, 0, 16, 24).data;
    const channel = c => { let sum = 0; for (let i = c; i < p.length; i += 4) sum += p[i]; return Math.round(sum / (p.length / 4)); };
    return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
}

// Colours the wall and the rail, a few covers at a time, and remembers the result for the next visit.
async function colourCovers(items, onchange) {
    const tints = JSON.parse(localStorage.getItem(TINTS) || '{}');
    const paint = item => {
        item.color = tints[item.src];
        item.node.style.setProperty('--tint', item.color);
    };
    items.filter(item => tints[item.src]).forEach(paint);
    onchange();

    const queue = items.filter(item => !tints[item.src]);
    if (!queue.length) return;
    await Promise.all(Array.from({ length: 4 }, async () => {
        while (queue.length) {
            const item = queue.shift();
            tints[item.src] = await averageColour(item.src);
            paint(item);
            onchange();
        }
    }));
    localStorage.setItem(TINTS, JSON.stringify(tints));
}
