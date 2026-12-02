// Builds a ratings page (movies, books, games) from a list, so adding an item
// is one line. Each item is { title, image, score }, where image is the file
// name without extension inside images/<folder>/. An item may also carry
// cameo: { image, alt }, a small extra picture shown under the title on hover.
function renderCovers(folder, items) {
    const grid = document.querySelector('.cover-grid');
    items.forEach(function (item) {
        grid.appendChild(coverFor(folder, item));
    });
}

function coverFor(folder, item) {
    const label = item.title + ' — ' + item.score + ' out of 10';

    const cover = document.createElement('div');
    cover.className = 'cover';
    const poster = imageFor(folder, item.image, label);
    poster.title = label;
    cover.appendChild(poster);

    const rating = document.createElement('div');
    rating.className = 'cover-rating';
    rating.appendChild(textSpan('cover-score', item.score + '/10'));
    rating.appendChild(textSpan('cover-title', item.title));
    if (item.cameo) {
        const cameo = imageFor(folder, item.cameo.image, item.cameo.alt);
        cameo.className = 'cover-cameo';
        rating.appendChild(cameo);
    }
    cover.appendChild(rating);

    // touch screens keep :hover stuck on the last tapped cover, so they toggle .tapped instead
    cover.addEventListener('click', function () {
        if (window.matchMedia('(hover: none)').matches) cover.classList.toggle('tapped');
    });
    return cover;
}

function imageFor(folder, name, alt) {
    const img = document.createElement('img');
    img.src = 'images/' + folder + '/' + name + '.webp';
    img.alt = alt;
    img.decoding = 'async';
    img.loading = 'lazy';
    return img;
}

function textSpan(className, text) {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = text;
    return span;
}
