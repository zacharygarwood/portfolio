// The stats view of a library page, drawn with the covers themselves.
import { button, coverImage, el, reducedMotion, ring, scoreLabel } from '/elements.js';

const mean = items => items.reduce((sum, item) => sum + item.score, 0) / items.length;
const byScore = items => [...items].sort((a, b) => b.score - a.score);
const bySize = (a, b) => b.items.length - a.items.length || b.average - a.average;
const range = (from, to, step) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
const decadeOf = item => Math.floor(item.year / 10) * 10;

// namesOf returns one name or a list of them; an item without one is left out
function groupBy(items, namesOf) {
    const groups = new Map();
    for (const item of items) {
        for (const name of [namesOf(item)].flat()) {
            if (!name) continue;
            if (!groups.has(name)) groups.set(name, []);
            groups.get(name).push(item);
        }
    }
    return [...groups].map(([name, list]) => ({ name, items: list, average: mean(list) })).sort(bySize);
}

const best = (groups, least) => groups.filter(g => g.items.length >= least)
    .sort((a, b) => b.average - a.average || b.items.length - a.items.length)[0];

// open(item, from) shows an item up close. The result's scoreCovers maps each item to its
// cover in the scores chart, so the wall's covers can fly to and from it.
export function createStats(kind, items, open) {
    const room = el('div', 'stats');
    const scoreCovers = new Map();
    const tip = createTip();
    const width = () => room.clientWidth;
    const isSmall = () => width() < 640;

    function cover(item) {
        const node = button('mini', () => { tip.hide(); open(item, node); });
        node.append(coverImage(item.src));
        node.setAttribute('aria-label', `${item.title}, ${item.score} out of 10`);
        node.style.setProperty('--tint', item.color || '');
        node.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') tip.show(node, item); });
        node.addEventListener('pointerleave', tip.hide);
        return node;
    }

    function part(name, content) {
        const section = el('section', 'part');
        section.append(el('h2', '', name), content);
        room.append(section);
    }

    // Covers stood up in columns. Every column shares one cover size, so height always means count.
    function columns(groups, { minWidth = 0, maxHeight = 380, withAverage = false, onCover } = {}) {
        const box = el('div', 'cols-scroll'), row = el('div', withAverage ? 'cols averaged' : 'cols');
        const gap = minWidth ? 4 : isSmall() ? 6 : 14;
        const colWidth = Math.max(minWidth, (width() - gap * (groups.length - 1)) / groups.length);
        const tallest = Math.max(...groups.map(g => g.items.length));
        let coverWidth;
        for (let across = 1; across <= 8; across++) {
            coverWidth = (colWidth - 3 * (across - 1)) / across;
            if (Math.ceil(tallest / across) * (coverWidth * 1.5 + 3) <= maxHeight) break;
        }
        row.style.gap = gap + 'px';
        row.style.setProperty('--w', Math.min(coverWidth, 84) + 'px');
        for (const group of groups) {
            const col = el('div', 'col'), pile = el('div', 'pile');
            col.style.width = colWidth + 'px';
            for (const item of group.items) {
                const node = cover(item);
                pile.append(node);
                onCover?.(item, node);
            }
            col.append(pile, el('div', group.items.length ? 'tick' : 'tick none', group.name));
            if (withAverage && group.items.length) col.append(ring(mean(group.items), 34));
            row.append(col);
        }
        box.append(row);
        return box;
    }

    // One line per group, biggest first.
    function rows(groups) {
        const box = el('div', 'rows');
        for (const group of groups) {
            const line = el('div', 'row'), head = el('div', 'row-head'), pics = el('div', 'pics');
            head.append(ring(group.average, 40), el('span', 'row-name', group.name), el('span', 'badge', group.items.length));
            pics.append(...byScore(group.items).map(cover));
            line.append(head, pics);
            box.append(line);
        }
        return box;
    }

    // In the order they came out.
    function runs(groups) {
        const box = el('div', 'runs');
        const longest = Math.max(...groups.map(g => g.items.length));
        box.style.setProperty('--w', Math.min(68, Math.floor((width() - 6 * (longest - 1)) / longest)) + 'px');
        for (const group of groups) {
            const run = el('div', 'run'), head = el('div', 'row-head'), pics = el('div', 'pics');
            head.append(ring(group.average, 40), el('span', 'row-name', group.name));
            pics.append(...[...group.items].sort((a, b) => a.year - b.year).map(cover));
            run.append(head, pics);
            box.append(run);
        }
        return box;
    }

    function glance(figures, first, last) {
        const tiles = el('div', 'tiles');
        for (const [figure, label] of figures) {
            const tile = el('div', 'tile');
            tile.append(figure instanceof Node ? figure : el('div', 'figure', figure), el('div', 'tick', label));
            tiles.append(tile);
        }
        const when = el('div', 'when'), track = el('div', 'when-line'), ends = el('div', 'when-ends');
        for (const item of items) {
            const dot = el('i');
            dot.style.left = (item.year - first) / (last - first) * 100 + '%';
            track.append(dot);
        }
        ends.append(el('span', '', first), el('span', '', last));
        when.append(track, ends);
        tiles.append(when);
        return tiles;
    }

    function lengths() {
        const box = el('div', 'lengths');
        const longest = Math.max(...items.map(book => book.pages));
        for (const book of [...items].sort((a, b) => b.pages - a.pages)) {
            const line = el('div', 'length'), body = el('div', 'length-body'), track = el('div', 'length-bar'), fill = el('i');
            fill.style.width = book.pages / longest * 100 + '%';
            fill.style.background = book.color || '';
            track.append(fill, el('span', 'badge', book.pages));
            body.append(el('div', 'serif-title', book.title), track);
            line.append(cover(book), body);
            box.append(line);
        }
        return box;
    }

    // picks: [what it is the best of, group]; a group is missing when nothing qualifies
    function favorites(picks) {
        const box = el('div', 'picks');
        for (const [label, group] of picks) {
            if (!group) continue;
            const pick = el('div', 'pick'), pics = el('div', 'pics'), head = el('div', 'row-head');
            pics.append(...byScore(group.items).slice(0, 3).map(cover));
            head.append(ring(group.average, 44), el('span', 'serif-title', group.name));
            pick.append(el('div', 'tick', label), pics, head);
            box.append(pick);
        }
        return box;
    }

    function build() {
        const years = items.map(item => item.year), first = Math.min(...years), last = Math.max(...years);
        const makerName = { movies: 'director', games: 'studio', books: 'author' }[kind];
        const makers = groupBy(items, item => item.makers);
        const repeatMakers = makers.filter(g => g.items.length > 1);
        const genres = groupBy(items, item => item.genre);
        const series = groupBy(items, item => item.series).filter(g => g.items.length > 1);
        const countries = groupBy(items, item => item.country);
        const decades = groupBy(items, decadeOf);
        const pages = items.reduce((sum, item) => sum + item.pages, 0);

        room.replaceChildren();
        room.append(glance([
            [items.length, kind],
            [ring(mean(items), 58), 'average'],
            [makers.length, makerName + 's'],
            { movies: [countries.length, 'countries'], games: [series.length, 'series'], books: [pages.toLocaleString('en'), 'pages'] }[kind],
        ], first, last));

        const scores = items.map(item => item.score);
        part('scores', columns(range(Math.min(...scores), Math.max(...scores), 1)
            .map(score => ({ name: score, items: items.filter(item => item.score === score) })),
        { onCover: (item, node) => scoreCovers.set(item, node) }));

        if (kind === 'games') {
            const chart = columns(range(first, last, 1)
                .map(year => ({ name: year, items: byScore(items.filter(item => item.year === year)) })),
            { minWidth: isSmall() ? 34 : 28, maxHeight: 460 });
            chart.classList.add('years');
            part('years', chart);
            chart.scrollLeft = chart.scrollWidth;
        } else {
            part('decades', columns(range(Math.floor(first / 10) * 10, last, 10)
                .map(decade => ({ name: isSmall() ? String(decade).slice(2) : decade + 's', items: byScore(items.filter(item => decadeOf(item) === decade)) })),
            { withAverage: true }));
        }

        part('genres', rows(genres));
        if (series.length) part('series', runs(series));
        if (repeatMakers.length) part(makerName + 's', runs(repeatMakers));
        if (kind === 'movies') part('from abroad', rows(countries.filter(g => g.name !== 'United States')));
        if (kind === 'books') part('lengths', lengths());

        const least = kind === 'books' ? 2 : 3;
        const bestDecade = best(decades, least);
        part('favorites', favorites([
            ['best decade', bestDecade && { ...bestDecade, name: bestDecade.name + 's' }],
            ['best genre', best(genres, least)],
            kind === 'games' ? ['best series', best(series, 2)] : ['best ' + makerName, best(makers, 2)],
        ]));
    }

    // Sections rise into place the first time they come into view.
    function reveal() {
        if (reducedMotion.matches) return;
        const seen = new IntersectionObserver(entries => {
            for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                seen.unobserve(entry.target);
                entry.target.animate([{ opacity: 0, translate: '0 20px' }, { opacity: 1, translate: '0 0' }],
                    { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
            }
        }, { rootMargin: '0px 0px -6% 0px' });
        [...room.querySelectorAll('.part')].slice(1).forEach(section => seen.observe(section));
    }

    return { room, build, reveal, scoreCovers };
}

// The title and score that float over a small cover on hover.
function createTip() {
    const tip = el('div', 'widget tip');
    tip.hidden = true;
    document.body.append(tip);
    const hide = () => { tip.hidden = true; };
    addEventListener('scroll', hide, { passive: true });

    function show(node, item) {
        tip.replaceChildren(el('b', '', item.title), scoreLabel(item.score));
        tip.hidden = false;
        const over = node.getBoundingClientRect(), size = tip.getBoundingClientRect();
        const x = Math.max(8, Math.min(innerWidth - size.width - 8, over.left + (over.width - size.width) / 2));
        const above = over.top - size.height - 10;
        tip.style.transform = `translate(${x}px, ${above < 8 ? over.bottom + 10 : above}px)`;
    }
    return { show, hide };
}
