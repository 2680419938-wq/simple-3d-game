import { SOUNDS, VOICES, ALIAS, castSound, impactSound, attenuation, panFor, fileFor, voiceFileFor, createAudio } from '../src/audio.js';
import { POOL } from '../src/progression.js';

let pass = 0, fail = 0;
const ok = (n, c, extra = '') => { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (extra ? ' — ' + extra : '')); } };

ok('every sound has a duration', Object.values(SOUNDS).every((s) => s.dur > 0 && s.gain > 0));
ok('gain stays below 1', Object.values(SOUNDS).every((s) => s.gain <= 0.7));
ok('all ten pool elements have cast and impact sounds',
  POOL.length === 10 && POOL.every((el) => SOUNDS[castSound(el)] && SOUNDS[impactSound(el)]));
ok('aliased elements borrow a family sound', ALIAS.snare === 'thunder' && castSound('snare') === 'cast_thunder' && impactSound('glacier') === 'impact_ice' && castSound('meteor') === 'cast_phoenix');
ok('three new elements have their own voices', ['void', 'singularity', 'worldtree'].every((el) => !ALIAS[el] && SOUNDS['cast_' + el] && SOUNDS['impact_' + el]));
ok('unknown element falls back to swing', castSound('nope') === 'swing' && impactSound('nope') === 'hit');
ok('attenuation is 1 at 0 m', attenuation(0) === 1);
ok('attenuation decays with distance', attenuation(10) < attenuation(2) && attenuation(10) > 0.4, String(attenuation(10)));
ok('attenuation clamps negatives', attenuation(-5) === 1);
ok('pan centres at 0', panFor(0) === 0);
ok('pan clamps to +-1', panFor(50) === 1 && panFor(-50) === -1);
ok('pan is proportional', Math.abs(panFor(6) - 0.5) < 1e-9, String(panFor(6)));
ok('voice caps exist for the noisy sounds', VOICES.land > 0 && VOICES.die > 0);
// ---- 真实音频层：public/audio 的 mp3 优先，缺文件时回落合成（用假 AudioContext + 假 fetch 验）----
class FakeNode {
  constructor() {
    const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
    this.gain = param(); this.pan = param(); this.frequency = param(); this.Q = param(); this.detune = param(); this.playbackRate = param();
    this.threshold = param(); this.knee = param(); this.ratio = param(); this.attack = param(); this.release = param();
  }
  connect(n) { return n; }
  start() { this.started = true; }
  stop() { this.stopped = true; }
}
class FakeCtx {
  constructor() { this.currentTime = 0; this.state = 'running'; this.sampleRate = 48000; this.destination = new FakeNode(); }
  createGain() { return new FakeNode(); }
  createBiquadFilter() { return new FakeNode(); }
  createBufferSource() { return new FakeNode(); }
  createOscillator() { return new FakeNode(); }
  createStereoPanner() { return new FakeNode(); }
  createDynamicsCompressor() { return new FakeNode(); }
  createBuffer(ch, len, sr) { return { duration: len / sr, getChannelData: () => new Float32Array(len) }; }
  decodeAudioData(ab, ok) { const b = { duration: ab.byteLength / 16000 }; if (ok) ok(b); return Promise.resolve(b); }
  resume() { return Promise.resolve(); }
}
globalThis.window = { AudioContext: FakeCtx };
const served = new Set(['/audio/sfx/jump.mp3', '/audio/sfx/amb_forest_day.mp3', '/audio/voice/alan/alan-greeting-01.mp3']);
const asked = [];
globalThis.fetch = async (u) => { asked.push(u); return served.has(u) ? { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(16000) } : { ok: false, status: 404 }; };

ok('fileFor maps a known sound into public/audio', fileFor('jump') === '/audio/sfx/jump.mp3');
ok('fileFor has no path for an unknown sound', fileFor('nope') === null);
ok('voiceFileFor builds npc/line path', voiceFileFor('alan', 'alan-greeting-01') === '/audio/voice/alan/alan-greeting-01.mp3');
ok('voiceFileFor refuses half a path', voiceFileFor('alan', '') === null);

const a = createAudio({});
ok('play works before any mp3 arrives (synth covers it)', a.play('jump') === true, JSON.stringify(a.stats()));
ok('play requested exactly the jump mp3', asked.includes('/audio/sfx/jump.mp3'), asked.join(','));
ok('preload resolves the served file', (await a.loadFile('jump')) !== null);
ok('a 404 file resolves null instead of throwing', (await a.loadFile('growl')) === null);
let s = a.stats();
ok('stats count one loaded and one failed file', s.files.loaded === 1 && s.files.failed === 1, JSON.stringify(s.files));
ok('a dead file is not retried', (await a.loadFile('growl')) === null && asked.filter((u) => u.endsWith('growl.mp3')).length === 1);
ok('play still succeeds when the mp3 is missing', a.play('growl') === true);
ok('a loaded file is played from the buffer', a.play('jump') === true && a.stats().files.pending === 0);
ok('ambience starts and is reported', (await a.startAmbience('amb_forest_day', { gain: 0.2 })) === true && a.stats().ambience === 'amb_forest_day');
ok('ambience stops', a.stopAmbience(0) === true && a.stats().ambience === null);
ok('a voice line plays', (await a.speak('alan', 'alan-greeting-01')) === true && a.stats().voiceLines === 1);
ok('a missing voice line reports false', (await a.speak('lu', 'lu-nope-01')) === false && a.stats().voiceFailed === 1);
const off = createAudio({ files: false });
ok('files:false keeps the pure synth path', off.play('jump') === true && off.stats().files.loaded === 0);

console.log(pass + ' PASS, ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
