// The scrollbar of a library page: one stripe per cover in the cover's own colour, best at the top.
// It replaces the browser's scrollbar, and only shows when there is something to scroll.
import { button, el, loadImage, reducedMotion, scoreLabel, wait } from '/elements.js';

const SCORE_GAP = 4;   // px between one score's stripes and the next

// getShown returns the items on the wall, in order; each has a node, score, title, src and maybe a color
export function createRail(wall, getShown) {
    const rail = el('div', 'widget rail'), canvas = el('canvas'), marks = el('div', 'marks');
    rail.setAttribute('aria-hidden', 'true');
    rail.append(marks, canvas);
    rail.hidden = true;
    const card = createCard();
    document.body.append(rail);

    const wide = matchMedia('(min-width: 900px)');
    let shown = [], scores = [], labels = [], stale = true;
    let reached = null;     // the item under the pointer
    let held = false;       // whether the rail is being dragged
    let queued = false, resting, slips = 0;

    // where an item's stripe starts, and how tall it is
    function stripe(i) {
        const height = (canvas.clientHeight - SCORE_GAP * (scores.length - 1)) / shown.length;
        return [i * height + scores.indexOf(shown[i].score) * SCORE_GAP, height];
    }

    // The top of the page is the first cover and the bottom is the last, however tall the window is.
    function course() {
        const columns = getComputedStyle(wall).gridTemplateColumns.split(' ').length;
        return {
            end: wall.getBoundingClientRect().bottom + scrollY - innerHeight + 20,
            cells: Math.ceil(shown.length / columns) * columns,
        };
    }

    function goTo(item) {
        const { end, cells } = course();
        scrollTo({ top: Math.max(0, end * (getShown().indexOf(item) + 0.5) / cells), behavior: 'instant' });
    }

    // Each number sits beside the start of its score. Where the last few are crowded, they shuffle up to make room.
    function setMarks() {
        scores = [...new Set(shown.map(item => item.score))];
        labels = scores.map(score => {
            const label = button('', () => slip(() => goTo(shown.find(item => item.score === score))));
            label.textContent = score;
            label.tabIndex = -1;
            return label;
        });
        marks.replaceChildren(...labels);
        let limit = canvas.clientHeight + 4;
        for (let i = labels.length - 1; i >= 0; i--) {
            limit = Math.min(stripe(shown.findIndex(item => item.score === scores[i]))[0], limit - 18);
            labels[i].style.top = limit + 'px';
        }
    }

    function paint() {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => { queued = false; draw(); });
    }

    function draw() {
        shown = getShown();
        const { end, cells } = course();
        const idle = wall.hidden || !shown.length || end < innerHeight * 0.3;
        if (rail.hidden !== idle) { rail.hidden = idle; stale = true; }
        document.documentElement.classList.toggle('railed', !idle);
        if (idle) return;
        if (stale) { stale = false; setMarks(); }

        const width = canvas.clientWidth, height = canvas.clientHeight, density = Math.min(3, devicePixelRatio);
        canvas.width = Math.round(width * density);
        canvas.height = Math.round(height * density);
        const ctx = canvas.getContext('2d');
        ctx.scale(density, density);
        const ink = getComputedStyle(rail).color;
        // on a phone the strip to touch is wider than the one you see
        const from = wide.matches ? 0 : 7, to = wide.matches ? width : width - 6;
        shown.forEach((item, i) => {
            const [y, h] = stripe(i), box = item.node.getBoundingClientRect(), some = box.height * 0.4;
            const isReached = item === reached;
            const isLit = isReached || !held && box.top + some < innerHeight && box.bottom - some > 0;
            const x = isLit ? from : from + (to - from) * 0.35;
            ctx.globalAlpha = isLit ? 1 : 0.34;
            ctx.fillStyle = isReached ? ink : item.color || '#8a8a84';
            ctx.fillRect(x, y, to - x, Math.max(isReached ? 3 : 1, h - (h > 5 ? 1.5 : 0.8)));
        });
        const here = held && reached || shown[Math.min(shown.length - 1, Math.floor(Math.max(0, scrollY) / end * cells))];
        labels.forEach((label, i) => label.setAttribute('aria-pressed', scores[i] === here.score));
    }

    // Going somewhere far away: fade out, move while nobody's looking, fade back in once the covers there are ready.
    async function slip(move) {
        const mine = ++slips;
        wall.classList.add('away');
        await wait(reducedMotion.matches ? 0 : 150);
        if (mine !== slips) return;
        move();
        await new Promise(requestAnimationFrame);
        const near = shown.filter(item => {
            const box = item.node.getBoundingClientRect();
            return box.bottom > 0 && box.top < innerHeight;
        });
        await Promise.race([wait(500), Promise.allSettled(near.map(item => item.node.querySelector('img').decode()))]);
        if (mine === slips) wall.classList.remove('away');
    }

    function nearest(clientY) {
        const y = clientY - canvas.getBoundingClientRect().top;
        const distance = i => { const [top, height] = stripe(i); return Math.abs(top + height / 2 - y); };
        return shown.reduce((closest, _, i) => distance(i) < distance(closest) ? i : closest, 0);
    }

    function reach(e) {
        reached = shown[nearest(e.clientY)];
        card.show(reached, canvas.getBoundingClientRect().left - (wide.matches ? 34 : 18), e.clientY);
        paint();
    }

    // Drag it and one cover rides beside your finger. The wall holds still until you let go.
    canvas.addEventListener('pointerdown', e => {
        if (e.button) return;
        e.preventDefault();
        held = true;
        canvas.setPointerCapture(e.pointerId);
        slips++;
        wall.classList.remove('away');
        wall.classList.add('dim');
        rail.classList.add('held');
        reach(e);
    });
    canvas.addEventListener('pointermove', e => { if (held || e.pointerType === 'mouse') reach(e); });
    canvas.addEventListener('pointerup', () => {
        if (!held) return;
        const target = reached;
        release();
        slip(() => { wall.classList.remove('dim'); goTo(target); });
    });
    canvas.addEventListener('pointercancel', () => {
        release();
        wall.classList.remove('dim');
    });
    canvas.addEventListener('pointerleave', () => {
        if (held) return;
        card.hide();
        reached = null;
        paint();
    });

    function release() {
        held = false;
        reached = null;
        card.hide();
        rail.classList.remove('held');
        stir();
        paint();
    }

    // On a phone the score only shows while you're moving.
    function stir() {
        rail.classList.add('moving');
        clearTimeout(resting);
        resting = setTimeout(() => { if (!held) rail.classList.remove('moving'); }, 900);
    }
    addEventListener('scroll', () => { paint(); stir(); }, { passive: true });

    const reset = () => { stale = true; paint(); };
    addEventListener('resize', reset);

    return { paint, reset, goTo };
}

// The cover that rides beside the pointer.
function createCard() {
    const card = el('div', 'widget rail-card'), img = new Image(), row = el('div', 'rail-card-row');
    img.alt = '';
    card.setAttribute('aria-hidden', 'true');
    card.append(img, row);
    document.body.append(card);
    let current = null;

    function show(item, right, y) {
        if (current !== item) {
            current = item;
            row.replaceChildren(scoreLabel(item.score), el('div', 'serif-title', item.title));
            img.style.backgroundColor = item.color || '';
            // keep the last cover up until the next one is ready, so it never blinks
            loadImage(item.src).then(() => { if (current === item) img.src = item.src; });
        }
        const top = Math.max(10, Math.min(innerHeight - card.offsetHeight - 10, y - card.offsetHeight / 2));
        card.style.transform = `translate(${right - card.offsetWidth}px, ${top}px)`;
        card.classList.add('up');
    }
    return { show, hide: () => card.classList.remove('up') };
}
