function initLandingNavigation() {
    const header = document.querySelector('.masthead');
    const nav = header.querySelector('.mast-nav');
    const mastActions = header.querySelector('.mast-actions');
    const rail = document.querySelector('.spatial-rail');
    const lens = nav.querySelector('.mast-nav-lens');
    const reflection = lens.querySelector('.lens-highlight');
    const progress = header.querySelector('.mast-progress');
    const links = [...nav.querySelectorAll('a[href^="#"]')];
    const spatialLinks = [...document.querySelectorAll('.spatial-rail a')];
    const railLens = document.querySelector('.spatial-rail-lens');
    const railReflection = railLens.querySelector('.lens-highlight');
    const editorial = document.querySelector('.editorial-flow');
    const hero = byId('hero');
    const lifecycle = new AbortController();
    const { signal } = lifecycle;
    const size = new ResizeObserver(() => {
        document.documentElement.style.setProperty('--header-height', header.offsetHeight + 'px');
        if (current) retarget(current, true);
        schedule();
    });
    const position = { x: 0, y: 0, scale: 1, railY: 0 };
    const goal = { ...position };
    const speed = { x: 0, y: 0, scale: 0, railY: 0 };
    let current, updateFrame, lensFrame, lastFrame;

    function paint() {
        const stretch = Math.min(.072, Math.abs(speed.x) / 7800);
        lens.style.transform = `translate(${position.x - Math.sign(speed.x) * stretch * 10}px,${position.y}px) scale(${position.scale * (1 + stretch)},${1 - stretch * .20})`;
        reflection.style.transform = `translate3d(${Math.max(-45,Math.min(45,speed.x / 32))}%,0,0)`;
        reflection.style.opacity = String(.64 + Math.min(.36,Math.abs(speed.x) / 4200));
        lens.style.opacity = '1';
        const trail = Math.min(.08,Math.abs(speed.railY) / 6600);
        railLens.style.transform = `translateY(${position.railY - Math.sign(speed.railY)*trail*16}px) scaleY(${1+trail})`;
        railReflection.style.transform = `translateY(${Math.max(-35,Math.min(35,speed.railY/36))}%)`;
    }
    function settle() {
        cancelAnimationFrame(lensFrame);
        lensFrame = 0;
        for (const key of Object.keys(goal)) {
            speed[key] = 0;
            position[key] = goal[key];
        }
        paint();
    }
    function advance(now) {
        const t = Math.min(.20, Math.max(.001, (now - lastFrame) / 1000));
        const damping = 26;
        const decay = Math.exp(-damping * t);
        lastFrame = now;
        let moving = false;
        for (const key of Object.keys(goal)) {
            const delta = position[key] - goal[key];
            const spring = (speed[key] + damping * delta) * t;
            position[key] = goal[key] + (delta + spring) * decay;
            speed[key] = (speed[key] - damping * spring) * decay;
            const tolerance = key === 'scale' ? .001 : .08;
            moving ||= Math.abs(position[key] - goal[key]) > tolerance || Math.abs(speed[key]) > tolerance * 8;
        }
        if (!moving || motionPreference.matches) { settle(); return; }
        paint();
        lensFrame = requestAnimationFrame(advance);
    }
    function retarget(link, instant = false) {
        const width = lens.offsetWidth;
        if (!width || !link.offsetWidth) return;
        Object.assign(goal, {
            x: link.offsetLeft, y: link.offsetTop, scale: link.offsetWidth / width
        });
        const railTarget = spatialLinks.find(anchor => anchor.hash === link.hash);
        railLens.toggleAttribute('data-selected',Boolean(railTarget));
        if (railTarget?.offsetHeight) goal.railY = railTarget.offsetTop;
        if (instant || motionPreference.matches || !lens.style.opacity) { settle(); return; }
        if (!lensFrame) {
            lastFrame = performance.now();
            lensFrame = requestAnimationFrame(advance);
        }
    }
    function select(link) {
        if (!link || current === link) return;
        current?.removeAttribute('aria-current');
        current = link;
        current.setAttribute('aria-current', 'location');
        for (const anchor of spatialLinks) {
            if (anchor.hash === link.hash) anchor.setAttribute('aria-current', 'location');
            else anchor.removeAttribute('aria-current');
        }
        retarget(current);
    }

    let scrollIntent = null;
    function update() {
        updateFrame = 0;
        const offset = header.offsetHeight + Math.min(128, innerHeight * .17);
        const max = document.documentElement.scrollHeight - innerHeight;
        const candidates = links.map(link => ({
            link, top: byId(link.hash.slice(1)).getBoundingClientRect().top
        }));
        const section = max > 0 && scrollY >= max - 2 ? candidates.at(-1)
            : candidates.filter(candidate => candidate.top <= offset).at(-1) || candidates[0];
        if (!scrollIntent || section.link === scrollIntent) {
            select(section.link);
            scrollIntent = null;
        }
        const shore = editorial.getBoundingClientRect().top;
        const featherHeight = Math.max(1, hero.offsetHeight * .22);
        function paperAt(y) {
            const strength = Math.max(0, Math.min(1, 1 - (shore - y) / featherHeight));
            return strength * strength * (3 - 2 * strength);
        }
        const paper = paperAt(header.offsetHeight * .52);
        const surfaceSamples = [nav, mastActions, rail].map(element => {
            const { top, height } = element.getBoundingClientRect();
            return [element, paperAt(top + height / 2)];
        });
        const headerRect = header.getBoundingClientRect();
        const darkStages = document.querySelectorAll('.publication-stage:not([hidden])');
        let overDarkStage = false;
        for (const st of darkStages) {
            const sr = st.getBoundingClientRect();
            if (sr.height > 80 && sr.top < headerRect.bottom - 6 && sr.bottom > headerRect.top + 10) {
                overDarkStage = true;
                break;
            }
        }
        const effPaper = overDarkStage ? 0 : paper;
        const shade = effPaper.toFixed(3);
        if (header.style.getPropertyValue('--masthead-paper') !== shade) header.style.setProperty('--masthead-paper', shade);
        for (const [element, amount] of [[header, effPaper], ...surfaceSamples]) {
            const effAmt = overDarkStage ? 0 : amount;
            const surface = effAmt >= .43 ? 'paper' : 'scene';
            if (element.dataset.surface !== surface) element.dataset.surface = surface;
        }
        progress.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
        const timelineEl = byId('updates-timeline');
        if (timelineEl) {
            const tBox = timelineEl.getBoundingClientRect();
            if (tBox.height > 40) {
                const tProg = Math.max(0, Math.min(1, (innerHeight * .62 - tBox.top) / tBox.height));
                timelineEl.style.setProperty('--chronicle-progress', (tProg * 100).toFixed(1) + '%');
            }
        }
    }
    function schedule() {
        if (!updateFrame) updateFrame = requestAnimationFrame(update);
    }
    function trackAnchor(event) {
        const link = links.find(item => item.hash === event.currentTarget.hash);
        scrollIntent = link || null;
        select(link);
        schedule();
    }
    function releaseIntent() {
        scrollIntent = null;
        schedule();
    }
    for (const anchor of [...links, ...spatialLinks]) anchor.addEventListener('click', trackAnchor, { signal });
    byId('rail-search').addEventListener('click', () => byId('search-input').focus({ preventScroll: true }), { signal });
    addEventListener('scroll', schedule, { passive: true, signal });
    addEventListener('scrollend', releaseIntent, { signal });
    addEventListener('wheel', releaseIntent, { passive: true, signal });
    addEventListener('touchstart', releaseIntent, { passive: true, signal });
    addEventListener('hashchange', schedule, { signal });
    motionPreference.addEventListener('change', () => { if (current) retarget(current, true); }, { signal });
    size.observe(header);
    size.observe(nav);
    size.observe(hero);
    document.fonts.ready.then(() => { if (!signal.aborted && current) retarget(current, true); });
    update();
    addEventListener('pagehide', event => {
        if (event.persisted) return;
        lifecycle.abort();
        size.disconnect();
        cancelAnimationFrame(updateFrame);
        cancelAnimationFrame(lensFrame);
    }, { signal });
}

function initOpticalMaterials() {
    const surfaces = [...document.querySelectorAll('[data-optic="dock"], [data-optic="clear"], [data-optic="lens"], [data-optic="reader"]')];
    const ns = 'http://www.w3.org/2000/svg';
    const abort = new AbortController();
    const { signal } = abort;
    const sheet = document.createElementNS(ns, 'svg');
    sheet.setAttribute('class', 'icon-definitions');
    sheet.setAttribute('aria-hidden', 'true');
    const defs = document.createElementNS(ns, 'defs');
    sheet.append(defs);
    const enableMaps = false;
    if (enableMaps) document.body.append(sheet);
    const maps = new Map();
    const queue = new Set();
    let resizeFrame, pointFrame, lastPoint, illuminated;

    function createMap(element) {
        const w = element.offsetWidth, h = element.offsetHeight;
        if (w < 5 || h < 5) return;
        const radius = parseFloat(getComputedStyle(element).borderTopLeftRadius) || 15;
        const variant = element.dataset.optic || 'dock';
        const isActive = variant === 'lens';
        const factor = Math.min(1, 380 / Math.max(w, h));
        const width = Math.max(3, Math.round(w * factor)), height = Math.max(3, Math.round(h * factor));
        const key = [width, height, w, h, Math.round(radius * 2) / 2, variant].join(':');
        const previous = maps.get(element);
        if (previous?.key === key) return;

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) return;
        const data = context.createImageData(width, height);
        const centerX = (width - 1) / 2, centerY = (height - 1) / 2;
        const r = Math.min(centerX, centerY, radius * factor);
        const bevel = Math.min((isActive ? 9 : 12) * factor, Math.min(centerX, centerY) * .66);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const dx = x - centerX, dy = y - centerY;
                const qx = Math.abs(dx) - (centerX - r), qy = Math.abs(dy) - (centerY - r);
                const u = Math.max(qx, 0), v = Math.max(qy, 0), normal = Math.hypot(u, v);
                const t = (r - normal - Math.min(Math.max(qx, qy), 0)) / bevel;
                // The curved edge's incidence is refracted from air into glass. The flat core is neutral.
                let power = 0;
                if (t > 0 && t < 1) {
                    const incidence = Math.acos(Math.sqrt(t * (2 - t)));
                    const transmission = Math.asin(Math.sin(incidence) / 1.48);
                    power = Math.tan(incidence - transmission) * 106 * Math.min(1, t * 5);
                }
                const nx = Math.sign(dx) * (normal ? u / normal : Number(qx > qy));
                const ny = Math.sign(dy) * (normal ? v / normal : Number(qy >= qx));
                const i = (y * width + x) * 4;
                data.data[i] = 128 - nx * power;
                data.data[i + 1] = 128 - ny * power;
                data.data[i + 2] = 128;
                data.data[i + 3] = 255;
            }
        }
        context.putImageData(data, 0, 0);
        const id = previous?.node.id || 'optic-bevel-' + maps.size;
        const filter = document.createElementNS(ns, 'filter');
        filter.id = id;
        for (const [name, value] of Object.entries({ x: '0%', y: '0%', width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' })) filter.setAttribute(name, value);
        const texture = document.createElementNS(ns, 'feImage');
        texture.setAttribute('href', canvas.toDataURL('image/png'));
        texture.setAttribute('preserveAspectRatio', 'none');
        texture.setAttribute('width', String(w));
        texture.setAttribute('height', String(h));
        texture.setAttribute('result', 'bevel');
        filter.append(texture);
        const baseScale = isActive ? 24 : variant === 'reader' ? 11 : 18;
        const disperse = variant !== 'reader';
        const svgEl = (tag, attrs) => {
            const node = document.createElementNS(ns, tag);
            for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
            return node;
        };
        if (disperse) {
            // Subtle edge-only chromatic dispersion (neutral 128 interior remains razor sharp).
            const spread = isActive ? 2 : 1.25;
            filter.append(
                svgEl('feDisplacementMap', { in: 'SourceGraphic', in2: 'bevel', scale: (baseScale + spread).toFixed(1), xChannelSelector: 'R', yChannelSelector: 'G', result: 'dispR' }),
                svgEl('feColorMatrix', { in: 'dispR', type: 'matrix', values: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', result: 'chR' }),
                svgEl('feDisplacementMap', { in: 'SourceGraphic', in2: 'bevel', scale: baseScale.toFixed(1), xChannelSelector: 'R', yChannelSelector: 'G', result: 'dispG' }),
                svgEl('feColorMatrix', { in: 'dispG', type: 'matrix', values: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', result: 'chG' }),
                svgEl('feDisplacementMap', { in: 'SourceGraphic', in2: 'bevel', scale: Math.max(0, baseScale - spread).toFixed(1), xChannelSelector: 'R', yChannelSelector: 'G', result: 'dispB' }),
                svgEl('feColorMatrix', { in: 'dispB', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', result: 'chB' }),
                svgEl('feBlend', { in: 'chR', in2: 'chG', mode: 'screen', result: 'chRG' }),
                svgEl('feBlend', { in: 'chRG', in2: 'chB', mode: 'screen' })
            );
        } else {
            filter.append(svgEl('feDisplacementMap', { in: 'SourceGraphic', in2: 'bevel', scale: baseScale, xChannelSelector: 'R', yChannelSelector: 'G' }));
        }
        if (previous) previous.node.replaceWith(filter);
        else defs.append(filter);
        maps.set(element, { key, node: filter });
        element.style.setProperty('--refraction-map', `url(#${id})`);
        element.dataset.opticalMap = id;
    }
    function resize(entries) {
        for (const entry of entries) queue.add(entry.target);
        if (resizeFrame) return;
        resizeFrame = requestAnimationFrame(() => {
            resizeFrame = 0;
            for (const el of queue) createMap(el);
            queue.clear();
        });
    }
    const sizes = new ResizeObserver(resize);
    if (enableMaps) surfaces.forEach(s => sizes.observe(s));

    function clearLight() {
        illuminated?.style.removeProperty('--optic-x');
        illuminated?.style.removeProperty('--optic-y');
        illuminated?.removeAttribute('data-lit');
        illuminated = null;
    }
    function point(event) {
        const modal = topModalId();
        if (event.pointerType === 'touch' || motionPreference.matches || !finePointer.matches) return;
        if (modal && !byId(modal)?.contains(event.target)) return;
        lastPoint = event;
        if (pointFrame) return;
        pointFrame = requestAnimationFrame(() => {
            pointFrame = 0;
            const target = lastPoint.target.closest('[data-optic]');
            if (illuminated !== target) clearLight();
            if (!target) return;
            illuminated = target;
            const box = target.getBoundingClientRect();
            if (!box.width || !box.height) return;
            const x = Math.max(0, Math.min(100, (lastPoint.clientX - box.left) / box.width * 100));
            const y = Math.max(0, Math.min(100, (lastPoint.clientY - box.top) / box.height * 100));
            target.style.setProperty('--optic-x', `${x.toFixed(1)}%`);
            target.style.setProperty('--optic-y', `${y.toFixed(1)}%`);
            target.setAttribute('data-lit', '');
        });
    }
    document.addEventListener('pointermove', point, { passive: true, signal });
    document.addEventListener('pointerout', e => { if (!e.relatedTarget) clearLight(); }, { signal });
    motionPreference.addEventListener('change', clearLight, { signal });
    document.addEventListener('visibilitychange', clearLight, { signal });
    addEventListener('pagehide', event => {
        if (event.persisted) return;
        abort.abort();
        sizes.disconnect();
        cancelAnimationFrame(resizeFrame);
        cancelAnimationFrame(pointFrame);
        sheet.remove();
        clearLight();
    }, { signal });
}

let editionReveal;

function revealEdition(source, show) {
    if (!source || topModalId() || motionPreference.matches || !document.startViewTransition || editionReveal) return show();

    let destination;
    document.documentElement.classList.add('edition-reveal');
    source.style.viewTransitionName = 'txk-edition';
    editionReveal = document.startViewTransition(() => {
        source.style.removeProperty('view-transition-name');
        destination = show();
        if (destination) destination.style.viewTransitionName = 'txk-edition';
    });
    editionReveal.finished.catch(() => {}).finally(() => {
        source.style.removeProperty('view-transition-name');
        destination?.style.removeProperty('view-transition-name');
        document.documentElement.classList.remove('edition-reveal');
        editionReveal = null;
    });
}

const editorialAccents = new WeakMap();
function playEditorialAccent(element, kind = 'reveal', direction = 1) {
    if (!element || !element.animate || motionPreference.matches || document.hidden) return;
    editorialAccents.get(element)?.cancel();
    const variants = {
        reveal: [{ opacity: .54, translate: `${direction * 9}px 0` }, { opacity: 1, translate: 'none' }],
        drawer: [{ opacity: .42, translate: '0 7px' }, { opacity: 1, translate: 'none' }],
        confirmation: [{ opacity: .62 }, { opacity: 1 }],
        detail: [{ opacity: .50, translate: '0 6px' }, { opacity: 1, translate: 'none' }]
    };
    const animation = element.animate(variants[kind] || variants.reveal, {
        duration: kind === 'confirmation' ? 190 : 300,
        easing: 'cubic-bezier(.2,.8,.23,1)'
    });
    editorialAccents.set(element, animation);
    animation.finished.catch(() => {}).finally(() => {
        if (editorialAccents.get(element) === animation) editorialAccents.delete(element);
    });
}
function cancelEditorialAccent(element) { if (element) editorialAccents.get(element)?.cancel(); }

function initEditorialMotion() {
    const lifecycle = new AbortController();
    const { signal } = lifecycle;
    const materialArrivals = new Map();
    const watched = new WeakSet();
    const ambient = new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
            target.toggleAttribute('data-in-view', isIntersecting && !document.hidden && !motionPreference.matches && !topModalId());
        }
    }, { threshold: .06 });
    const sections = new IntersectionObserver((entries, watcher) => {
        for (const { target, isIntersecting } of entries) {
            if (!isIntersecting) continue;
            watcher.unobserve(target);
            if (motionPreference.matches) continue;
            const publication = target.matches('.publication-stage');
            const chronicle = target.matches('.timeline-entry--featured,.publication-leaf');
            const arrival = target.animate(
                [{ transform: publication ? 'translateY(16px)' : chronicle ? 'translateX(-8px)' : 'translateY(10px)', opacity: .76 }, { transform: 'none', opacity: 1 }],
                { duration: publication ? 600 : chronicle ? 440 : 380, easing: 'cubic-bezier(.21,.78,.24,1)' }
            );
            materialArrivals.set(target, arrival);
            arrival.finished.catch(() => {}).finally(() => materialArrivals.delete(target));
        }
    }, { rootMargin: '0px 0px -10% 0px', threshold: .1 });
    const arrivalSelector = '.section-illustration,.chronicle-crest,.atmosphere-feature-frame,.colophon-signature,.publication-stage,.publication-leaf,.timeline-entry--featured';
    function register(root) {
        const found = [...root.querySelectorAll(arrivalSelector)];
        if (root.matches?.(arrivalSelector)) found.unshift(root);
        for (const target of found) {
            if (watched.has(target)) continue;
            watched.add(target);
            sections.observe(target);
            if (target.matches('.publication-stage')) ambient.observe(target);
        }
    }
    register(document);
    const additions = new MutationObserver(records => {
        for (const record of records) {
            for (const node of record.addedNodes) if (node.nodeType === 1) register(node);
            for (const node of record.removedNodes) if (node.nodeType === 1) {
                if (node.matches(arrivalSelector)) { sections.unobserve(node); ambient.unobserve(node); }
                node.querySelectorAll(arrivalSelector).forEach(target => { sections.unobserve(target); ambient.unobserve(target); });
            }
        }
    });
    for (const id of ['tx-new-works','updates-timeline','stories-grid']) {
        const root = byId(id);
        if (root) additions.observe(root, { childList: true, subtree: true });
    }
    function syncAmbient() {
        document.querySelectorAll('.publication-stage').forEach(target => {
            const box = target.getBoundingClientRect();
            target.toggleAttribute('data-in-view', !document.hidden && !motionPreference.matches && !topModalId() && box.bottom > 0 && box.top < innerHeight);
        });
    }
    motionPreference.addEventListener('change', syncAmbient, { signal });
    document.addEventListener('visibilitychange', syncAmbient, { signal });
    const modalVisibility = new MutationObserver(syncAmbient);
    modalVisibility.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    const selectedIcons = new MutationObserver(records => {
        if (motionPreference.matches) return;
        for (const { target, oldValue } of records) {
            if (!target.matches('button:not(#reader-bookmark-btn)') || oldValue !== 'false'
                || target.getAttribute('aria-pressed') !== 'true' || !target.getClientRects().length) continue;
            const icon = target.querySelector(':scope > .sculpture, :scope > .action-illustration, :scope > .live-icon > img');
            if (!icon) {
                if (!target.closest('.mast-nav,.spatial-rail')) playEditorialAccent(target.querySelector(':scope > .icon'), 'confirmation');
                continue;
            }
            materialArrivals.get(icon)?.cancel();
            const pulse = icon.animate([
                { transform: 'translateY(1px) scale(.91)', opacity: .76 },
                { transform: 'translateY(-2px) scale(1.08)', opacity: 1, offset:.62 },
                { transform: 'none', opacity: 1 }
            ], { duration: 260, easing: getComputedStyle(icon).getPropertyValue('--ease-surface').trim() });
            materialArrivals.set(icon, pulse);
            pulse.finished.catch(() => {}).finally(() => {
                if (materialArrivals.get(icon) === pulse) materialArrivals.delete(icon);
            });
        }
    });
    selectedIcons.observe(document.body, { subtree:true, attributes:true, attributeOldValue:true, attributeFilter:['aria-pressed'] });
    if (!motionPreference.matches && scrollY < 65 && (!location.hash || location.hash === '#hero')) {
        const targets = ['.hero-identity', '.hero-cover-drift', '.hero-edition', '.hero-controls'];
        targets.forEach((selector, i) => {
            const el = document.querySelector(selector);
            const cover = el.matches('.hero-cover-drift');
            const intro = el.animate(
                [{ transform: `translateY(${cover ? 17 : 11}px)`, opacity: cover ? 1 : .84 },
                 { transform: 'translateY(0)', opacity: 1 }],
                { duration: cover ? 680 : 465, delay: i * 29, easing: 'cubic-bezier(.22,.8,.23,1)' }
            );
            motionPreference.addEventListener('change', () => intro.cancel(), { once: true, signal });
        });
    }

    const frame = document.querySelector('.hero-prism');
    const book = frame.querySelector('.hero-cover-tilt');
    let movement, wantedX = 0, wantedY = 0, x = 0, y = 0;
    function advance() {
        movement = 0;
        x += (wantedX - x) * .24;
        y += (wantedY - y) * .24;
        book.style.transform = `translate3d(${(x * 11).toFixed(2)}px,${(y * 7).toFixed(2)}px,0) rotateX(${(-y * 9).toFixed(2)}deg) rotateY(${(x * 13).toFixed(2)}deg)`;
        book.style.setProperty('--book-sheen-x', `${(50 + x * 62).toFixed(1)}%`);
        book.style.setProperty('--book-sheen-y', `${(38 + y * 58).toFixed(1)}%`);
        if (Math.abs(wantedX - x) + Math.abs(wantedY - y) > .015) movement = requestAnimationFrame(advance);
    }
    function apply() { if (!movement) movement = requestAnimationFrame(advance); }
    frame.addEventListener('pointermove', e => {
        if (!finePointer.matches || e.pointerType === 'touch' || motionPreference.matches || topModalId()) return;
        const rect = frame.getBoundingClientRect();
        wantedX = (e.clientX - rect.left) / rect.width - .5;
        wantedY = (e.clientY - rect.top) / rect.height - .5;
        apply();
    }, { passive: true, signal });
    frame.addEventListener('pointerleave', () => { wantedX = wantedY = 0; apply(); }, { signal });
    // Delegated pointer-reactive 3D tilt for signature publication showcase book.
    const pubRoot = byId('tx-new-works');
    if (pubRoot) {
        let pubFrame = 0, pubEl = null, ptx = 0, pty = 0;
        pubRoot.addEventListener('pointermove', e => {
            if (!finePointer.matches || e.pointerType === 'touch' || motionPreference.matches || topModalId()) return;
            const stage = e.target.closest('.publication-book-display');
            if (!stage) return;
            const cover = stage.querySelector('.publication-book');
            if (!cover) return;
            const rect = stage.getBoundingClientRect();
            ptx = (e.clientX - rect.left) / rect.width - .5;
            pty = (e.clientY - rect.top) / rect.height - .5;
            pubEl = cover;
            if (!pubFrame) pubFrame = requestAnimationFrame(() => {
                pubFrame = 0;
                pubEl?.style.setProperty('--pub-rx', `${(-pty * 8).toFixed(2)}deg`);
                pubEl?.style.setProperty('--pub-ry', `${(ptx * 11).toFixed(2)}deg`);
            });
        }, { passive: true, signal });
        pubRoot.addEventListener('pointerout', e => {
            const stage = e.target.closest('.publication-book-display');
            if (stage && !stage.contains(e.relatedTarget)) {
                const cover = stage.querySelector('.publication-book');
                cover?.style.removeProperty('--pub-rx');
                cover?.style.removeProperty('--pub-ry');
            }
        }, { signal });
    }
    function reset() {
        cancelAnimationFrame(movement);
        movement = x = y = wantedX = wantedY = 0;
        book.style.removeProperty('transform');
        for (const arrival of materialArrivals.values()) arrival.cancel();
    }
    motionPreference.addEventListener('change', reset, { signal });
    document.addEventListener('visibilitychange', reset, { signal });
    addEventListener('pagehide', event => {
        if (!event.persisted) { reset(); sections.disconnect(); ambient.disconnect(); additions.disconnect(); modalVisibility.disconnect(); selectedIcons.disconnect(); lifecycle.abort(); }
    }, { signal });
}

;(function txkSyncHtmlStateClasses() {
    const root = document.documentElement;
    function sync() {
        const reader = document.getElementById('reader-modal');
        const studio = document.getElementById('studio-modal');
        const localStudio = document.getElementById('local-studio-modal');
        const dock = document.getElementById('ocean-dock-panel');
        const mini = document.getElementById('txk-mini-player');
        const readerOpen = !!(reader && (reader.classList.contains('open') || reader.classList.contains('is-open')));
        const studioOpen = !!(studio && (studio.classList.contains('open') || studio.classList.contains('is-open')));
        const localOpen = !!(localStudio && (localStudio.classList.contains('open') || localStudio.classList.contains('is-open')));
        const dockOpen = !!(dock && dock.open) || document.body.classList.contains('has-ocean-dock');
        const anySpatialOpen = !!document.querySelector('.spatial-modal.open, .spatial-modal.is-open');
        const miniOpen = !!(mini && !mini.hidden);
        const zen = !!(reader && reader.getAttribute('data-zen-mode') === 'true');
        root.classList.toggle('txk-reader-open', readerOpen);
        root.classList.toggle('txk-dock-open', dockOpen);
        root.classList.toggle('txk-mini-open', miniOpen);
        root.classList.toggle('txk-zen-mode', zen);
        root.classList.toggle('txk-modal-open', readerOpen || studioOpen || localOpen || dockOpen || anySpatialOpen);
    }
    let raf = 0;
    const sched = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; sync(); }); };
    window.addEventListener('DOMContentLoaded', () => {
        sync();
        const targets = [
            document.body,
            document.getElementById('reader-modal'),
            document.getElementById('studio-modal'),
            document.getElementById('local-studio-modal'),
            document.getElementById('ocean-dock-panel'),
            document.getElementById('txk-mini-player'),
            document.getElementById('account-modal'),
            document.getElementById('confirm-modal')
        ].filter(Boolean);
        const mo = new MutationObserver(sched);
        for (const el of targets) {
            mo.observe(el, { attributes: true, attributeFilter: ['class', 'open', 'hidden', 'data-zen-mode'] });
        }
    });
    globalThis.txkSyncHtmlStateClasses = sync;
})();
