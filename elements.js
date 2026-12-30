// Small building blocks shared by the library, stats, photo and home scripts.

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
export const wait = ms => new Promise(done => setTimeout(done, ms));

export function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
}

export function button(className, onclick) {
    const node = el('button', className);
    node.type = 'button';
    node.onclick = onclick;
    return node;
}

export function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
    });
}

// A cover that fades in over its own colour once it has loaded.
export function coverImage(src) {
    const img = new Image();
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = '';
    img.onload = () => img.classList.add('loaded');
    img.src = src;
    return img;
}

function svg(className, viewBox, content) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    node.setAttribute('viewBox', viewBox);
    node.classList.add(className);
    node.innerHTML = content;
    return node;
}

const ICONS = {
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>',
    close: '<path d="M5 5l14 14M19 5L5 19"/>',
    stats: '<path d="M5 20v-7M12 20V4M19 20v-11"/>',
    grid: '<path d="M4 4h6v7H4zM14 4h6v7h-6zM4 15h6v5H4zM14 15h6v5h-6z"/>',
    left: '<path d="M20 12H5M11 5l-7 7 7 7"/>',
    right: '<path d="M4 12h15M13 5l7 7-7 7"/>',
};

function icon(name) {
    const node = svg('icon', '0 0 24 24', ICONS[name]);
    node.setAttribute('aria-hidden', 'true');
    return node;
}

export function iconButton(name, label, onclick) {
    const node = button('icon-button', onclick);
    setIcon(node, name, label);
    return node;
}

export function setIcon(node, name, label) {
    node.replaceChildren(icon(name));
    node.setAttribute('aria-label', label);
    node.title = label;
}

// One item's score. Averages use a ring instead.
export const scoreLabel = score => el('span', 'score', score + '/10');

// An average score, as a ring that fills up.
export function ring(score, size) {
    const text = Number.isInteger(score) ? String(score) : score.toFixed(1);
    const around = 2 * Math.PI * 17.5;
    const node = svg('ring', '0 0 40 40',
        `<circle cx="20" cy="20" r="17.5" class="ring-track"/>
         <circle cx="20" cy="20" r="17.5" class="ring-arc" stroke-dasharray="${around * score / 10} ${around}" transform="rotate(-90 20 20)"/>
         <text x="20" y="20" dy=".36em" text-anchor="middle" font-size="${text.length > 2 ? 13 : 16}">${text}</text>`);
    node.setAttribute('role', 'img');
    node.setAttribute('aria-label', `${text} out of 10`);
    node.style.width = node.style.height = size + 'px';
    return node;
}
