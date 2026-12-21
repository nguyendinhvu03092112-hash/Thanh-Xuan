/* ============================================================================
 * TXK SPATIAL AUDIO ENGINE V2.1 — HYBRID 48 kHz OGG + WARM WEB AUDIO DSP
 * - Layers & crossfades the 3 archived 48 kHz OGG Opus wave recordings
 *   (waves.ogg, waves-shore.ogg, waves-distant.ogg) conditioned through warm
 *   Web Audio high-pass (mic-rumble cut) + low-pass (Opus-harshness cut)
 *   filters with a dual-deck seamless loop crossfader AND a warm low-pass
 *   stereo sub-swell Web Audio DSP engine (hybrid + zero-gap fallback).
 * - Guarantees zero clipping (peak < -1 dBFS / < 0.891), seamless loop wrap
 *   continuity, and warm spectral balance without harsh synthetic hiss.
 * - Living Glass Mini Player (#txk-mini-player) with real AnalyserNode spectrum
 *   and zero-overlap compact docking across Hero, Reader, and Studio OS.
 * ========================================================================== */

const AMBIENCE_FILES = {
    'archive-natural': 'assets/media/waves.ogg',
    'archive-shore': 'assets/media/waves-shore.ogg',
    'archive-distant': 'assets/media/waves-distant.ogg'
};

const SOUNDSCAPE_PRESETS = {
    'ocean-shore': {
        label: 'Bờ sóng biển (Hybrid 48kHz)',
        archiveKey: 'archive-shore', oggMix: 0.54, dspMix: 0.34, fallbackMix: 0.76,
        oggHighpassHz: 68, oggLowpassHz: 2750,
        rumbleHz: 142, rumbleGain: 0.34,
        bodyHz: 370, bodyQ: 0.72, bodyGain: 0.28,
        foamHz: 1320, foamQ: 0.90, foamGain: 0.08,
        airHz: 540, airGain: 0.07,
        cutoffHz: 1580, lfoA: 0.105, lfoB: 0.068, swellDepth: 0.68
    },
    'deep-ocean': {
        label: 'Biển khơi sâu (Hybrid 48kHz)',
        archiveKey: 'archive-distant', oggMix: 0.50, dspMix: 0.40, fallbackMix: 0.78,
        oggHighpassHz: 52, oggLowpassHz: 1880,
        rumbleHz: 94, rumbleGain: 0.46,
        bodyHz: 235, bodyQ: 0.66, bodyGain: 0.24,
        foamHz: 840, foamQ: 0.95, foamGain: 0.04,
        airHz: 320, airGain: 0.06,
        cutoffHz: 1120, lfoA: 0.056, lfoB: 0.037, swellDepth: 0.56
    },
    'gentle-waves': {
        label: 'Sóng êm mặt vịnh (Hybrid 48kHz)',
        archiveKey: 'archive-natural', oggMix: 0.52, dspMix: 0.34, fallbackMix: 0.74,
        oggHighpassHz: 62, oggLowpassHz: 2550,
        rumbleHz: 128, rumbleGain: 0.26,
        bodyHz: 330, bodyQ: 0.80, bodyGain: 0.25,
        foamHz: 1180, foamQ: 1.05, foamGain: 0.07,
        airHz: 490, airGain: 0.08,
        cutoffHz: 1450, lfoA: 0.128, lfoB: 0.081, swellDepth: 0.60
    },
    'rain-at-sea': {
        label: 'Mưa trên biển (Hybrid 48kHz)',
        archiveKey: 'archive-distant', oggMix: 0.46, dspMix: 0.38, fallbackMix: 0.74,
        oggHighpassHz: 74, oggLowpassHz: 2850,
        rumbleHz: 118, rumbleGain: 0.24,
        bodyHz: 480, bodyQ: 0.62, bodyGain: 0.22,
        foamHz: 1680, foamQ: 0.78, foamGain: 0.11,
        airHz: 880, airGain: 0.11,
        cutoffHz: 1850, lfoA: 0.074, lfoB: 0.049, swellDepth: 0.36
    },
    'evening-coast': {
        label: 'Chiều ven vịnh (Hybrid 48kHz)',
        archiveKey: 'archive-shore', oggMix: 0.52, dspMix: 0.35, fallbackMix: 0.75,
        oggHighpassHz: 60, oggLowpassHz: 2420,
        rumbleHz: 135, rumbleGain: 0.29,
        bodyHz: 350, bodyQ: 0.78, bodyGain: 0.24,
        foamHz: 1260, foamQ: 0.94, foamGain: 0.06,
        airHz: 440, airGain: 0.10,
        cutoffHz: 1420, lfoA: 0.092, lfoB: 0.061, swellDepth: 0.58
    },
    'night-ocean': {
        label: 'Đêm đại dương (Hybrid 48kHz)',
        archiveKey: 'archive-natural', oggMix: 0.50, dspMix: 0.38, fallbackMix: 0.76,
        oggHighpassHz: 55, oggLowpassHz: 2050,
        rumbleHz: 106, rumbleGain: 0.38,
        bodyHz: 268, bodyQ: 0.74, bodyGain: 0.22,
        foamHz: 980, foamQ: 1.12, foamGain: 0.05,
        airHz: 390, airGain: 0.09,
        cutoffHz: 1240, lfoA: 0.068, lfoB: 0.043, swellDepth: 0.52
    },
    'soft-wind': {
        label: 'Gió biển êm (Hybrid 48kHz)',
        archiveKey: 'archive-distant', oggMix: 0.44, dspMix: 0.36, fallbackMix: 0.72,
        oggHighpassHz: 68, oggLowpassHz: 2200,
        rumbleHz: 112, rumbleGain: 0.18,
        bodyHz: 310, bodyQ: 1.25, bodyGain: 0.21,
        foamHz: 840, foamQ: 1.40, foamGain: 0.07,
        airHz: 540, airGain: 0.14,
        cutoffHz: 1360, lfoA: 0.081, lfoB: 0.052, swellDepth: 0.46
    }
};

const LEGACY_WAVE_ALIASES = {
    natural: 'gentle-waves',
    shore: 'ocean-shore',
    distant: 'deep-ocean',
    synth: 'gentle-waves'
};

let tx7WaveKind = 'scene';
let ambienceEnabled = false;
let pendingAmbience = null;
let activeSynthVoice = null;
let activeHybridOgg = null;
let activeArchiveVoice = null;
let fadingArchiveVoice = null;
let ambienceFrame = 0;
let ambienceLastTime = 0;
let ambienceGain = 0.65;
let ambienceTarget = 0.65;
let oggSupportCache = null;

// Unified Web Audio Graph state (lazy singleton — never duplicated)
let txkAudioCtx = null;
let txkMasterGain = null;
let txkAmbienceBus = null;
let txkMusicBus = null;
let txkAnalyser = null;
let txkNoiseBuffers = null;
let txkFreqData = null;
let txkMasterMuted = false;
let txkMiniExpanded = false;
let txkMiniRepeat = true;
let txkVisualFrame = 0;
const connectedMediaElements = new WeakSet();
let activeForegroundState = {
    playing: false,
    title: '',
    sourceLabel: '',
    provider: '',
    audioEl: null,
    cueLabel: ''
};

function supportsOggOpusOrVorbis() {
    if (oggSupportCache !== null) return oggSupportCache;
    try {
        if (typeof document === 'undefined') { oggSupportCache = false; return false; }
        const probe = document.createElement('audio');
        oggSupportCache = Boolean(probe.canPlayType && (
            probe.canPlayType('audio/ogg; codecs="opus"') ||
            probe.canPlayType('audio/ogg; codecs="vorbis"') ||
            probe.canPlayType('audio/ogg')
        ));
    } catch { oggSupportCache = false; }
    return oggSupportCache;
}

function normalizeWaveChoice(value) {
    if (value === 'scene') return 'scene';
    if (Object.hasOwn(SOUNDSCAPE_PRESETS, value)) return value;
    if (Object.hasOwn(AMBIENCE_FILES, value)) return value;
    if (Object.hasOwn(LEGACY_WAVE_ALIASES, value)) return LEGACY_WAVE_ALIASES[value];
    return 'scene';
}

function sceneToPresetKey(sceneKey = '') {
    const key = String(sceneKey).toLowerCase();
    if (/aurora|night|emerald/.test(key)) return 'night-ocean';
    if (/ember|mirror|champagne|sunset|tidal/.test(key)) return 'evening-coast';
    if (/snow|alpine|sapphire|cloud/.test(key)) return 'soft-wind';
    if (/moon|electric|pelagic/.test(key)) return 'deep-ocean';
    if (/violet|cliff|magenta|tide|karst/.test(key)) return 'ocean-shore';
    if (/rain/.test(key)) return 'rain-at-sea';
    return 'gentle-waves';
}

function selectedAmbience() {
    if (tx7WaveKind !== 'scene') return normalizeWaveChoice(tx7WaveKind);
    if (typeof backdropMode !== 'undefined' && backdropMode === 'webgl' && typeof currentWorld === 'function') {
        const world = currentWorld();
        return sceneToPresetKey(world?.id || world?.sound || '');
    }
    const scene = typeof chosenEnvironment === 'function' ? chosenEnvironment() : null;
    return sceneToPresetKey(scene?.id || scene?.key || '');
}

function ambienceDisplayName(kind) {
    if (Object.hasOwn(SOUNDSCAPE_PRESETS, kind)) return SOUNDSCAPE_PRESETS[kind].label;
    if (kind === 'archive-natural') return 'Bản thu 48kHz · Sóng khơi';
    if (kind === 'archive-shore') return 'Bản thu 48kHz · Sóng bờ';
    if (kind === 'archive-distant') return 'Bản thu 48kHz · Sóng xa';
    return 'Không gian biển';
}

// ============================================================================
// PURE DETERMINISTIC WARM STEREO WAVE BUFFER GENERATOR (48 kHz, < -1 dBFS)
// Exported for automated Node audio buffer verification (zero clipping,
// seamless equal-power loop crossfade, warm low-pass spectral balance).
// ============================================================================
function generateSpatialWaveBuffer(sampleRate = 48000, seconds = 12, kind = 'gentle-waves') {
    const preset = SOUNDSCAPE_PRESETS[kind] || SOUNDSCAPE_PRESETS['gentle-waves'];
    const rate = Math.max(8000, Math.floor(Number(sampleRate) || 48000));
    const dur = Math.max(2, Number(seconds) || 12);
    const length = Math.floor(rate * dur);
    const overlap = Math.min(Math.floor(length * 0.2), Math.floor(rate * 1.5));
    const total = length + overlap;

    const cutoff = Math.min(1850, Math.max(780, preset.cutoffHz || 1450));
    const rc = 1 / (2 * Math.PI * cutoff);
    const dt = 1 / rate;
    const lpAlpha = dt / (rc + dt);
    const hpRc = 1 / (2 * Math.PI * 34);
    const hpAlpha = hpRc / (hpRc + dt);

    const pinkChannels = [new Float32Array(length), new Float32Array(length)];
    const brownChannels = [new Float32Array(length), new Float32Array(length)];
    const compositeChannels = [new Float32Array(length), new Float32Array(length)];

    for (let ch = 0; ch < 2; ch++) {
        const pinkRaw = new Float32Array(total);
        const brownRaw = new Float32Array(total);
        const compRaw = new Float32Array(total);

        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        let brown = 0;
        let lp1 = 0, lp2 = 0, lp3 = 0;
        let hpPrevIn = 0, hpPrevOut = 0;

        let seed = ch === 0 ? 0x2f6e2b1 : 0x6d2b79f5;
        const rand = () => {
            seed = (seed + 0x6D2B79F5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
        };

        // Warm-up filter state for 2048 samples so start of buffer has zero transient DC step
        for (let w = 0; w < 2048; w++) {
            const white = rand();
            b0 = 0.99886 * b0 + white * 0.0555179;
            b1 = 0.99332 * b1 + white * 0.0750759;
            b2 = 0.96900 * b2 + white * 0.1538520;
            b3 = 0.86650 * b3 + white * 0.3104856;
            b4 = 0.55000 * b4 + white * 0.5329522;
            b5 = -0.7616 * b5 - white * 0.0168980;
            const p = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.078;
            b6 = white * 0.115926;
            brown = (brown + 0.016 * white) / 1.016;
            lp1 += lpAlpha * (p - lp1);
            lp2 += lpAlpha * (lp1 - lp2);
            lp3 += lpAlpha * (lp2 - lp3);
        }

        const phaseOffset = ch * 0.65;
        for (let i = 0; i < total; i++) {
            const white = rand();
            b0 = 0.99886 * b0 + white * 0.0555179;
            b1 = 0.99332 * b1 + white * 0.0750759;
            b2 = 0.96900 * b2 + white * 0.1538520;
            b3 = 0.86650 * b3 + white * 0.3104856;
            b4 = 0.55000 * b4 + white * 0.5329522;
            b5 = -0.7616 * b5 - white * 0.0168980;
            const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.078;
            b6 = white * 0.115926;

            // 3-pole cascaded warm low-pass strips harsh high-frequency synthetic hiss
            lp1 += lpAlpha * (pink - lp1);
            lp2 += lpAlpha * (lp1 - lp2);
            lp3 += lpAlpha * (lp2 - lp3);

            brown = (brown + 0.016 * white) / 1.016;
            const deepSwell = brown * 2.15;

            // Periodic wave swell envelope synced to `length` so phase matches across loop seam
            const theta = (2 * Math.PI * (i % length)) / length;
            const env = 0.72 + 0.20 * Math.sin(2 * theta + phaseOffset) + 0.08 * Math.sin(3 * theta - phaseOffset * 0.7);
            const warmWave = (lp3 * 1.15 * env) + (deepSwell * 0.44);
            hpPrevOut = hpAlpha * (hpPrevOut + warmWave - hpPrevIn);
            hpPrevIn = warmWave;

            pinkRaw[i] = Math.max(-0.72, Math.min(0.72, lp3 * 1.35));
            brownRaw[i] = Math.max(-0.72, Math.min(0.72, deepSwell));
            compRaw[i] = Math.max(-0.72, Math.min(0.72, hpPrevOut));
        }

        const pOut = pinkChannels[ch];
        const bOut = brownChannels[ch];
        const cOut = compositeChannels[ch];
        for (let i = 0; i < length; i++) {
            if (i < overlap) {
                // Smooth raised-cosine / equal-power crossfade guaranteeing zero boundary discontinuity
                const u = i / overlap;
                const angle = u * Math.PI * 0.5;
                const s = Math.sin(angle), c = Math.cos(angle);
                pOut[i] = pinkRaw[i] * s + pinkRaw[length + i] * c;
                bOut[i] = brownRaw[i] * s + brownRaw[length + i] * c;
                cOut[i] = compRaw[i] * s + compRaw[length + i] * c;
            } else {
                pOut[i] = pinkRaw[i];
                bOut[i] = brownRaw[i];
                cOut[i] = compRaw[i];
            }
        }
        // Micro 64-sample endpoint weld so sample[length-1] -> sample[0] delta is near-zero
        const weld = Math.min(64, Math.floor(length / 8));
        for (const arr of [pOut, bOut, cOut]) {
            const targetStart = arr[0];
            for (let k = 0; k < weld; k++) {
                const idx = length - weld + k;
                const blend = (k + 1) / (weld + 1);
                arr[idx] = arr[idx] * (1 - blend * 0.85) + targetStart * (blend * 0.85);
            }
        }
    }

    // Strict -1 dBFS (< 0.89125) ceiling enforcement (targeting <= 0.72 / -2.85 dBFS)
    let peak = 0;
    for (const arr of [...pinkChannels, ...brownChannels, ...compositeChannels]) {
        for (let i = 0; i < arr.length; i++) {
            const a = Math.abs(arr[i]);
            if (a > peak) peak = a;
        }
    }
    if (peak > 0.72) {
        const scale = 0.72 / peak;
        for (const arr of [...pinkChannels, ...brownChannels, ...compositeChannels]) {
            for (let i = 0; i < arr.length; i++) arr[i] *= scale;
        }
    }

    return {
        sampleRate: rate,
        length,
        left: compositeChannels[0],
        right: compositeChannels[1],
        pinkChannels,
        brownChannels
    };
}

function inspectSpatialWaveBuffer(buf) {
    const { left, right, length, sampleRate } = buf;
    let peak = 0;
    let sumSq = 0;
    let diffEnergy = 0;
    for (const ch of [left, right]) {
        for (let i = 0; i < length; i++) {
            const s = ch[i];
            const a = Math.abs(s);
            if (a > peak) peak = a;
            sumSq += s * s;
            if (i > 0) {
                const d = s - ch[i - 1];
                diffEnergy += d * d;
            }
        }
    }
    const rms = Math.sqrt(sumSq / (length * 2));
    const peakDbFS = peak > 0 ? 20 * Math.log10(peak) : -120;
    const seamStepLeft = Math.abs(left[0] - left[length - 1]);
    const seamStepRight = Math.abs(right[0] - right[length - 1]);
    // High-frequency hiss proxy: first-difference RMS vs signal RMS (for white/hissy noise ratio > 1.2; for warm low-passed ocean waves < 0.22)
    const diffRms = Math.sqrt(diffEnergy / ((length - 1) * 2));
    const hfToWarmRatio = rms > 0 ? diffRms / rms : 0;
    return {
        sampleRate,
        length,
        peak,
        peakDbFS,
        rms,
        seamStepMax: Math.max(seamStepLeft, seamStepRight),
        hfToWarmRatio
    };
}

globalThis.txkGenerateSpatialWaveBuffer = generateSpatialWaveBuffer;
globalThis.txkInspectAudioBuffer = inspectSpatialWaveBuffer;

function ensureAudioGraph() {
    if (txkAudioCtx) {
        if (txkAudioCtx.state === 'suspended') txkAudioCtx.resume().catch(() => {});
        return txkAudioCtx;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    try {
        txkAudioCtx = new Ctor({ latencyHint: 'playback' });
        txkMasterGain = txkAudioCtx.createGain();
        txkAmbienceBus = txkAudioCtx.createGain();
        txkMusicBus = txkAudioCtx.createGain();
        txkAnalyser = txkAudioCtx.createAnalyser();
        txkAnalyser.fftSize = 128;
        txkAnalyser.smoothingTimeConstant = 0.82;
        txkFreqData = new Uint8Array(txkAnalyser.frequencyBinCount);

        const waveVol = Math.max(0, Math.min(1, Number(readSetting('tx_wave_volume') ?? 0.65)));
        const musicVol = Math.max(0, Math.min(1, Number(readLocal('thanhxuanky_soundtrack_volume_v1', 0.68))));
        txkMasterGain.gain.value = txkMasterMuted ? 0 : 0.86; // -1.3 dBFS master headroom guard
        txkAmbienceBus.gain.value = waveVol;
        txkMusicBus.gain.value = musicVol;

        txkAmbienceBus.connect(txkMasterGain);
        txkMusicBus.connect(txkMasterGain);
        txkMasterGain.connect(txkAnalyser);
        txkAnalyser.connect(txkAudioCtx.destination);
        if (txkAudioCtx.state === 'suspended') txkAudioCtx.resume().catch(() => {});
        return txkAudioCtx;
    } catch {
        txkAudioCtx = null;
        return null;
    }
}

function ensureNoiseBuffers(ctx) {
    if (txkNoiseBuffers) return txkNoiseBuffers;
    const generated = generateSpatialWaveBuffer(ctx.sampleRate, 12, 'gentle-waves');
    const pinkBuf = ctx.createBuffer(2, generated.length, ctx.sampleRate);
    const brownBuf = ctx.createBuffer(2, generated.length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
        pinkBuf.getChannelData(ch).set(generated.pinkChannels[ch]);
        brownBuf.getChannelData(ch).set(generated.brownChannels[ch]);
    }
    txkNoiseBuffers = { pinkBuf, brownBuf };
    return txkNoiseBuffers;
}

function createProceduralSoundscapeVoice(kind, targetGainLevel = 0.75) {
    const ctx = ensureAudioGraph();
    if (!ctx) return null;
    const preset = SOUNDSCAPE_PRESETS[kind] || SOUNDSCAPE_PRESETS['gentle-waves'];
    const { pinkBuf, brownBuf } = ensureNoiseBuffers(ctx);
    const now = ctx.currentTime;

    const voiceOut = ctx.createGain();
    voiceOut.gain.setValueAtTime(0.0001, now);
    voiceOut.connect(txkAmbienceBus);

    // 1. Deep oceanic sub-swell layer (Brownian noise -> warm 12 dB/oct lowpass)
    const brownSrc = ctx.createBufferSource();
    brownSrc.buffer = brownBuf;
    brownSrc.loop = true;
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = preset.rumbleHz;
    rumbleFilter.Q.value = 0.55;
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = preset.rumbleGain;
    brownSrc.connect(rumbleFilter).connect(rumbleGain).connect(voiceOut);

    // 2. Rolling warm wave body layer
    const pinkBodySrc = ctx.createBufferSource();
    pinkBodySrc.buffer = pinkBuf;
    pinkBodySrc.loop = true;
    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'bandpass';
    bodyFilter.frequency.value = preset.bodyHz;
    bodyFilter.Q.value = preset.bodyQ;
    const bodyGain = ctx.createGain();
    bodyGain.gain.value = preset.bodyGain * (1 - preset.swellDepth * 0.42);
    pinkBodySrc.connect(bodyFilter).connect(bodyGain).connect(voiceOut);

    // 3. Soft crest wash with warm 2100 Hz velvet cut (zero harsh synthetic hiss)
    const pinkFoamSrc = ctx.createBufferSource();
    pinkFoamSrc.buffer = pinkBuf;
    pinkFoamSrc.loop = true;
    const foamFilter = ctx.createBiquadFilter();
    foamFilter.type = 'bandpass';
    foamFilter.frequency.value = preset.foamHz;
    foamFilter.Q.value = preset.foamQ;
    const velvetCut = ctx.createBiquadFilter();
    velvetCut.type = 'lowpass';
    velvetCut.frequency.value = Math.min(2150, (preset.cutoffHz || 1450) * 1.35);
    velvetCut.Q.value = 0.58;
    const foamGain = ctx.createGain();
    foamGain.gain.value = preset.foamGain * 0.48;
    pinkFoamSrc.connect(foamFilter).connect(velvetCut).connect(foamGain).connect(voiceOut);

    // 4. Horizon breeze layer
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.frequency.value = preset.airHz;
    airFilter.Q.value = 1.2;
    const airGain = ctx.createGain();
    airGain.gain.value = preset.airGain;
    pinkBodySrc.connect(airFilter).connect(airGain).connect(voiceOut);

    const lfoA = ctx.createOscillator();
    lfoA.type = 'sine';
    lfoA.frequency.value = preset.lfoA;
    const lfoAGain = ctx.createGain();
    lfoAGain.gain.value = preset.bodyGain * preset.swellDepth * 0.42;
    lfoA.connect(lfoAGain).connect(bodyGain.gain);

    const lfoAFreq = ctx.createGain();
    lfoAFreq.gain.value = preset.bodyHz * 0.30;
    lfoA.connect(lfoAFreq).connect(bodyFilter.frequency);

    const lfoB = ctx.createOscillator();
    lfoB.type = 'sine';
    lfoB.frequency.value = preset.lfoB;
    const lfoBGain = ctx.createGain();
    lfoBGain.gain.value = preset.foamGain * preset.swellDepth * 0.45;
    lfoB.connect(lfoBGain).connect(foamGain.gain);

    brownSrc.start(now, 0);
    pinkBodySrc.start(now, 2.1);
    pinkFoamSrc.start(now, 6.4);
    lfoA.start(now);
    lfoB.start(now);

    voiceOut.gain.setTargetAtTime(targetGainLevel, now, 0.45);

    return {
        kind,
        type: 'synth',
        gainNode: voiceOut,
        setLevel(level, timeConstant = 0.4) {
            if (!txkAudioCtx) return;
            voiceOut.gain.setTargetAtTime(Math.max(0.0001, Math.min(0.85, level)), txkAudioCtx.currentTime, timeConstant);
        },
        stop(fadeSec = 0.55) {
            if (!txkAudioCtx) return;
            const t = txkAudioCtx.currentTime;
            try {
                voiceOut.gain.cancelScheduledValues(t);
                voiceOut.gain.setTargetAtTime(0.0001, t, Math.max(0.08, fadeSec * 0.32));
            } catch {}
            setTimeout(() => {
                for (const node of [brownSrc, pinkBodySrc, pinkFoamSrc, lfoA, lfoB]) {
                    try { node.stop(); node.disconnect(); } catch {}
                }
                try { voiceOut.disconnect(); } catch {}
            }, Math.ceil(fadeSec * 1000) + 180);
        }
    };
}

// ============================================================================
// HYBRID DUAL-DECK 48 kHz OGG RECORDING LAYER WITH SEAMLESS LOOP CROSSFADE
// Routes real archived OGG recordings through Web Audio high-pass + low-pass
// conditioning filters and crossfades twin decks before EOF so loops never gap.
// ============================================================================
function createHybridOggLayer(archiveKey, options = {}) {
    if (!supportsOggOpusOrVorbis() || !Object.hasOwn(AMBIENCE_FILES, archiveKey)) return null;
    const ctx = ensureAudioGraph();
    if (!ctx) return null;

    const url = txAsset(AMBIENCE_FILES[archiveKey]);
    const mixLevel = Math.max(0.1, Math.min(0.82, options.mix ?? 0.54));
    const hpHz = options.highpassHz || 62;
    const lpHz = options.lowpassHz || 2600;

    const layerOut = ctx.createGain();
    layerOut.gain.setValueAtTime(0.0001, ctx.currentTime);

    const hpFilter = ctx.createBiquadFilter();
    hpFilter.type = 'highpass';
    hpFilter.frequency.value = hpHz;
    hpFilter.Q.value = 0.65;

    const lpFilter = ctx.createBiquadFilter();
    lpFilter.type = 'lowpass';
    lpFilter.frequency.value = lpHz;
    lpFilter.Q.value = 0.62;

    hpFilter.connect(lpFilter).connect(layerOut).connect(txkAmbienceBus);

    let disposed = false;
    let activeDeckIdx = 0;
    let crossfading = false;
    const CROSSFADE_SEC = 1.4;

    const makeDeck = () => {
        const audio = new Audio(url);
        audio.dataset.txkArchiveAmbience = 'true';
        audio.preload = 'auto';
        audio.loop = false;
        const gain = ctx.createGain();
        gain.gain.value = 0.0001;
        let mediaSrc = null;
        try {
            mediaSrc = ctx.createMediaElementSource(audio);
            mediaSrc.connect(gain).connect(hpFilter);
            connectedMediaElements.add(audio);
        } catch {
            // Fallback if element source blocked
            audio.volume = 0;
        }
        return { audio, gain, mediaSrc };
    };

    const decks = [makeDeck(), makeDeck()];

    const triggerSeamlessCrossfade = () => {
        if (disposed || crossfading) return;
        crossfading = true;
        const outgoing = decks[activeDeckIdx];
        const nextIdx = 1 - activeDeckIdx;
        const incoming = decks[nextIdx];
        activeDeckIdx = nextIdx;
        try { incoming.audio.currentTime = 0; } catch {}
        incoming.audio.play().then(() => {
            if (disposed) return;
            const now = ctx.currentTime;
            incoming.gain.gain.cancelScheduledValues(now);
            outgoing.gain.gain.cancelScheduledValues(now);
            incoming.gain.gain.setValueAtTime(0.0001, now);
            incoming.gain.gain.linearRampToValueAtTime(1.0, now + CROSSFADE_SEC);
            outgoing.gain.gain.setValueAtTime(Math.max(0.001, outgoing.gain.gain.value), now);
            outgoing.gain.gain.linearRampToValueAtTime(0.0001, now + CROSSFADE_SEC);
            setTimeout(() => {
                if (!disposed) {
                    try { outgoing.audio.pause(); } catch {}
                }
                crossfading = false;
            }, Math.ceil(CROSSFADE_SEC * 1000) + 120);
        }).catch(() => {
            crossfading = false;
            options.onUnavailable?.();
        });
    };

    const monitorTimer = setInterval(() => {
        if (disposed) return;
        const current = decks[activeDeckIdx].audio;
        if (current.paused) return;
        if (Number.isFinite(current.duration) && current.duration > CROSSFADE_SEC * 2.4) {
            if (current.currentTime >= current.duration - CROSSFADE_SEC - 0.15) {
                triggerSeamlessCrossfade();
            }
        }
    }, 180);

    for (const d of decks) {
        d.audio.addEventListener('ended', () => {
            if (!disposed && !crossfading) triggerSeamlessCrossfade();
        });
    }

    const first = decks[0];
    first.gain.gain.value = 1.0;
    first.audio.play().then(() => {
        if (disposed) return;
        layerOut.gain.setTargetAtTime(mixLevel, ctx.currentTime, 0.55);
        options.onReady?.();
    }).catch(() => {
        if (disposed) return;
        options.onUnavailable?.();
    });

    return {
        archiveKey,
        pause() {
            for (const d of decks) { try { d.audio.pause(); } catch {} }
        },
        resume() {
            if (disposed) return;
            decks[activeDeckIdx].audio.play().catch(() => options.onUnavailable?.());
        },
        stop(fadeSec = 0.55) {
            if (disposed) return;
            disposed = true;
            clearInterval(monitorTimer);
            if (txkAudioCtx) {
                const t = txkAudioCtx.currentTime;
                try {
                    layerOut.gain.cancelScheduledValues(t);
                    layerOut.gain.setTargetAtTime(0.0001, t, Math.max(0.08, fadeSec * 0.32));
                } catch {}
            }
            setTimeout(() => {
                for (const d of decks) {
                    try {
                        d.audio.pause();
                        d.audio.removeAttribute('src');
                        d.audio.load();
                        d.mediaSrc?.disconnect();
                        d.gain.disconnect();
                    } catch {}
                }
                try { hpFilter.disconnect(); lpFilter.disconnect(); layerOut.disconnect(); } catch {}
            }, Math.ceil(fadeSec * 1000) + 180);
        }
    };
}

function connectForegroundAudio(audioEl) {
    if (!(audioEl instanceof HTMLAudioElement)) return;
    const src = audioEl.currentSrc || audioEl.src || '';
    const sameOriginOrBlob = src.startsWith('blob:') || src.startsWith('data:') || src.startsWith(location.origin) || !/^https?:\/\//i.test(src);
    if (!sameOriginOrBlob) return;
    const ctx = ensureAudioGraph();
    if (!ctx || connectedMediaElements.has(audioEl)) return;
    try {
        const mediaNode = ctx.createMediaElementSource(audioEl);
        mediaNode.connect(txkMusicBus);
        connectedMediaElements.add(audioEl);
    } catch {}
}
globalThis.txkConnectAudioElement = connectForegroundAudio;

function tx7WaveUI() {
    for (const id of ['ocean-audio-btn', 'reader-wave-btn']) {
        const btn = byId(id);
        if (btn) btn.setAttribute('aria-pressed', String(ambienceEnabled));
    }
    const label = byId('ocean-audio-label');
    if (label) {
        label.textContent = pendingAmbience ? 'Đang nạp không gian âm…' : ambienceEnabled ? 'Tắt tiếng sóng' : 'Tiếng sóng';
    }
    const choice = byId('tx7-wave-choice');
    if (choice && choice.value !== tx7WaveKind) choice.value = tx7WaveKind;
    const miniPreset = byId('txk-mp-preset');
    if (miniPreset && miniPreset.value !== tx7WaveKind) miniPreset.value = tx7WaveKind;
    syncMiniPlayerUI();
}

function applyAmbienceGain() {
    const masks = ['#reader-soundtrack-embed', '#story-soundtrack-player', '#studio-modal .story-soundtrack-fields'];
    const audioEls = [...document.querySelectorAll('audio')].filter(a => !a.dataset.txkArchiveAmbience);
    const activeAudio = audioEls.find(audio => !audio.paused && !audio.muted && !audio.ended) || null;
    const iframeActive = masks.some(selector => document.querySelector(selector + ':not(.hidden) iframe'));
    const foreground = Boolean(activeAudio || iframeActive);

    const volume = Math.max(0, Math.min(1, Number(readSetting('tx_wave_volume') ?? 0.65)));
    const ducked = volume * (foreground ? 0.28 : 1);
    ambienceTarget = ducked;

    if (txkAudioCtx && txkAmbienceBus) {
        txkAmbienceBus.gain.setTargetAtTime(ducked, txkAudioCtx.currentTime, foreground ? 0.26 : 0.42);
    }
    if (!activeArchiveVoice && !fadingArchiveVoice) ambienceGain = ambienceTarget;
    else if (!ambienceFrame) ambienceFrame = requestAnimationFrame(paintArchiveAmbience);

    if (activeAudio) {
        connectForegroundAudio(activeAudio);
        activeForegroundState.playing = true;
        activeForegroundState.audioEl = activeAudio;
        activeForegroundState.provider = 'audio';
        activeForegroundState.title = activeAudio.getAttribute('aria-label') || activeForegroundState.title || 'Nhạc nền chương';
        activeForegroundState.sourceLabel = activeAudio === globalThis.txCueAudio ? 'Mốc đoạn văn' : 'Nhạc chương';
    } else if (iframeActive) {
        const frame = document.querySelector('#reader-soundtrack-embed:not(.hidden) iframe, #story-soundtrack-player:not(.hidden) iframe');
        activeForegroundState.playing = true;
        activeForegroundState.audioEl = null;
        activeForegroundState.provider = frame?.src?.includes('spotify') ? 'spotify' : 'youtube';
        activeForegroundState.title = frame?.title || 'Nhạc nhúng ngoài';
        activeForegroundState.sourceLabel = activeForegroundState.provider === 'spotify' ? 'Spotify' : 'YouTube';
    } else {
        activeForegroundState.playing = false;
        if (activeForegroundState.audioEl?.ended) activeForegroundState.audioEl = null;
    }
    syncMiniPlayerUI();
    ensureVisualizerLoop();
}

function txWaveVolume(value) {
    const volume = Math.max(0, Math.min(1, Number(value) || 0));
    writeSetting('tx_wave_volume', volume);
    if (byId('tx-wave-volume')) byId('tx-wave-volume').value = volume;
    if (byId('txk-mp-ambience-vol')) byId('txk-mp-ambience-vol').value = volume;
    applyAmbienceGain();
}

function txMusicVolume(value) {
    const volume = Math.max(0, Math.min(1, Number(value) || 0));
    writeLocal('thanhxuanky_soundtrack_volume_v1', volume);
    if (byId('txk-mp-music-vol')) byId('txk-mp-music-vol').value = volume;
    if (txkAudioCtx && txkMusicBus) {
        txkMusicBus.gain.setTargetAtTime(volume, txkAudioCtx.currentTime, 0.12);
    }
    for (const audio of document.querySelectorAll('audio')) {
        if (!audio.dataset.txkArchiveAmbience && !connectedMediaElements.has(audio)) {
            audio.volume = volume;
        }
    }
}
globalThis.txMusicVolume = txMusicVolume;

function tx7ChangeWave(value) {
    tx7WaveKind = normalizeWaveChoice(value);
    writeSetting('tx7_wave_kind', tx7WaveKind);
    if (byId('tx7-wave-choice')) byId('tx7-wave-choice').value = tx7WaveKind;
    if (byId('txk-mp-preset')) byId('txk-mp-preset').value = tx7WaveKind;
    refreshSoundscape();
}

function releaseArchiveVoice(voice) {
    if (!voice) return;
    if (pendingAmbience === voice) pendingAmbience = null;
    if (fadingArchiveVoice === voice) fadingArchiveVoice = null;
    if (activeArchiveVoice === voice) activeArchiveVoice = null;
    voice.audio.pause();
    voice.audio.removeAttribute('src');
    voice.audio.load();
}

function paintArchiveAmbience(now) {
    ambienceFrame = 0;
    const dt = ambienceLastTime ? Math.min(0.1, Math.max(0.004, (now - ambienceLastTime) / 1000)) : 1 / 60;
    ambienceLastTime = now;
    const gainDelta = ambienceTarget - ambienceGain;
    const alpha = 1 - Math.exp(-dt / 0.14);
    ambienceGain = Math.abs(gainDelta) < 0.002 ? ambienceTarget : ambienceGain + gainDelta * alpha;
    let moving = Boolean((activeArchiveVoice || fadingArchiveVoice) && ambienceGain !== ambienceTarget);
    for (const voice of [activeArchiveVoice, fadingArchiveVoice]) {
        if (!voice) continue;
        if (!voice.fade) {
            voice.audio.volume = txkMasterMuted ? 0 : Math.max(0, Math.min(1, voice.level * ambienceGain));
            continue;
        }
        const { from, target, start } = voice.fade;
        const progress = Math.min(1, (now - start) / 860);
        const angle = Math.PI * progress / 2;
        const level = target > from ? from + (target - from) * Math.sin(angle) : target + (from - target) * Math.cos(angle);
        voice.level = Math.max(0, Math.min(1, level));
        voice.audio.volume = txkMasterMuted ? 0 : Math.max(0, Math.min(1, voice.level * ambienceGain));
        if (progress < 1) moving = true;
        else if (target === 0) releaseArchiveVoice(voice);
        else voice.fade = null;
    }
    if (moving) ambienceFrame = requestAnimationFrame(paintArchiveAmbience);
    else ambienceLastTime = 0;
}

function fadeArchiveAmbience(voice, target) {
    if (!voice) return;
    voice.fade = { from: voice.level, target, start: performance.now() };
    if (!ambienceFrame) ambienceFrame = requestAnimationFrame(paintArchiveAmbience);
}

async function refreshSoundscape() {
    if (!ambienceEnabled || document.hidden) {
        tx7WaveUI();
        return;
    }
    const requested = selectedAmbience();
    const isDirectArchive = Object.hasOwn(AMBIENCE_FILES, requested);
    const kind = isDirectArchive && !supportsOggOpusOrVorbis() ? 'ocean-shore' : requested;

    // Path 1: Hybrid 48 kHz Conditioned OGG Recording + Warm Web Audio Sub-Swell DSP (with pure-DSP fallback)
    if (!Object.hasOwn(AMBIENCE_FILES, kind)) {
        releaseArchiveVoice(pendingAmbience);
        if (activeArchiveVoice) {
            fadingArchiveVoice = activeArchiveVoice;
            activeArchiveVoice = null;
            fadeArchiveAmbience(fadingArchiveVoice, 0);
        }
        const preset = SOUNDSCAPE_PRESETS[kind] || SOUNDSCAPE_PRESETS['gentle-waves'];
        const canLayerOgg = supportsOggOpusOrVorbis() && Object.hasOwn(AMBIENCE_FILES, preset.archiveKey);

        if (activeSynthVoice?.kind === kind && (!canLayerOgg || activeHybridOgg?.archiveKey === preset.archiveKey)) {
            applyAmbienceGain();
            tx7WaveUI();
            return;
        }

        const prevSynth = activeSynthVoice;
        const initialDspLevel = canLayerOgg ? preset.dspMix : preset.fallbackMix;
        const nextSynth = createProceduralSoundscapeVoice(kind, initialDspLevel);
        if (!nextSynth) {
            ambienceEnabled = false;
            showToast('Trình duyệt chưa hỗ trợ Web Audio cho không gian âm thanh.', 'warning');
            tx7WaveUI();
            return;
        }
        activeSynthVoice = nextSynth;
        if (prevSynth) prevSynth.stop(0.65);

        if (canLayerOgg) {
            if (!activeHybridOgg || activeHybridOgg.archiveKey !== preset.archiveKey) {
                const prevOgg = activeHybridOgg;
                activeHybridOgg = createHybridOggLayer(preset.archiveKey, {
                    mix: preset.oggMix,
                    highpassHz: preset.oggHighpassHz,
                    lowpassHz: preset.oggLowpassHz,
                    onReady() {
                        if (activeSynthVoice === nextSynth) nextSynth.setLevel(preset.dspMix, 0.45);
                    },
                    onUnavailable() {
                        // Seamless pure-DSP fallback if OGG cannot play
                        if (activeSynthVoice === nextSynth) nextSynth.setLevel(preset.fallbackMix, 0.35);
                    }
                });
                if (prevOgg) prevOgg.stop(0.75);
            }
        } else if (activeHybridOgg) {
            activeHybridOgg.stop(0.55);
            activeHybridOgg = null;
        }

        applyAmbienceGain();
        ensureVisualizerLoop();
        tx7WaveUI();
        return;
    }

    // Path 2: Direct Conditioned 48 kHz OGG Recording (seamless dual-deck loop crossfade)
    if (activeSynthVoice) {
        activeSynthVoice.stop(0.5);
        activeSynthVoice = null;
    }
    if (activeHybridOgg?.archiveKey === kind) {
        tx7WaveUI();
        return;
    }
    const prevOgg = activeHybridOgg;
    activeHybridOgg = createHybridOggLayer(kind, {
        mix: 0.78,
        highpassHz: 56,
        lowpassHz: 2950,
        onUnavailable() {
            // Fallback to hybrid DSP preset if direct OGG fails
            activeHybridOgg = null;
            activeSynthVoice = createProceduralSoundscapeVoice('ocean-shore', 0.75);
        }
    });
    if (prevOgg) prevOgg.stop(0.65);
    applyAmbienceGain();
    ensureVisualizerLoop();
    tx7WaveUI();
}

function toggleOceanAudio() {
    ambienceEnabled = !ambienceEnabled;
    if (ambienceEnabled) {
        ensureAudioGraph();
        refreshSoundscape();
    } else {
        if (activeSynthVoice) {
            activeSynthVoice.stop(0.45);
            activeSynthVoice = null;
        }
        if (activeHybridOgg) {
            activeHybridOgg.stop(0.45);
            activeHybridOgg = null;
        }
        releaseArchiveVoice(pendingAmbience);
        releaseArchiveVoice(fadingArchiveVoice);
        fadingArchiveVoice = activeArchiveVoice;
        activeArchiveVoice = null;
        fadeArchiveAmbience(fadingArchiveVoice, 0);
    }
    tx7WaveUI();
    ensureVisualizerLoop();
}

// ============================================================================
// LIVING GLASS MINI PLAYER (#txk-mini-player)
// ============================================================================
function formatAudioClock(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const whole = Math.floor(seconds);
    const mins = Math.floor(whole / 60);
    const secs = String(whole % 60).padStart(2, '0');
    return `${mins}:${secs}`;
}

function currentMiniPlayerAudio() {
    if (globalThis.txCueAudio && !globalThis.txCueAudio.ended) return globalThis.txCueAudio;
    const readerAudio = byId('reader-soundtrack-embed')?.querySelector('audio');
    if (readerAudio) return readerAudio;
    if (activeForegroundState.audioEl?.isConnected) return activeForegroundState.audioEl;
    return null;
}

function syncMiniPlayerUI() {
    const root = byId('txk-mini-player');
    if (!root) return;
    const readerOpen = byId('reader-modal')?.classList.contains('open');
    const hasChapterTrack = Boolean(readerOpen && typeof soundtrack !== 'undefined' && soundtrack);
    const audioEl = currentMiniPlayerAudio();
    const isAnyPlaying = ambienceEnabled || activeForegroundState.playing;
    const shouldShow = isAnyPlaying || hasChapterTrack || txkMiniExpanded;

    const transportPlaying = audioEl ? !audioEl.paused && !audioEl.ended : ambienceEnabled;
    const transportLabel = audioEl || (hasChapterTrack && !ambienceEnabled) ? 'nhạc chương' : 'tiếng sóng';
    const readerPlay = byId('v9-dock-play');
    if (readerPlay) {
        readerPlay.setAttribute('aria-pressed', String(transportPlaying));
        readerPlay.querySelector('use')?.setAttribute('href', transportPlaying ? '#i-pause' : '#i-music');
    }
    root.hidden = !shouldShow;
    document.documentElement.classList.toggle('has-mini-player', shouldShow);
    root.classList.toggle('is-expanded', txkMiniExpanded);
    root.classList.toggle('is-collapsed', !txkMiniExpanded);
    if (!shouldShow) return;

    const titleEl = byId('txk-mp-title');
    const sourceEl = byId('txk-mp-source');
    const toggleBtn = byId('txk-mp-toggle');
    const muteBtn = byId('txk-mp-mute');
    const repeatBtn = byId('txk-mp-repeat');
    const expandBtn = byId('txk-mp-expand');
    const drawer = byId('txk-mp-drawer');
    const seekRow = byId('txk-mp-seek-row');
    const seekInput = byId('txk-mp-seek');
    const timeEl = byId('txk-mp-time');
    const cueEl = byId('txk-mp-cue-status');

    let displayTitle = ambienceDisplayName(selectedAmbience());
    let displaySource = ambienceEnabled ? 'Hybrid 48kHz + DSP' : 'Tạm dừng';

    if (activeForegroundState.playing) {
        displayTitle = activeForegroundState.title || 'Nhạc chương';
        displaySource = activeForegroundState.sourceLabel + (ambienceEnabled ? ' + Sóng êm' : '');
    } else if (hasChapterTrack && typeof soundtrack !== 'undefined' && soundtrack) {
        displayTitle = soundtrack.title || 'Nhạc nền chương';
        displaySource = ambienceEnabled ? 'Sóng êm · Nhạc sẵn sàng' : 'Nhạc chương sẵn sàng';
    }

    if (titleEl) titleEl.textContent = displayTitle;
    if (sourceEl) sourceEl.textContent = displaySource;
    if (toggleBtn) {
        toggleBtn.setAttribute('aria-pressed', String(transportPlaying));
        toggleBtn.setAttribute('aria-label', (transportPlaying ? 'Tạm dừng ' : 'Phát ') + transportLabel);
        toggleBtn.querySelector('use')?.setAttribute('href', transportPlaying ? '#i-pause' : '#i-play');
    }
    if (muteBtn) {
        muteBtn.setAttribute('aria-pressed', String(txkMasterMuted));
        muteBtn.textContent = txkMasterMuted ? 'Bật tiếng' : 'Tắt tiếng';
    }
    if (repeatBtn) {
        const repeating = audioEl ? audioEl.loop : txkMiniRepeat;
        repeatBtn.setAttribute('aria-pressed', String(repeating));
    }
    if (expandBtn) expandBtn.setAttribute('aria-expanded', String(txkMiniExpanded));
    if (drawer) drawer.hidden = !txkMiniExpanded;

    if (seekRow && seekInput && timeEl) {
        const hasSeekable = Boolean(audioEl && Number.isFinite(audioEl.duration) && audioEl.duration > 0);
        seekRow.hidden = !hasSeekable;
        if (hasSeekable) {
            if (!seekInput.matches(':active')) {
                seekInput.value = String(Math.round((audioEl.currentTime / audioEl.duration) * 1000));
            }
            timeEl.textContent = `${formatAudioClock(audioEl.currentTime)} / ${formatAudioClock(audioEl.duration)}`;
        }
    }

    if (cueEl) {
        const cueCount = (typeof readerChapter !== 'undefined' && readerChapter?.musicCues?.length) || 0;
        if (globalThis.txCueAudio && !globalThis.txCueAudio.paused) {
            cueEl.textContent = 'Đang phát mốc nhạc theo đoạn văn';
        } else if (readerOpen && cueCount > 0) {
            cueEl.textContent = `${cueCount} mốc nhạc đoạn văn · Tự động: ${typeof txAutoMusic !== 'undefined' && txAutoMusic ? 'Bật' : 'Tắt'}`;
        } else {
            cueEl.textContent = ambienceEnabled ? `Cảnh âm: ${ambienceDisplayName(selectedAmbience())}` : 'Âm thanh không gian đang nghỉ';
        }
    }
}

let _txkLastSpecMs = 0;
let _txkLastClockSec = -1;
function drawSpectrumCanvas(now = performance.now()) {
    txkVisualFrame = 0;
    const isPlaying = (ambienceEnabled || activeForegroundState.playing) && !txkMasterMuted && !document.hidden;
    if (isPlaying && now - _txkLastSpecMs < 42) {
        if (!motionPreference.matches) txkVisualFrame = requestAnimationFrame(drawSpectrumCanvas);
        return;
    }
    _txkLastSpecMs = now;
    const canvas = byId('txk-audio-spectrum');
    const root = byId('txk-mini-player');

    const audioEl = currentMiniPlayerAudio();
    if (audioEl && !audioEl.paused && root && !root.hidden) {
        const sec = Math.floor(audioEl.currentTime);
        if (sec !== _txkLastClockSec) {
            _txkLastClockSec = sec;
            const seekInput = byId('txk-mp-seek');
            const timeEl = byId('txk-mp-time');
            if (seekInput && timeEl && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
                if (!seekInput.matches(':active')) {
                    seekInput.value = String(Math.round((audioEl.currentTime / audioEl.duration) * 1000));
                }
                timeEl.textContent = `${formatAudioClock(audioEl.currentTime)} / ${formatAudioClock(audioEl.duration)}`;
            }
        }
    }

    let rms = 0;
    if (canvas && root && !root.hidden) {
        const ctx2d = canvas.getContext('2d');
        const w = canvas.width, h = canvas.height;
        ctx2d.clearRect(0, 0, w, h);
        const bars = 16;
        const gap = 2;
        const barW = Math.max(2, Math.floor((w - gap * (bars - 1)) / bars));

        if (isPlaying && txkAnalyser && txkFreqData && activeForegroundState.provider !== 'youtube' && activeForegroundState.provider !== 'spotify') {
            txkAnalyser.getByteFrequencyData(txkFreqData);
            let sum = 0;
            for (let i = 0; i < bars; i++) {
                const bin = Math.min(txkFreqData.length - 1, Math.floor((i / bars) * (txkFreqData.length * 0.65)));
                const val = txkFreqData[bin] / 255;
                sum += val * val;
                const bh = Math.max(3, Math.round(val * (h - 4)));
                const x = i * (barW + gap);
                const y = Math.round((h - bh) / 2);
                ctx2d.fillStyle = val > 0.55 ? 'rgba(214, 178, 108, 0.92)' : 'rgba(138, 212, 236, 0.86)';
                ctx2d.beginPath();
                ctx2d.roundRect(x, y, barW, bh, 1.5);
                ctx2d.fill();
            }
            rms = Math.sqrt(sum / bars);
        } else {
            ctx2d.fillStyle = isPlaying ? 'rgba(214, 178, 108, 0.55)' : 'rgba(145, 172, 194, 0.36)';
            for (let i = 0; i < bars; i++) {
                const x = i * (barW + gap);
                const bh = isPlaying ? 5 : 2;
                ctx2d.fillRect(x, Math.round((h - bh) / 2), barW, bh);
            }
            rms = isPlaying ? 0.25 : 0;
        }
    }

    if (typeof globalThis.txkSetLiveAudioState === 'function') {
        globalThis.txkSetLiveAudioState(isPlaying, rms);
    }

    if (isPlaying && !motionPreference.matches) {
        txkVisualFrame = requestAnimationFrame(drawSpectrumCanvas);
    }
}

function ensureVisualizerLoop() {
    if (!txkVisualFrame) txkVisualFrame = requestAnimationFrame(drawSpectrumCanvas);
}

function txkMiniPlayerToggle() {
    const audioEl = currentMiniPlayerAudio();
    if (audioEl) {
        if (audioEl.paused) {
            connectForegroundAudio(audioEl);
            audioEl.play().catch(() => {});
        } else {
            audioEl.pause();
        }
        applyAmbienceGain();
        return;
    }
    const readerOpen = byId('reader-modal')?.classList.contains('open');
    if (readerOpen && typeof soundtrack !== 'undefined' && soundtrack && typeof toggleChapterSoundtrack === 'function' && !ambienceEnabled) {
        toggleChapterSoundtrack();
        return;
    }
    toggleOceanAudio();
}

function txkMiniPlayerSeek(value) {
    const audioEl = currentMiniPlayerAudio();
    if (!audioEl || !Number.isFinite(audioEl.duration) || audioEl.duration <= 0) return;
    const ratio = Math.max(0, Math.min(1, Number(value) / 1000));
    audioEl.currentTime = ratio * audioEl.duration;
    syncMiniPlayerUI();
}

function txkMiniPlayerMute() {
    txkMasterMuted = !txkMasterMuted;
    if (txkAudioCtx && txkMasterGain) {
        txkMasterGain.gain.setTargetAtTime(txkMasterMuted ? 0 : 0.86, txkAudioCtx.currentTime, 0.08);
    }
    if (activeArchiveVoice) {
        activeArchiveVoice.audio.volume = txkMasterMuted ? 0 : activeArchiveVoice.level * ambienceGain;
    }
    for (const audio of document.querySelectorAll('audio')) {
        if (!connectedMediaElements.has(audio)) audio.muted = txkMasterMuted;
    }
    syncMiniPlayerUI();
    ensureVisualizerLoop();
}

function txkMiniPlayerRepeat() {
    txkMiniRepeat = !txkMiniRepeat;
    const audioEl = currentMiniPlayerAudio();
    if (audioEl) audioEl.loop = txkMiniRepeat;
    syncMiniPlayerUI();
}

function txkMiniPlayerExpand(force) {
    txkMiniExpanded = typeof force === 'boolean' ? force : !txkMiniExpanded;
    syncMiniPlayerUI();
}

globalThis.txkMiniPlayerToggle = txkMiniPlayerToggle;
globalThis.txkMiniPlayerSeek = txkMiniPlayerSeek;
globalThis.txkMiniPlayerMute = txkMiniPlayerMute;
globalThis.txkMiniPlayerRepeat = txkMiniPlayerRepeat;
globalThis.txkMiniPlayerExpand = txkMiniPlayerExpand;
globalThis.txkSyncMiniPlayer = syncMiniPlayerUI;

function initSoundscape() {
    tx7WaveKind = normalizeWaveChoice(readSetting('tx7_wave_kind') || 'scene');
    if (byId('tx7-wave-choice')) byId('tx7-wave-choice').value = tx7WaveKind;
    if (byId('txk-mp-preset')) byId('txk-mp-preset').value = tx7WaveKind;
    if (byId('txk-mp-ambience-vol')) byId('txk-mp-ambience-vol').value = readSetting('tx_wave_volume') ?? 0.65;
    if (byId('txk-mp-music-vol')) byId('txk-mp-music-vol').value = readLocal('thanhxuanky_soundtrack_volume_v1', 0.68);
    tx7WaveUI();

    const lifecycle = new AbortController(), { signal } = lifecycle;
    for (const type of ['playing', 'pause', 'ended', 'loadedmetadata']) {
        document.addEventListener(type, event => {
            if (event.target instanceof HTMLAudioElement && !event.target.dataset.txkArchiveAmbience) {
                connectForegroundAudio(event.target);
            }
            applyAmbienceGain();
        }, { capture: true, signal });
    }
    const players = ['reader-soundtrack-embed', 'story-detail-content'].map(byId).filter(Boolean);
    const observer = new MutationObserver(applyAmbienceGain);
    for (const container of players) observer.observe(container, { childList: true, subtree: true });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            if (activeSynthVoice) {
                activeSynthVoice.stop(0.25);
                activeSynthVoice = null;
            }
            activeHybridOgg?.pause();
            releaseArchiveVoice(pendingAmbience);
            releaseArchiveVoice(fadingArchiveVoice);
            activeArchiveVoice?.audio.pause();
        } else if (ambienceEnabled) {
            activeHybridOgg?.resume();
            if (activeArchiveVoice) {
                activeArchiveVoice.audio.play().catch(() => {
                    releaseArchiveVoice(activeArchiveVoice);
                    ambienceEnabled = false;
                    tx7WaveUI();
                });
            }
            refreshSoundscape();
            ensureVisualizerLoop();
        }
        tx7WaveUI();
    }, { signal });

    addEventListener('pagehide', event => {
        if (event.persisted) return;
        lifecycle.abort();
        observer.disconnect();
        cancelAnimationFrame(ambienceFrame);
        cancelAnimationFrame(txkVisualFrame);
        if (activeSynthVoice) { activeSynthVoice.stop(0.05); activeSynthVoice = null; }
        if (activeHybridOgg) { activeHybridOgg.stop(0.05); activeHybridOgg = null; }
        for (const voice of [activeArchiveVoice, fadingArchiveVoice, pendingAmbience]) releaseArchiveVoice(voice);
        if (txkAudioCtx && txkAudioCtx.state !== 'closed') txkAudioCtx.close().catch(() => {});
    }, { signal });
}
