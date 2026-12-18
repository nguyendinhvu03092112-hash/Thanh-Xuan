// One full-screen renderer serves all procedural worlds. Photos and films use their own decoded media.
const WORLD_PROFILES = {
    low:    { width: 960,  height: 540,  fps: 24, waves: 4 },
    medium: { width: 1920, height: 1080, fps: 30, waves: 5 },
    high:   { width: 2560, height: 1440, fps: 30, waves: 6 },
    ultra:  { width: 3840, height: 2160, fps: 30, waves: 7 }
};
let oceanRenderer = null;
let oceanQuality = 'auto';
let oceanFrame = 0;
let lastOceanFrame = 0;
let worldInView = true;
let worldClock = 0;
let lastWorldDraw;
let slowOceanFrames = 0;
let adaptiveTierPenalty = 0;

function setOceanQuality(value, persist = true) {
    oceanQuality = Object.hasOwn(WORLD_PROFILES, value) ? value : 'auto';
    adaptiveTierPenalty = 0;
    slowOceanFrames = 0;
    byId('r3-ocean-quality').value = oceanQuality;
    if (persist) writeSetting('txk_ocean_quality', oceanQuality);
    lastOceanFrame = 0;
    syncOceanRendering();
}

function worldQuality() {
    if (oceanQuality !== 'auto') return WORLD_PROFILES[oceanQuality];
    if (oceanRenderer.software || (navigator.deviceMemory ?? 4) < 4) return WORLD_PROFILES.low;
    const density = Math.max(innerWidth,innerHeight) * devicePixelRatio;
    const tiers = ['low', 'medium', 'high', 'ultra'];
    let idx = density >= 3200 && (navigator.deviceMemory ?? 8) >= 8 ? 3 : density > 1920 ? 2 : 1;
    idx = Math.max(0, idx - adaptiveTierPenalty);
    return WORLD_PROFILES[tiers[idx]];
}

const WORLD_VERTEX = `
attribute vec2 aPosition;
void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }
`;

const WORLD_FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uResolution;
uniform float uTime, uWorld, uWaves, uLight;
uniform vec3 uHigh, uHaze, uSunColor, uDeep, uShallow;
uniform vec2 uSun;

float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}
float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
               mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
float mist(vec2 p) {
    return .58*noise(p) + .28*noise(p*2.04+2.4) + .14*noise(p*4.61+1.);
}
vec3 skyLight(vec3 ray, vec3 sun) {
    float rayY = max(0.,ray.y);
    float facing = max(0.,dot(ray,sun));
    float mie = .28*pow(facing,uWorld==5.?22.:11.) + .10*pow(facing,3.5)*(1.-smoothstep(0.,.55,rayY));
    float disc = .68*smoothstep(.9982,.9995,facing);
    float horizonGlow = exp(-rayY * 7.5) * (.18 + .26 * pow(facing, 4.));
    vec3 light = mix(uHaze,uHigh,smoothstep(-.06,.58,rayY))
        + uSunColor*(mie + disc)
        + mix(uHaze, uSunColor, .45) * horizonGlow * .38;
    if (uWorld == 6.) {
        float blush = exp(-pow((rayY-.103)*10.,2.)) * (.28+.72*pow(facing,11.));
        light = mix(light,uHaze*.72+uSunColor*.24,blush*.54);
    }
    return light;
}
vec3 sky(vec2 uv, vec3 ray, vec3 sun) {
    float y = max(0.,ray.y);
    vec3 c = skyLight(ray,sun);
    if (uWorld == 5.) {
        vec2 stars = uv * 193.;
        float points = step(.977,hash(floor(stars)))*(1.-smoothstep(.035,.14,length(fract(stars)-.5)));
        c += vec3(.51,.66,.88)*points*min(1.,3.*y);
    }
    vec2 drift = ray.xz / max(.10,y + .24);
    drift *= uWorld == 3. ? vec2(2.6,11.5) : vec2(4.1,4.8);
    float cloud = mist(drift + vec2(uTime * .019,uTime * .006));
    float lit = mist(drift + vec2(.22,uTime * .007));
    vec3 shadow = mix(uHigh,uDeep,.46), light = mix(uHaze,uSunColor,.65);
    float cloudEdge = smoothstep(.42,.74,cloud)*smoothstep(.005,.18,y);
    c = mix(c,mix(shadow,light,smoothstep(.31,.73,lit)),cloudEdge*.7);
    if (uWorld == 6.) c += uSunColor*max(0.,cloudEdge-smoothstep(.45,.78,lit))*.18;
    return c;
}
float ridge(float x, float seed) {
    return .48*noise(vec2(x,seed)) + .34*noise(vec2(x*2.61,seed+9.))
           + .18*noise(vec2(x*6.21,seed+1.7));
}
vec3 alpine(vec2 uv, vec3 sun) {
    vec3 c = sky(uv,normalize(vec3(uv.x,uv.y+.31,1.)),sun);
    for (int j=0;j<5;j++) {
        float layer = float(j);
        float x = uv.x-.066*layer;
        float hills = ridge(x*(2.25+layer*.29),4.1+layer*3.93);
        float basin = smoothstep(.08,.73,abs(x+.11));
        float edge = -.19-layer*.051 + hills*(.28+layer*.055) + basin*(.17+layer*.12);
        float cover = 1.-smoothstep(edge-.002,edge+.003,uv.y);
        float slopes = ridge((x+uv.y*.24)*(8.+1.4*layer),.7+layer);
        float ribs = noise(vec2(x*14.+uv.y*8.,uv.y*16.+layer*8.));
        vec3 rock = mix(uDeep,mix(uShallow,uSunColor,.36),smoothstep(.27,.73,.71*slopes+.29*ribs));
        float snow = smoothstep(.08,.25,uv.y) * smoothstep(.48,.72,slopes);
        rock = mix(rock,uHaze,snow*.56);
        c = mix(c,mix(rock,uHaze,.49-layer*.091),cover);
        float seaOfClouds = mist(vec2(uv.x*3.5+layer*2.-uTime*.028,uv.y*(13.+layer)+layer*1.2));
        float low = -.17-.049*layer + seaOfClouds*.16 - basin*.07;
        float fog = (1.-smoothstep(low-.13,low+.092,uv.y))*smoothstep(.19,.66,seaOfClouds);
        c = mix(c,mix(uShallow,uHaze,.75),fog*.82);
    }
    return c;
}
vec3 shoreline(vec3 color, vec2 world) {
    float shore = world.y+world.x*.48-4.0+.31*sin(world.x*1.29)+.17*noise(world*3.);
    float tide = .34*sin(uTime*.78)+.09*sin(uTime*1.44+world.x*1.3);
    float wet = shore - tide;
    vec3 sand = mix(vec3(.38,.27,.24),vec3(.83,.64,.49),noise(world*15.));
    sand *= .81 + .14*smoothstep(-1.3,-.2,-wet);
    color=mix(sand,color,smoothstep(-.14,.14,wet));
    float broken = noise(world*17. + vec2(uTime*.66,-uTime*.8));
    float crest = pow(.5+.5*sin(shore*6.1-uTime*2.2+noise(world*2.9)*2.3),13.);
    float foam = max((1.-smoothstep(.014,.20,abs(wet)))*(.44+.56*broken),
        crest*smoothstep(.07,.32,wet)*(1.-smoothstep(.72,4.4,wet))*.83);
    return mix(color,vec3(.99,.91,.79),min(.9,foam));
}
vec3 coastShapes(vec3 color, vec2 uv) {
    for(int j=0;j<3;j++) {
        float d=float(j);
        float karst = pow(ridge((uv.x+d*.36)*(2.9+d),7.1+d*17.1),2.5);
        float crest = karst * (.46+.1*d) -.041 - .006*d;
        float cap = 1.-smoothstep(crest-.002,crest+.003,uv.y);
        float base = smoothstep(-.023,-.001,uv.y);
        vec3 jade = mix(uDeep,uHaze,.51-.15*d);
        color=mix(color,jade,cap*base);
    }
    return color;
}
// The same traveling spectrum determines elevation, surface slope and breaking crests.
// Suppress wavelengths smaller than the pixel footprint at the vanishing point.
vec3 waterSurface(vec2 position, float distance) {
    vec3 surface = vec3(0.);
    float calm = uWorld==3.? .28 : uWorld==2.? .55 : uWorld==5.? .65 : 1.;
    vec2 drift = vec2(.71,.46) * noise(position*.19);
    for (int wave=0; wave<7; wave++) {
        float band = float(wave);
        if (band >= uWaves) break;
        float k = .58 * pow(1.78,band);
        float angle = uWorld==1.? 1.42 + sin(band*1.79)*.46 : 1.07 + sin(band*2.16)*1.23;
        vec2 direction = vec2(cos(angle),sin(angle));
        float footprint = k * distance * distance / max(uResolution.y * .85,1.);
        float resolved = 1. - smoothstep(.72,3.6,footprint);
        float amplitude = calm * .22 * pow(.54,band) * resolved;
        float phase = dot(position + drift,direction)*k - uTime*sqrt(2.2*k) + band*2.41;
        float crest = sin(phase);
        float sharpness = band < 2. ? .23 : .10;
        surface.z += amplitude * (crest + sharpness*(crest*crest-.5));
        surface.xy += direction * amplitude * k * cos(phase) * (1.+2.*sharpness*crest);
    }
    return surface;
}
vec3 waterReflection(vec3 ray, vec3 sun) {
    float height = max(0.,ray.y);
    vec3 light = skyLight(ray,sun);
    vec2 field = ray.xz / (height + .24) * vec2(4.1,4.8);
    float cloud = mist(field + vec2(uTime*.019,uTime*.006));
    return mix(light,mix(uHaze,uHigh,.25),smoothstep(.42,.83,cloud)*smoothstep(.035,.39,height)*.36);
}
vec3 sea(vec2 uv) {
    float horizon = uWorld==1.? .14 : uWorld==3.? .11 : .055;
    vec3 ray = normalize(vec3(uv.x,uv.y+horizon,.97));
    vec3 sun = normalize(vec3(uSun.x,uSun.y,.94));
    vec3 color;
    if(ray.y>=0.) color=sky(uv,ray,sun);
    else {
        float cameraHeight = uWorld==1.? .62 : 1.18;
        float vertical = max(.01,-ray.y);
        float d = min(105.,cameraHeight/vertical);
        vec2 world = ray.xz*d;
        vec3 waves = waterSurface(world,d);
        if (d < 17. && uWaves >= 6.) {
            float offset = waves.z * (1. - smoothstep(9.,17.,d));
            d = (cameraHeight - offset) / vertical;
            world = ray.xz*d;
            waves = waterSurface(world,d);
        }
        // Subtle near-field micro-ripples for optical crispness without aliasing.
        float nearFade = 1. - smoothstep(4., 26., d);
        float rx = (noise(world*11.3 + vec2(uTime*.31, -uTime*.22)) - .5) * .045 * nearFade;
        float ry = (noise(world*11.7 + vec2(-uTime*.25, uTime*.29)) - .5) * .045 * nearFade;
        vec3 normal=normalize(vec3(-waves.x + rx,1.,-waves.y + ry));
        vec3 reflected=reflect(ray,normal);
        float facing = max(0.,dot(normal,-ray));
        float fresnel=.020+.98*pow(1.-facing,5.);
        float grain = noise(world*9.7+vec2(uTime*.11,-uTime*.09));
        float texture = noise(world*.63+uTime*.033);
        vec3 base = mix(uDeep,uShallow,.19+.32*texture+.22*smoothstep(-.22,.19,waves.z));
        // Subsurface scattering on backlit wave crests + shallow refractive caustic lattice.
        float backlit = pow(max(0., dot(ray, -sun + normal * .55)), 3.6);
        float crestThin = smoothstep(.03, .24, waves.z) * (1. - fresnel) * (1. - smoothstep(10., 70., d));
        base += mix(uShallow, uSunColor * .58 + uShallow * .42, .42) * backlit * crestThin * (uWorld == 5. ? .36 : .74);
        float c1 = sin(world.x * 3.4 + uTime * .95 + waves.x * 5.2) * cos(world.y * 3.1 - uTime * .82 + waves.y * 5.2);
        float c2 = sin((world.x + world.y) * 2.6 - uTime * .74);
        float caustic = pow(max(0., c1 * .6 + c2 * .4), 3.0) * (1. - smoothstep(3., 19., d)) * (1. - fresnel);
        base += mix(uShallow, uSunColor, .48) * caustic * .24;
        if(uWorld==2.) base += vec3(.17,.32,.25)*pow(grain,5.)*(1.-smoothstep(3.,12.,d));
        vec3 mirror = mix(uHaze,waterReflection(reflected,sun),smoothstep(-.04,.08,reflected.y));
        color = mix(base,mirror,.09+.90*fresnel);
        float roughness = mix(.11,.23,grain) + smoothstep(10.,90.,d)*.06;
        float glint = max(0.,dot(reflected,sun));
        float broad = pow(glint,22.) * .14;
        float sharp = pow(glint,2./(roughness*roughness));
        color += (broad+sharp*(.28+.72*fresnel))*uSunColor*(uWorld==5.?1.0:.88);
        if(uWorld==1.) color=shoreline(color,world);
        if(uWorld==0. || uWorld==6.) {
            float crest = smoothstep(.193,.298,waves.z) * smoothstep(.39,.82,grain+.12*texture);
            float foam = crest * (1.-smoothstep(5.,29.,d));
            color=mix(color,mix(uHaze,vec3(.79,.88,.92),.26),foam*(uWorld==6.?.20:.44));
        }
        if(uWorld==3.) {
            float banks=.5+.5*sin(world.y*1.8+world.x*.42+noise(world*1.55));
            vec3 mud=mix(vec3(.27,.18,.24),vec3(.57,.38,.41),texture);
            color=mix(color,mud,smoothstep(.82,.91,banks)*(1.-smoothstep(4.,12.,d))*.80);
        }
        if(uWorld==5.) {
            float basalt = smoothstep(.24,.40,abs(uv.x))*(1.-smoothstep(-.47,-.23,uv.y+noise(world*.82)*.22));
            color=mix(color,mix(vec3(.045,.058,.13),uDeep,grain),basalt*.98);
        }
        color=mix(color,uHaze,(1.-exp(-max(0.,d-8.)*.029))*.77);
    }
    if(uWorld==2.) color=coastShapes(color,vec2(uv.x,ray.y));
    if(uWorld==6.) {
        float coast = (ridge(uv.x*8.3,17.)*.16 + .027)*smoothstep(.06,.7,uv.x);
        float silhouette = (1.-smoothstep(coast-.002,coast+.002,ray.y))*smoothstep(-.013,.0005,ray.y);
        color = mix(color,mix(uDeep,uHaze,.28),silhouette*.87);
    }
    return color;
}
vec3 filmic(vec3 x) {
    return (x * (2.25 * x + .12)) / (x * (2.18 * x + .58) + .08);
}
void main() {
    vec2 uv=(gl_FragCoord.xy-.5*uResolution)/uResolution.y;
    vec3 color=uWorld==4.?alpine(uv,normalize(vec3(uSun.x,uSun.y,.94))):sea(uv);
    color = mix(color, filmic(color * 1.12), .52) * uLight;
    float dither=(hash(gl_FragCoord.xy)-.5)*.006;
    gl_FragColor=vec4(clamp(color+dither,0.,1.),1.);
}
`;

function createOceanRenderer() {
    const canvas = byId('ocean-webgl-canvas');
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const compile = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
        console.warn('Phong cảnh 3D:', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
    };
    const vertex = compile(gl.VERTEX_SHADER, WORLD_VERTEX);
    const fragment = compile(gl.FRAGMENT_SHADER, WORLD_FRAGMENT);
    if (!vertex || !fragment) {
        if (vertex) gl.deleteShader(vertex);
        if (fragment) gl.deleteShader(fragment);
        return null;
    }
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return null; }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
    const attr = gl.getAttribLocation(program, 'aPosition');
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);
    const uniforms = Object.fromEntries(['Resolution','Time','World','Waves','Light','High','Haze','SunColor','Deep','Shallow','Sun']
        .map(key => [key, gl.getUniformLocation(program, 'u' + key)]));
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const software = info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    return { canvas, gl, uniforms, software, maxSize: gl.getParameter(gl.MAX_VIEWPORT_DIMS), world: null };
}

function drawOceanFrame(now) {
    const { canvas, gl, uniforms, maxSize } = oceanRenderer;
    const profile = worldQuality(), box = canvas.getBoundingClientRect();
    const aspect = Math.max(.065, box.width / Math.max(1, box.height));
    const landscape = aspect >= 1;
    const maxWidth = landscape ? profile.width : profile.height;
    const maxHeight = landscape ? profile.height : profile.width;
    const h = Math.max(1, Math.round(Math.min(maxHeight, maxWidth / aspect, maxSize[1], maxSize[0] / aspect)));
    const w = Math.max(1, Math.round(h * aspect));
    if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
        gl.uniform2f(uniforms.Resolution, w, h);
        renderWorldResolution();
    }
    const world = currentWorld();
    const palette = backdropMode === 'webgl' ? world : (verifiedWorldScenes.length ? oceanPalette.light3D : world);
    if (oceanRenderer.world !== world.id || oceanRenderer.palette !== palette) {
        for (const key of ['High','Haze','SunColor','Deep','Shallow']) gl.uniform3fv(uniforms[key], palette[key.toLowerCase()]);
        gl.uniform2fv(uniforms.Sun, world.sun);
        gl.uniform1f(uniforms.World, world.style);
        oceanRenderer.world = world.id;
        oceanRenderer.palette = palette;
    }
    gl.uniform1f(uniforms.Waves, profile.waves);
    gl.uniform1f(uniforms.Light, worldLighting);
    if (lastWorldDraw !== undefined && now > lastWorldDraw) {
        worldClock = (worldClock + Math.min(.18,(now - lastWorldDraw) / 1000) * worldMotion) % 3600;
    }
    lastWorldDraw = now;
    gl.uniform1f(uniforms.Time, motionPreference.matches ? 0 : worldClock);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function renderWorldResolution() {
    const node = byId('world-resolution');
    if (backdropMode !== 'webgl' || node.hidden) { node.textContent = ''; return; }
    if (worldRendererUnavailable || oceanRenderer?.gl.isContextLost()) {
        node.textContent = 'Đang hiển thị ảnh xem trước 3D. WebGL chưa khả dụng.';
    } else if (byId('ocean-dock-panel').open && (!oceanRenderer || oceanRenderer.software)) {
        node.textContent = 'Bản xem trước chuyên biệt 3D · Chọn Ngắm cảnh để mở toàn màn hình.';
    } else {
        node.textContent = oceanRenderer ? `Khung dựng 3D trực tiếp · ${oceanRenderer.canvas.width} × ${oceanRenderer.canvas.height}` : '';
    }
}

function shouldDrawOcean() {
    return backdropMode === 'webgl' && oceanRenderer && !oceanRenderer.gl.isContextLost()
        && !document.hidden && !topModalId()
        && !(oceanRenderer.software && byId('ocean-dock-panel').open)
        && (worldInView || !byId('ocean-dock-panel').inert || document.body.classList.contains('zen-ocean-mode'));
}

function animateOcean(now) {
    oceanFrame = 0;
    if (!shouldDrawOcean()) return;
    if (now - lastOceanFrame >= 1000 / worldQuality().fps) {
        const start = performance.now();
        drawOceanFrame(now);
        const elapsed = performance.now() - start;
        if (oceanQuality === 'auto' && elapsed > 42) {
            if (++slowOceanFrames >= 6 && adaptiveTierPenalty < 3) {
                adaptiveTierPenalty++;
                slowOceanFrames = 0;
            }
        } else slowOceanFrames = Math.max(0, slowOceanFrames - 1);
        lastOceanFrame = now;
    }
    if (!motionPreference.matches && worldMotion > 0) oceanFrame = requestAnimationFrame(animateOcean);
}

function syncOceanRendering() {
    cancelAnimationFrame(oceanFrame);
    oceanFrame = 0;
    lastWorldDraw = undefined;
    if (!shouldDrawOcean()) return;
    if (motionPreference.matches || !worldMotion) drawOceanFrame(0);
    else oceanFrame = requestAnimationFrame(animateOcean);
}

function initWorldVisibility() {
    const observer = new IntersectionObserver(([entry]) => {
        worldInView = entry.isIntersecting;
        syncOceanRendering();
    });
    observer.observe(byId('hero'));
    addEventListener('pagehide', event => { if (!event.persisted) observer.disconnect(); });
}
