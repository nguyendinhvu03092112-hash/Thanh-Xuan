const verifiedWorldScenes = globalThis.TXK_VERIFIED_WORLDS || [];
const DEFAULT_SCENE = verifiedWorldScenes[0]?.id || 'pearl-atlantic';
const FAVORITE_SCENES = 'thanhxuanky_favorite_scenes_v1';
const WORLD_SETTINGS = 'thanhxuanky_world_v1';
const ATMOSPHERE_PRESETS = 'thanhxuanky_atmosphere_presets_v1';
let sceneSequence = 0;
let previewSequence = 0;
let previewPending = null;
let previewFailedUrl = '';
const preloadedScenes = new Set();
let sceneTransition = null;
let galleryOpener = null;
let sceneIssue = '';
let originalPhotoId = '';
let sceneFilter = 'featured';
let pendingWorldRenderer = 0;
let worldRendererUnavailable = false;
const WEBGL_UNAVAILABLE_NOTICE = 'Thiết bị chưa mở được WebGL. Đang hiển thị bản xem trước chuyên biệt 3D.';
let worldChoice = WORLD_SCENES[0].id;
let worldLighting = 1;
let worldMotion = 1;

const worldPosterCache = new Map();
const WORLD_3D_CHROMATIC_MAP = {
    sapphire: 'alpine-sapphire',
    pelagic: 'royal-ocean',
    tidal: 'golden-nostalgia',
    karst: 'emerald-paradise',
    'salt-mist': 'iridescent-atmosphere',
    'cloud-valley': 'rose-quartz-reverie',
    moonwater: 'electric-moonwater'
};

function currentWorld() {
    return WORLD_SCENES.find(world => world.id === worldChoice) || WORLD_SCENES[0];
}

function worldRgbHex(vec = [0.1, 0.2, 0.35], boost = 1) {
    return '#' + [0, 1, 2].map(i => {
        const c = Math.max(0, Math.min(255, Math.round((vec[i] ?? 0) * 255 * boost)));
        return c.toString(16).padStart(2, '0');
    }).join('');
}

function buildWorldSvgPoster(world) {
    const high = worldRgbHex(world.high);
    const haze = worldRgbHex(world.haze);
    const sun = worldRgbHex(world.suncolor);
    const shallow = worldRgbHex(world.shallow);
    const deep = worldRgbHex(world.deep);
    const sx = Math.max(80, Math.min(560, Math.round((0.5 + (world.sun?.[0] ?? 0.4) * 0.42) * 640)));
    const sy = Math.max(44, Math.min(182, Math.round((0.52 - (world.sun?.[1] ?? 0.16) * 0.72) * 360)));
    const horizon = 194;
    let silhouette = '';
    if (world.style === 2) {
        silhouette = `<path d="M0 ${horizon} L0 166 Q48 134 94 168 L134 194 Z M392 ${horizon} Q432 118 474 154 Q504 128 544 166 L588 ${horizon} Z" fill="${deep}" fill-opacity="0.72"/>`;
    } else if (world.style === 4) {
        silhouette = `<path d="M0 ${horizon} L0 142 L112 96 L236 154 L368 88 L508 148 L640 112 L640 ${horizon} Z" fill="${high}" fill-opacity="0.62"/><path d="M0 ${horizon} L76 146 L204 176 L338 132 L476 172 L640 138 L640 ${horizon} Z" fill="${deep}" fill-opacity="0.76"/>`;
    } else if (world.style === 6 || world.style === 5) {
        silhouette = `<path d="M416 ${horizon} Q488 152 566 168 L640 158 L640 ${horizon} Z" fill="${deep}" fill-opacity="0.74"/>`;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="640" height="360">` +
        `<defs>` +
        `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${high}"/><stop offset="100%" stop-color="${haze}"/></linearGradient>` +
        `<radialGradient id="glow" cx="${(sx / 640).toFixed(3)}" cy="${(sy / 360).toFixed(3)}" r="0.48"><stop offset="0%" stop-color="${sun}" stop-opacity="0.92"/><stop offset="38%" stop-color="${sun}" stop-opacity="0.32"/><stop offset="100%" stop-color="${haze}" stop-opacity="0"/></radialGradient>` +
        `<linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${shallow}"/><stop offset="48%" stop-color="${worldRgbHex(world.shallow, 0.78)}"/><stop offset="100%" stop-color="${deep}"/></linearGradient>` +
        `<radialGradient id="path" cx="${(sx / 640).toFixed(3)}" cy="0.02" r="0.65"><stop offset="0%" stop-color="${sun}" stop-opacity="0.68"/><stop offset="45%" stop-color="${sun}" stop-opacity="0.16"/><stop offset="100%" stop-color="${deep}" stop-opacity="0"/></radialGradient>` +
        `</defs>` +
        `<rect width="640" height="${horizon}" fill="url(#sky)"/>` +
        `<rect width="640" height="${horizon + 24}" fill="url(#glow)"/>` +
        `<circle cx="${sx}" cy="${sy}" r="${world.id === 'moonwater' ? 16 : 22}" fill="${sun}" fill-opacity="0.94"/>` +
        silhouette +
        `<rect y="${horizon}" width="640" height="${360 - horizon}" fill="url(#sea)"/>` +
        `<rect y="${horizon}" width="640" height="${360 - horizon}" fill="url(#path)"/>` +
        `<g stroke="${sun}" stroke-linecap="round" opacity="0.46">` +
        `<line x1="${sx - 44}" y1="${horizon + 12}" x2="${sx + 44}" y2="${horizon + 12}" stroke-width="1.8"/>` +
        `<line x1="${sx - 64}" y1="${horizon + 28}" x2="${sx + 64}" y2="${horizon + 28}" stroke-width="1.5"/>` +
        `<line x1="${sx - 86}" y1="${horizon + 52}" x2="${sx + 86}" y2="${horizon + 52}" stroke-width="1.3"/>` +
        `<line x1="${sx - 112}" y1="${horizon + 86}" x2="${sx + 112}" y2="${horizon + 86}" stroke-width="1.1"/>` +
        `</g></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function worldPoster(world = currentWorld()) {
    const target = WORLD_SCENES.find(item => item.id === world?.id) || world || WORLD_SCENES[0];
    const cacheKey = target.id || 'sapphire';
    if (worldPosterCache.has(cacheKey)) return worldPosterCache.get(cacheKey);
    let dataUrl = '';
    try {
        if (typeof document !== 'undefined') {
            const canvas = document.createElement('canvas');
            canvas.width = 640;
            canvas.height = 360;
            const ctx = canvas.getContext?.('2d');
            if (ctx && typeof ctx.createLinearGradient === 'function') {
                const w = 640, h = 360, horizon = 194;
                const high = worldRgbHex(target.high), haze = worldRgbHex(target.haze);
                const sun = worldRgbHex(target.suncolor), shallow = worldRgbHex(target.shallow), deep = worldRgbHex(target.deep);
                const sx = Math.max(80, Math.min(560, (0.5 + (target.sun?.[0] ?? 0.4) * 0.42) * w));
                const sy = Math.max(44, Math.min(182, (0.52 - (target.sun?.[1] ?? 0.16) * 0.72) * h));

                const skyGrad = ctx.createLinearGradient(0, 0, 0, horizon);
                skyGrad.addColorStop(0, high);
                skyGrad.addColorStop(1, haze);
                ctx.fillStyle = skyGrad;
                ctx.fillRect(0, 0, w, horizon);

                const sunGlow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 230);
                sunGlow.addColorStop(0, sun);
                sunGlow.addColorStop(0.28, sun + '88');
                sunGlow.addColorStop(1, haze + '00');
                ctx.fillStyle = sunGlow;
                ctx.fillRect(0, 0, w, horizon + 12);

                ctx.fillStyle = sun;
                ctx.beginPath();
                ctx.arc(sx, sy, target.id === 'moonwater' ? 14 : 19, 0, Math.PI * 2);
                ctx.fill();

                // Landforms matching shader style (karst cliffs, cloud valley mountains, sapphire headland)
                ctx.fillStyle = deep;
                if (target.style === 2) {
                    ctx.globalAlpha = 0.78;
                    ctx.beginPath();
                    ctx.moveTo(0, horizon); ctx.lineTo(0, 162); ctx.quadraticCurveTo(54, 126, 118, horizon); ctx.fill();
                    ctx.beginPath();
                    ctx.moveTo(386, horizon); ctx.quadraticCurveTo(436, 112, 482, 156); ctx.quadraticCurveTo(520, 124, 578, horizon); ctx.fill();
                    ctx.globalAlpha = 1;
                } else if (target.style === 4) {
                    ctx.globalAlpha = 0.55;
                    ctx.beginPath();
                    ctx.moveTo(0, horizon); ctx.lineTo(0, 138); ctx.lineTo(126, 92); ctx.lineTo(252, 152); ctx.lineTo(382, 86); ctx.lineTo(522, 146); ctx.lineTo(w, 108); ctx.lineTo(w, horizon); ctx.fill();
                    ctx.globalAlpha = 0.82;
                    ctx.beginPath();
                    ctx.moveTo(0, horizon); ctx.lineTo(94, 146); ctx.lineTo(214, 178); ctx.lineTo(352, 132); ctx.lineTo(492, 172); ctx.lineTo(w, 142); ctx.lineTo(w, horizon); ctx.fill();
                    ctx.globalAlpha = 1;
                } else if (target.style === 6 || target.style === 5) {
                    ctx.globalAlpha = 0.76;
                    ctx.beginPath();
                    ctx.moveTo(410, horizon); ctx.quadraticCurveTo(492, 152, 574, 168); ctx.lineTo(w, 156); ctx.lineTo(w, horizon); ctx.fill();
                    ctx.globalAlpha = 1;
                }

                const seaGrad = ctx.createLinearGradient(0, horizon, 0, h);
                seaGrad.addColorStop(0, shallow);
                seaGrad.addColorStop(0.45, worldRgbHex(target.shallow, 0.76));
                seaGrad.addColorStop(1, deep);
                ctx.fillStyle = seaGrad;
                ctx.fillRect(0, horizon, w, h - horizon);

                const specGrad = ctx.createRadialGradient(sx, horizon + 8, 6, sx, horizon + 46, 220);
                specGrad.addColorStop(0, sun + 'aa');
                specGrad.addColorStop(0.45, sun + '33');
                specGrad.addColorStop(1, deep + '00');
                ctx.fillStyle = specGrad;
                ctx.fillRect(0, horizon, w, h - horizon);

                ctx.strokeStyle = sun + '7a';
                for (let row = 0; row < 18; row++) {
                    const t = row / 18;
                    const y = horizon + 5 + t * t * (h - horizon - 10);
                    const span = 26 + t * 145;
                    const jitter = Math.sin(row * 2.7 + (target.style || 0)) * (10 + t * 18);
                    ctx.lineWidth = 0.9 + t * 1.4;
                    ctx.beginPath();
                    ctx.moveTo(sx - span + jitter, y);
                    ctx.lineTo(sx + span + jitter, y);
                    ctx.stroke();
                }
                const png = canvas.toDataURL('image/png');
                if (typeof png === 'string' && png.startsWith('data:image/png')) dataUrl = png;
            }
        }
    } catch {}
    if (!dataUrl) dataUrl = buildWorldSvgPoster(target);
    worldPosterCache.set(cacheKey, dataUrl);
    return dataUrl;
}

function prepareSceneCatalogue() {
    if (verifiedWorldScenes.length) {
        const rgb = color => color.slice(1).match(/../g).map(value => parseInt(value,16));
        const assetUrl = (path, revision) => {
            const asset = txAsset(path);
            return asset === path ? `${path}?v=${revision}` : asset;
        };
        const rebuilt = verifiedWorldScenes.map(scene => {
            const [,light,sky,water,deep] = scene.palette;
            const normalized = color => rgb(color).map(channel => channel / 255);
            return { ...scene, tone: 'night', warm: rgb(light), cool: rgb(water),
                light3D: { high: normalized(sky), haze: normalized(light), suncolor: normalized(light),
                    deep: normalized(deep), shallow: normalized(water) },
                asset: assetUrl(scene.asset, scene.assetRevision), thumb: assetUrl(scene.thumb, scene.thumbRevision) };
        });
        SCENE_THEMES.splice(0, SCENE_THEMES.length, ...rebuilt);
        return;
    }
    const photos = Object.keys(CHROMATIC_WORLDS).map(id => curatedOceanPhotos.find(photo => photo.id === id))
        .filter(Boolean).map(photo => ({ ...photo, label:CHROMATIC_WORLDS[photo.id][0], asset:txAsset(photo.asset),thumb:txAsset(photo.thumb) }));
    SCENE_THEMES.splice(0, SCENE_THEMES.length, ...photos);
}

function sceneFavorites() {
    const stored = readLocal(FAVORITE_SCENES, []);
    return Array.isArray(stored) ? [...new Set(stored.map(key => PHOTOGRAPH_ALIASES[key] || key))] : [];
}

function chosenEnvironment() {
    if (backdropMode === 'webgl') {
        const world = currentWorld(), poster = worldPoster(world);
        return {
            ...world,
            mode: 'webgl',
            is3D: true,
            key: 'world:' + world.id,
            url: poster,
            asset: poster,
            thumb: poster,
            position: '50% 50%'
        };
    }
    const full = originalPhotoId === oceanPalette.id && oceanPalette.original;
    return { ...oceanPalette, mode: 'photo', is3D: false, key: oceanPalette.id, label: customOceanPhotoUrl ? 'Ảnh riêng' : oceanPalette.label,
        url: customOceanPhotoUrl || full || oceanPalette.asset, thumb: customOceanPhotoUrl || oceanPalette.thumb,
        position: customOceanPhotoUrl ? '50% 50%' : oceanPalette.position };
}

function applyOceanPhotoBackdrop() {
    const stage = byId('ocean-stage'), layer = byId('ocean-photo-layer'), image = byId('ocean-photo-img');
    const gl = placeOceanCanvas();
    const token = ++sceneSequence;
    const scene = chosenEnvironment();
    const previousPosition = getComputedStyle(image).objectPosition;

    function palette() {
        const isWebGL = backdropMode === 'webgl';
        document.body.dataset.scene = isWebGL ? ('world-' + scene.id) : (verifiedWorldScenes.length ? oceanPalette.id : scene.id);
        document.body.dataset.heroTone = (isWebGL || !customOceanPhotoUrl) && scene.tone || 'night';
        const root = document.documentElement;
        let pearl, light, sky, water, deep;
        if (isWebGL) {
            pearl = '#EEF4FA';
            light = worldRgbHex(scene.suncolor);
            sky = worldRgbHex(scene.haze);
            water = worldRgbHex(scene.shallow);
            deep = worldRgbHex(scene.deep);
        } else if (verifiedWorldScenes.length) {
            [pearl, light, sky, water, deep] = oceanPalette.palette;
        } else {
            const paletteKey = scene.id;
            [pearl, light, sky, water, deep] = (CHROMATIC_WORLDS[paletteKey] || CHROMATIC_WORLDS[DEFAULT_SCENE]).slice(1);
        }
        const atmosphere = isWebGL ? scene : (verifiedWorldScenes.length ? oceanPalette : scene);
        root.style.setProperty('--world-pearl', pearl);
        root.style.setProperty('--world-light', light);
        root.style.setProperty('--world-sky', sky);
        root.style.setProperty('--world-water', water);
        root.style.setProperty('--world-deep', deep);
        root.style.setProperty('--scene-warm', atmosphere.warm.join(' '));
        root.style.setProperty('--scene-cool', atmosphere.cool.join(' '));
        root.style.setProperty('--scene-field', `rgb(${atmosphere.cool.join(' ')})`);
        root.style.setProperty('--scene-glow', `rgb(${(atmosphere.accent || atmosphere.warm).join(' ')})`);
        const families = globalThis.TXK_CHROMATIC_FAMILIES;
        const map = globalThis.TXK_SCENE_CHROMATICS;
        if (families && map) {
            const fKey = isWebGL
                ? (WORLD_3D_CHROMATIC_MAP[scene.id] || map[scene.key] || 'alpine-sapphire')
                : (map[scene.key] || map[verifiedWorldScenes.length ? oceanPalette.id : scene.id] || 'iridescent-atmosphere');
            const fam = families[fKey] || families['iridescent-atmosphere'];
            if (fam) {
                root.dataset.chromaticFamily = fKey;
                root.style.setProperty('--ambient-illumination', fam.ambient);
                root.style.setProperty('--ink-primary', fam.inkPrimary);
                root.style.setProperty('--ink-secondary', fam.inkSecondary);
                root.style.setProperty('--accent-primary', fam.accent);
                root.style.setProperty('--metallic-highlight', fam.metallic);
            }
        }
        stage.style.setProperty('--scene-position', scene.position);
    }
    function swap(decoded) {
        if (token !== sceneSequence) return;
        const old = image.complete && image.naturalWidth && !motionPreference.matches ? image : null;
        sceneTransition?.cancel();
        layer.querySelector('.scene-outgoing')?.remove();
        for (const attribute of image.attributes) {
            if (!['src','srcset','style'].includes(attribute.name)) decoded.setAttribute(attribute.name, attribute.value);
        }
        if (old) {
            old.removeAttribute('id');
            old.className = 'scene-outgoing';
            old.style.objectPosition = previousPosition;
            layer.insertBefore(decoded, old);
            const fade = old.animate([{ opacity: 1 }, { opacity: 0 }], {
                duration: 630, easing: 'cubic-bezier(.25,.63,.3,1)'
            });
            sceneTransition = fade;
            fade.finished.catch(() => {}).finally(() => {
                old.remove();
                if (sceneTransition === fade) sceneTransition = null;
            });
        } else image.replaceWith(decoded);
        palette();
        renderSceneDetails();
    }
    if (gl || image.getAttribute('src') === scene.url) {
        palette();
        renderSceneDetails();
    }
    if (image.getAttribute('src') !== scene.url) {
        const decoded = new Image();
        decoded.decoding = 'async';
        decoded.src = scene.url;
        decoded.decode().then(() => swap(decoded), () => {
            if (token !== sceneSequence) return;
            originalPhotoId = '';
            sceneIssue = 'Không đọc được ảnh đã chọn. Đang giữ phong cảnh trước.';
            renderSceneDetails();
        });
    }
    syncOceanRendering();
    refreshSoundscape();
}

function placeOceanCanvas() {
    const stage = byId('ocean-stage'), preview = byId('v9-scene-preview'), canvas = byId('ocean-webgl-canvas');
    const active = Boolean(backdropMode === 'webgl' && oceanRenderer && !oceanRenderer.gl.isContextLost());
    const panelOpen = byId('ocean-dock-panel').open;
    const inPreview = active && panelOpen && !oceanRenderer.software;
    const destination = inPreview ? preview : stage;
    if (canvas.parentElement !== destination) destination.prepend(canvas);
    preview.toggleAttribute('data-live',inPreview);
    stage.classList.toggle('is-webgl',active && !panelOpen);
    byId('ocean-photo-layer').classList.toggle('photo-visible',!active || panelOpen);
    return active;
}

function renderSceneDetails() {
    const preview = byId('v9-scene-preview');
    if (byId('ocean-dock-panel').inert) return;
    if (backdropMode === 'webgl') {
        prepareWorldRenderer(false);
        placeOceanCanvas();
    }
    const scene = chosenEnvironment(), img = preview.querySelector('img'), saved = sceneFavorites();
    const useThumbnail = backdropMode === 'photo' && scene.thumb && matchMedia('(max-width: 800px)').matches;
    const previewImage = backdropMode === 'webgl' ? scene.url : (useThumbnail ? scene.thumb : scene.url);
    const title = byId('scene-preview-title');
    if (previewPending && previewPending.url !== previewImage) {
        ++previewSequence;
        previewPending = null;
    }
    if (previewPending?.url === previewImage) previewPending.label = scene.label;
    if (img.getAttribute('src') === previewImage && img.complete && img.naturalWidth) {
        title.textContent = scene.label;
        preview.removeAttribute('aria-busy');
    } else if (previewPending?.url !== previewImage && previewFailedUrl !== previewImage) {
        const token = ++previewSequence;
        const decoded = new Image();
        previewPending = { url: previewImage, token, label: scene.label };
        preview.setAttribute('aria-busy', 'true');
        decoded.decoding = 'async';
        decoded.src = previewImage;
        decoded.decode().then(() => {
            if (token !== previewSequence || previewPending?.token !== token) return;
            for (const attr of img.attributes) if (attr.name !== 'src') decoded.setAttribute(attr.name, attr.value);
            img.replaceWith(decoded);
            title.textContent = previewPending.label;
            previewPending = null;
            previewFailedUrl = '';
            preview.removeAttribute('aria-busy');
            if (!motionPreference.matches) {
                preview.getAnimations().forEach(animation => animation.cancel());
                preview.animate([{ opacity: .88 }, { opacity: 1 }], {
                    duration: 200, easing: getComputedStyle(preview).getPropertyValue('--ease-surface').trim()
                });
            }
        }, () => {
            if (token !== previewSequence) return;
            previewPending = null;
            previewFailedUrl = previewImage;
            preview.removeAttribute('aria-busy');
            sceneIssue ||= 'Chưa tải được ảnh xem trước. Đang giữ ảnh trước.';
            byId('r3-scene-credit').textContent = sceneIssue;
        });
    } else if (previewFailedUrl === previewImage) preview.removeAttribute('aria-busy');
    const favorite = byId('scene-favorite');
    byId('scene-favorite-label').textContent = saved.includes(scene.key) ? 'Đã lưu' : 'Lưu cảnh';
    favorite.setAttribute('aria-pressed', String(saved.includes(scene.key)));
    const quality = byId('scene-quality');
    const portable = window.TXK_INLINE_ASSETS && ['local','private'].includes(configuredRuntime);
    quality.hidden = !(backdropMode === 'photo' && !customOceanPhotoUrl && portable && scene.native);
    const full = originalPhotoId === scene.id;
    quality.textContent = full ? 'Ảnh ngoại tuyến' : 'Dùng ảnh gốc';
    const photoInfo = customOceanPhotoUrl ? 'Ảnh do bạn chọn · Lưu trên thiết bị'
        : scene.size ? `${scene.description} ${scene.size.join(' × ')} · Tái dựng từ ảnh tham chiếu`
        : [scene.description,full ? `${scene.native.join(' × ')} · Ảnh gốc`
            : portable && scene.portable ? `${scene.portable.join(' × ')} · Ngoại tuyến` : '3840 × 2160'].filter(Boolean).join(' · ');
    byId('r3-scene-credit').textContent = sceneIssue || (backdropMode === 'webgl' ? scene.description : photoInfo);
    for (const button of document.querySelectorAll('[data-scene-btn],[data-world-btn]')) {
        const key = button.dataset.worldBtn ? 'world:' + button.dataset.worldBtn : button.dataset.sceneBtn;
        const on = scene.key === key;
        button.setAttribute('aria-pressed', String(on));
        button.toggleAttribute('data-favorite', saved.includes(key));
    }
    renderWorldResolution();
}

function setSceneTheme(id) {
    const theme = SCENE_THEMES.find(scene => scene.id === id);
    if (!theme) return;
    ++customPhotoRequest;
    if (customOceanPhotoUrl) {
        customOceanPhotoUrl = '';
        idbSet(CUSTOM_OCEAN_BG_KEY, '').then(saved => {
            if (!saved) showToast('Không thể lưu lại lựa chọn ảnh nền.', 'warning');
        });
    }
    oceanPalette = theme;
    previewFailedUrl = '';
    originalPhotoId = '';
    sceneIssue = '';
    writeSetting(SCENE_KEY, id);
    if (verifiedWorldScenes.length) renderSceneDetails();
    applyOceanPhotoBackdrop();
}

function chooseWorld(id) {
    if (!WORLD_SCENES.some(world => world.id === id)) return;
    worldChoice = id;
    writeSetting(WORLD_SETTINGS, id);
    setBackdropMode('webgl', false);
}

function setWorldControls(key, value, persist = true) {
    const fixed = key === 'light'
        ? Math.max(.62, Math.min(1.35, Number(value) || 1))
        : Math.max(0, Math.min(1.2, Number(value) || 0));
    if (key === 'light') worldLighting = fixed;
    else worldMotion = fixed;
    byId('world-' + key).value = fixed;
    if (persist) writeSetting('txk_world_' + key, fixed);
    syncOceanRendering();
}

function updateSceneButtons() {
    for (const mode of ['photo','webgl']) {
        byId('mode-btn-' + mode).setAttribute('aria-pressed', String(backdropMode === mode));
    }
    byId('dock-scenes').hidden = backdropMode !== 'photo';
    byId('world-gallery').hidden = backdropMode !== 'webgl';
    byId('world-settings').hidden = backdropMode !== 'webgl';
    byId('world-resolution').hidden = backdropMode !== 'webgl';
    renderSceneCollection();
    renderSceneDetails();
}

function worldSwatchBackground(world) {
    const toRgb = arr => `rgb(${(arr || [0,0,0]).map(v => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(' ')})`;
    const sx = Math.round((0.5 + (world.sun?.[0] ?? 0.4) * 0.42) * 100);
    const sy = Math.round((0.52 - (world.sun?.[1] ?? 0.16) * 0.65) * 100);
    return `radial-gradient(ellipse 56% 48% at ${sx}% ${sy}%, ${toRgb(world.suncolor)} 0%, transparent 66%), linear-gradient(180deg, ${toRgb(world.high)} 0%, ${toRgb(world.haze)} 49%, ${toRgb(world.shallow)} 53%, ${toRgb(world.deep)} 100%)`;
}

function preloadSceneAsset(id) {
    const scene = SCENE_THEMES.find(item => item.id === id);
    if (!scene?.asset || preloadedScenes.has(scene.asset) || preloadedScenes.size >= 10) return;
    if (navigator.connection?.saveData) return;
    preloadedScenes.add(scene.asset);
    const img = new Image();
    img.decoding = 'async';
    img.src = scene.asset;
}

function addSceneButton(parent, dataset, id, label, thumb, swatch = '') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'scene-chip' + (swatch ? ' scene-chip--world' : '');
    button.dataset[dataset] = id;
    if (thumb) {
        const img = document.createElement('img');
        img.src = thumb; img.alt = ''; img.width = 192; img.height = 108; img.loading = 'lazy'; img.decoding = 'async';
        img.addEventListener('error', () => { img.hidden = true; }, { once: true });
        button.append(img);
    } else if (swatch) {
        button.style.backgroundImage = swatch;
    }
    const title = document.createElement('span');
    title.textContent = label;
    button.append(title);
    parent.append(button);
}

function renderSceneCollection() {
    const saved = sceneFavorites();
    const photo = backdropMode === 'photo';
    const entries = [...byId(photo ? 'dock-scenes' : 'world-gallery').children];
    for (const button of entries) {
        const key = photo ? button.dataset.sceneBtn : 'world:' + button.dataset.worldBtn;
        button.hidden = sceneFilter === 'favorites' && !saved.includes(key);
    }
    byId('scene-empty').hidden = entries.length === 0 || entries.some(button => !button.hidden);
    for (const button of byId('scene-collections').children) {
        button.setAttribute('aria-pressed', String(button.dataset.sceneFilter === sceneFilter));
    }
}

function atmospherePresets() {
    const stored = readLocal(ATMOSPHERE_PRESETS, []);
    return Array.isArray(stored) ? stored.filter(item => item && typeof item.name === 'string' && typeof item.id === 'string') : [];
}

function mountAtmospherePresets() {
    const select = byId('atmosphere-preset-select'), name = byId('atmosphere-name');
    function refresh(id) {
        const stored = atmospherePresets();
        select.replaceChildren(new Option('Chọn cấu hình đã lưu', ''), ...stored.map(item => new Option(item.name, item.id)));
        select.value = stored.some(item => item.id === id) ? id : '';
        byId('atmosphere-apply').disabled = !select.value;
        byId('atmosphere-remove').disabled = !select.value;
    }
    byId('atmosphere-save').addEventListener('click', () => {
        const label = name.value.trim().normalize('NFC'), stored = atmospherePresets();
        if (!label) { name.focus(); return; }
        if (backdropMode === 'photo' && customOceanPhotoUrl) {
            showToast('Hãy chọn cảnh trong bộ sưu tập để lưu cấu hình.', 'warning'); return;
        }
        if (stored.length >= 12 || stored.some(item => item.name.toLocaleLowerCase('vi') === label.toLocaleLowerCase('vi'))) {
            showToast('Hãy dùng tên khác hoặc xóa bớt cấu hình đã lưu.', 'warning'); return;
        }
        const id = newId('atmosphere');
        const item = { id, name: label, mode: backdropMode, photo: oceanPalette.id, world: worldChoice,
            light: worldLighting, motion: worldMotion, quality: oceanQuality,
            volume: Number(readSetting('tx_wave_volume') ?? .65), sound: tx7WaveKind, glass: Number(byId('glass-alpha-slider').value) };
        if (!writeLocal(ATMOSPHERE_PRESETS, [...stored,item])) { showToast('Không lưu được cấu hình.', 'warning'); return; }
        name.value = '';
        refresh(id);
        showToast('Đã lưu cấu hình không gian.', 'success');
    });
    select.addEventListener('change', () => refresh(select.value));
    byId('atmosphere-apply').addEventListener('click', () => {
        const item = atmospherePresets().find(value => value.id === select.value);
        if (!item) return;
        if (customOceanPhotoUrl) {
            showToast('Chọn một ảnh trong bộ sưu tập trước khi áp dụng cấu hình.', 'warning');
            return;
        }
        const photo = PHOTOGRAPH_ALIASES[item.photo] || item.photo;
        setSceneTheme(SCENE_THEMES.some(scene => scene.id === photo) ? photo : DEFAULT_SCENE);
        if (WORLD_SCENES.some(world => world.id === item.world)) {
            worldChoice = item.world;
            writeSetting(WORLD_SETTINGS, worldChoice);
        }
        setWorldControls('light', item.light);
        setWorldControls('motion', item.motion);
        setOceanQuality(item.quality);
        setGlassOpacity(item.glass);
        txWaveVolume(item.volume);
        tx7ChangeWave(item.sound);
        setBackdropMode(item.mode, false);
    });
    byId('atmosphere-remove').addEventListener('click', () => {
        if (writeLocal(ATMOSPHERE_PRESETS, atmospherePresets().filter(item => item.id !== select.value))) refresh('');
    });
    refresh('');
}

let sceneGalleryMounted = false;
function mountOceanGallery() {
    if (sceneGalleryMounted) return;
    sceneGalleryMounted = true;
    const gallery = byId('dock-scenes'), worlds = byId('world-gallery');
    for (const scene of SCENE_THEMES) addSceneButton(gallery, 'sceneBtn', scene.id, scene.label, scene.thumb);
    for (const world of WORLD_SCENES) addSceneButton(worlds, 'worldBtn', world.id, world.label,
        worldPoster(world), worldSwatchBackground(world));
    gallery.addEventListener('pointerover', event => {
        const target = event.target.closest('[data-scene-btn]');
        if (target) preloadSceneAsset(target.dataset.sceneBtn);
    }, { passive: true });
    renderSceneCollection();
    byId('scene-collections').addEventListener('click', event => {
        const filter = event.target.closest('[data-scene-filter]')?.dataset.sceneFilter;
        if (!filter) return;
        sceneFilter = filter;
        renderSceneCollection();
    });
    byId('scene-quality').addEventListener('click', () => {
        if (!navigator.onLine && originalPhotoId !== oceanPalette.id) {
            showToast('Ảnh ngoại tuyến đang hiển thị. Ảnh gốc cần Internet.', 'warning');
            return;
        }
        originalPhotoId = originalPhotoId === oceanPalette.id ? '' : oceanPalette.id;
        sceneIssue = '';
        applyOceanPhotoBackdrop();
    });
    gallery.addEventListener('click', event => {
        const target = event.target.closest('[data-scene-btn]');
        if (target) setSceneTheme(target.dataset.sceneBtn);
    });
    worlds.addEventListener('click', event => {
        const target = event.target.closest('[data-world-btn]');
        if (target) chooseWorld(target.dataset.worldBtn);
    });
    byId('scene-favorite').addEventListener('click', () => {
        const key = chosenEnvironment().key, saved = sceneFavorites();
        if (!writeLocal(FAVORITE_SCENES, saved.includes(key) ? saved.filter(item => item !== key) : [...saved,key])) {
            showToast('Không lưu được cảnh trên thiết bị này.', 'warning');
        }
        renderSceneCollection();
        renderSceneDetails();
    });
    mountAtmospherePresets();
}

function renderMediaCredits() {
    const list = document.createElement('ul'), films = document.createElement('details');
    const filmHeading = document.createElement('summary'), filmList = document.createElement('ul');
    filmHeading.textContent = 'Tư liệu phim biển';
    films.append(filmHeading,filmList);
    const landscapeCredits = verifiedWorldScenes.length ? SCENE_THEMES.map(scene => ({
        label: scene.label, credit: scene.credit || 'Ảnh tham chiếu do người dùng cung cấp', url: scene.sourceUrl
    })) : [...curatedOceanPhotos, ...verifiedPhotos].map(photo => ({
        label: CHROMATIC_WORLDS[photo.id]?.[0] || photo.label, credit: photo.author + ' · ' + photo.license, url: photo.page
    })).concat(verifiedFilms.map(film => ({ label: film.label, credit: film.credit, url: film.source, film:true })));
    for (const item of landscapeCredits) {
        const li = document.createElement('li');
        li.append(item.label + ' · ');
        if (item.url) {
            const source = document.createElement('a');
            source.textContent = item.credit;
            source.href = item.url;
            source.target = '_blank';
            source.rel = 'noopener';
            li.append(source);
        } else {
            li.append(item.credit);
        }
        (item.film ? filmList : list).append(li);
    }
    const info = document.createElement('p');
    info.textContent = verifiedWorldScenes.length
        ? 'Phong cảnh 4K (3840 × 2160) được tái dựng nguyên bản từ mười ảnh tham chiếu (Codex 4006398). Các thế giới biển 3D được kết xuất thời gian thực bằng WebGL. Bộ sân khấu ấn phẩm riêng (Tứ Trụ, Thanh Xuân, Ngân Nga, Sanctuary — 1344 × 756), đồng hồ ký ức pha lê (512 × 512), ấn chương thiên cầu (320 × 320), huy hiệu biên niên (440 × 440), sách kính và bộ biểu tượng điêu khắc là minh họa đồ họa do AI tạo (không phải ảnh chụp thực tế); hoa văn chương là đồ họa vector SVG.'
        : 'Poster minh họa Bình minh Sapphire, sách kính, biểu tượng và minh họa ấn bản được tạo bằng AI. Các thế giới 3D được dựng trong trình duyệt. Ảnh chụp tuyển chọn là tư liệu ảnh thật. Tệp WebP có thể được cắt hoặc thu nhỏ.';
    const audio = document.createElement('p');
    audio.textContent = 'Không gian âm thanh TXK Spatial Audio V2 tổng hợp trực tiếp 7 cảnh âm biển stereo 48 kHz bằng Web Audio API trong trình duyệt. Ba bản thu lưu trữ OGG (Rialto, Apollo Beach và Kalaloch) vẫn được bảo toàn theo giấy phép CC BY / CC BY-SA 4.0.';
    const recordings = [
        ['Rialto · Sea Cow · CC BY-SA 4.0','https://commons.wikimedia.org/wiki/File:Rialto_Beach_Waves_2022.webm'],
        ['Apollo Beach · Trougnouf · CC BY 4.0','https://commons.wikimedia.org/wiki/File:Waves_waving_at_Apollo_Beach_(Canaveral_National_Seashore,_Florida,_GEDC7077).webm'],
        ['Kalaloch · Joe Mabel · CC BY-SA 4.0','https://commons.wikimedia.org/wiki/File:Waves_crashing_on_rocks_off_Beach_4,_Kalaloch_Beach,_Washington_02.webm']
    ];
    const soundSources = document.createElement('ul');
    for (const [label,url] of recordings) {
        const row = document.createElement('li'), link = document.createElement('a');
        link.textContent = label; link.href = url; link.target = '_blank'; link.rel = 'noopener';
        row.append(link); soundSources.append(row);
    }
    const destination = byId('credits-content');
    destination.replaceChildren(info,list,...(verifiedWorldScenes.length ? [] : [films]),audio,soundSources);
    const embedded = byId('embedded-licenses');
    if (embedded) {
        const details = document.createElement('details'), summary = document.createElement('summary');
        summary.textContent = 'Giấy phép font và thư viện';
        details.append(summary,embedded.content.cloneNode(true));
        destination.append(details);
    }
}

function initOceanControls() {
    prepareSceneCatalogue();
    byId('ocean-dock-panel').addEventListener('cancel',event => {
        event.preventDefault();
        toggleOceanDock(false);
    });
    if (verifiedWorldScenes.length) {
        byId('mode-photo-label').textContent = 'Phong cảnh 4K';
        byId('dock-scenes').setAttribute('aria-label','Mười phong cảnh tái dựng');
    } else if (configuredRuntime === 'connected') {
        byId('official-worlds-status').hidden = false;
    } else if (window.TXK_INLINE_ASSETS && ['local','private'].includes(configuredRuntime)) {
        byId('mode-photo-label').textContent = 'Ảnh chụp';
    }
    const oldScene = readSetting(SCENE_KEY) || DEFAULT_SCENE;
    oceanPalette = SCENE_THEMES.find(scene => scene.id === (PHOTOGRAPH_ALIASES[oldScene] || oldScene)) ||
        SCENE_THEMES.find(scene => scene.id === DEFAULT_SCENE);
    worldChoice = readSetting(WORLD_SETTINGS) || worldChoice;
    document.body.dataset.scene = oceanPalette.id;
    byId('solid-glass').checked = readSetting('txk_solid_glass') === 'true';
    function applyTransparency() { document.documentElement.dataset.solidGlass = String(byId('solid-glass').checked); }
    applyTransparency();
    byId('solid-glass').addEventListener('change', () => {
        applyTransparency();
        writeSetting('txk_solid_glass', byId('solid-glass').checked);
    });
    setGlassOpacity(readSetting(GLASS_ALPHA_KEY), false);
    setWorldControls('light', readSetting('txk_world_light') ?? 1, false);
    setWorldControls('motion', readSetting('txk_world_motion') ?? 1, false);
    setOceanQuality(readSetting('txk_ocean_quality'), false);
    initSoundscape();
    const useSapphire = !verifiedWorldScenes.length && oldScene === 'sapphire-dawn';
    if (useSapphire) {
        worldChoice = 'sapphire';
        writeSetting(WORLD_SETTINGS,worldChoice);
        writeSetting(SCENE_KEY,DEFAULT_SCENE);
    }
    setBackdropMode(useSapphire ? 'webgl' : readSetting(BACKDROP_MODE_KEY), false);
    initWorldVisibility();
    renderMediaCredits();

    const canvas = byId('ocean-webgl-canvas');
    canvas.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        sceneIssue = 'Đã mất kết nối đồ họa 3D. Đang hiện ảnh dự phòng.';
        applyOceanPhotoBackdrop();
    });
    canvas.addEventListener('webglcontextrestored', () => {
        oceanRenderer = createOceanRenderer();
        worldRendererUnavailable = !oceanRenderer;
        sceneIssue = worldRendererUnavailable ? WEBGL_UNAVAILABLE_NOTICE : '';
        applyOceanPhotoBackdrop();
    });
    motionPreference.addEventListener('change', () => {
        if (motionPreference.matches) sceneTransition?.cancel();
    });
}

function prepareWorldRenderer(notify = false) {
    if (oceanRenderer || pendingWorldRenderer || worldRendererUnavailable || backdropMode !== 'webgl') return;
    // Compile the 3D shader promptly so live WebGL renders both in Ocean Sanctuary preview and full screen.
    pendingWorldRenderer = setTimeout(() => {
        pendingWorldRenderer = 0;
        if (oceanRenderer || backdropMode !== 'webgl') return;
        oceanRenderer = createOceanRenderer();
        worldRendererUnavailable = !oceanRenderer;
        sceneIssue = worldRendererUnavailable ? WEBGL_UNAVAILABLE_NOTICE : '';
        if (!oceanRenderer && notify) showToast(sceneIssue, 'warning');
        applyOceanPhotoBackdrop();
    }, 32);
}

function setBackdropMode(mode, notify = true) {
    backdropMode = mode === 'webgl' ? 'webgl' : 'photo';
    sceneIssue = backdropMode === 'webgl' && worldRendererUnavailable ? WEBGL_UNAVAILABLE_NOTICE : '';
    writeSetting(BACKDROP_MODE_KEY, backdropMode);
    document.body.dataset.atmosphere = backdropMode;
    updateSceneButtons();
    applyOceanPhotoBackdrop();
    prepareWorldRenderer(notify);
}

function toggleOceanDock(force, opener) {
    const panel = byId('ocean-dock-panel'), trigger = byId('ocean-dock-trigger');
    const current = panel.open;
    const open = typeof force === 'boolean' ? force : !current;
    if (open === current) return;
    if (open) {
        galleryOpener = opener || trigger;
        mountOceanGallery();
        panel.inert = false;
        panel.showModal();
    } else {
        panel.close();
        panel.inert = true;
    }
    document.body.classList.toggle('has-ocean-dock', open);
    for (const control of document.querySelectorAll('[aria-controls="ocean-dock-panel"][aria-expanded]')) {
        control.setAttribute('aria-expanded', String(open));
    }
    if (open) renderSceneDetails();
    else if (!byId('page-surface').inert && galleryOpener?.isConnected) {
        (galleryOpener || trigger).focus({ preventScroll: true });
    }
    placeOceanCanvas();
    if (backdropMode === 'webgl') syncOceanRendering();
    if (!open) prepareWorldRenderer(true);
}
