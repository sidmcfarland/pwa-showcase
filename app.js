// Web Superpowers: a tour of hardware and native capabilities available to a PWA.
// Each demo is self-contained, feature-detected, and degrades gracefully.

/* ---------- tiny helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null) el.append(k.nodeType ? k : document.createTextNode(k));
  return el;
}
const btn = (label, onclick, cls = '') => h('button', { class: 'btn ' + cls, onclick, type: 'button' }, label);
const out = (text = '') => h('div', { class: 'out', text });
const row = (...kids) => h('div', { class: 'row' }, ...kids);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fmt = (n, d = 2) => (n == null || Number.isNaN(n) ? '–' : Number(n).toFixed(d));
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600);
}
function errText(e) {
  if (!e) return 'Unknown error';
  if (e.name === 'NotAllowedError') return 'Permission denied or the action was dismissed. You can re-enable it in site settings (tap the icon left of the address bar, or long-press the app icon → App info).';
  if (e.name === 'NotFoundError') return 'Nothing selected or no matching device found.';
  if (e.name === 'NotSupportedError') return 'Not supported on this device or browser.';
  if (e.name === 'SecurityError') return 'Blocked for security reasons (needs HTTPS, a user tap, or a top-level window).';
  return `${e.name || 'Error'}: ${e.message || e}`;
}
function showErr(o, e) { o.classList.add('err'); o.textContent = errText(e); }
function setOut(o, t) { o.classList.remove('err'); o.textContent = t; }
function kv(obj) {
  const dl = h('dl', { class: 'kv' });
  for (const [k, v] of Object.entries(obj)) dl.append(h('dt', { text: k }), h('dd', { text: String(v) }));
  return dl;
}
const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches || navigator.standalone;

/* ---------- shared camera helper ---------- */
async function startCamera(video, facingMode = 'environment', extra = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode, width: { ideal: 1920 }, height: { ideal: 1080 }, ...extra }, audio: false
  });
  video.srcObject = stream; video.playsInline = true; video.muted = true;
  await video.play();
  return stream;
}
const stopStream = (s) => s && s.getTracks().forEach((t) => t.stop());

/* ---------- demo registry ---------- */
const CATS = ['All', 'Sensors', 'Media', 'Connect', 'Native', 'System'];
const demos = [];
const demo = (d) => demos.push(d);

/* ===== NATIVE ===== */
let deferredInstall = null;
demo({
  id: 'install', cat: 'Native', icon: '📲', title: 'Install as an app',
  desc: 'Home screen icon, own window, no browser bar',
  wow: 'The web manifest + service worker make Chrome treat this site as a real app: it gets an icon, splash screen, its own task in Recents, app shortcuts (long-press the icon) and appears in Android\'s app list.',
  support: () => ('serviceWorker' in navigator ? 'ok' : 'no'),
  build(body) {
    const o = out();
    const b = btn('Install now', async () => {
      if (!deferredInstall) return setOut(o, 'Chrome hasn\'t offered the install prompt yet. Use the ⋮ menu → "Add to Home screen" / "Install app".');
      deferredInstall.prompt();
      const { outcome } = await deferredInstall.userChoice;
      setOut(o, `Install prompt result: ${outcome}`); deferredInstall = null;
    }, 'primary');
    const refresh = () => setOut(o, standalone()
      ? '✅ Running as an installed app (display-mode: standalone). Try long-pressing the home-screen icon for shortcuts.'
      : 'Running in a browser tab. Install to get the full app experience.');
    refresh();
    body.append(row(b), o, h('p', { class: 'wow', text: 'Tip: once installed, share a photo from Google Photos and pick "Superpowers" as the target.' }));
  }
});

demo({
  id: 'notifications', cat: 'Native', icon: '🔔', title: 'Notifications',
  desc: 'System notifications with buttons, images and vibration',
  wow: 'Notifications are shown by the service worker, so they look and behave like native ones: action buttons, big images, a monochrome status-bar badge, custom vibration, and they can open the app when tapped. With a push server, they can arrive even when the app is closed.',
  support: () => ('Notification' in window && 'serviceWorker' in navigator ? 'ok' : 'no'),
  build(body, ctx) {
    const o = out(`Permission: ${Notification.permission}`);
    const show = async (delay) => {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') throw Object.assign(new Error('Notifications blocked'), { name: 'NotAllowedError' });
        const reg = await navigator.serviceWorker.ready;
        if (delay) { setOut(o, `Lock your phone now… notification in ${delay / 1000}s`); await wait(delay); }
        await reg.showNotification('Hello from the web 👋', {
          body: 'This is a real Android notification sent by a website. Try the buttons.',
          icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', image: makeBanner(),
          vibrate: [100, 50, 100, 50, 300], tag: 'demo', renotify: true, requireInteraction: false,
          actions: [{ action: 'open', title: 'Open app' }, { action: 'vibrate', title: 'Vibrate demo' }],
          data: { at: Date.now() }
        });
        setOut(o, 'Notification sent. Pull down your notification shade.');
      } catch (e) { showErr(o, e); }
    };
    const onMsg = (e) => { if (e.data?.type === 'notification-click') setOut(o, `You tapped the notification (${e.data.action}).`); };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    ctx.onClose(() => navigator.serviceWorker?.removeEventListener('message', onMsg));
    const p = new URLSearchParams(location.search).get('clicked');
    if (p) setOut(o, `App opened from a notification tap (${p}).`);
    body.append(row(btn('Notify now', () => show(0), 'primary'), btn('Notify in 10 s', () => show(10000))), o);
  }
});

function makeBanner() {
  const c = document.createElement('canvas'); c.width = 720; c.height = 360;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 720, 360); gr.addColorStop(0, '#5b2bd6'); gr.addColorStop(1, '#16c6ff');
  g.fillStyle = gr; g.fillRect(0, 0, 720, 360);
  g.fillStyle = '#fff'; g.font = 'bold 56px system-ui'; g.fillText('Web Superpowers', 40, 170);
  g.font = '30px system-ui'; g.fillText(new Date().toLocaleTimeString(), 40, 230);
  return c.toDataURL('image/png');
}

demo({
  id: 'badge', cat: 'Native', icon: '🔴', title: 'App icon badge',
  desc: 'Set a badge on the home-screen icon',
  wow: 'navigator.setAppBadge() marks the installed app icon, like an unread counter. On Android the launcher shows a notification dot.',
  support: () => ('setAppBadge' in navigator ? (standalone() ? 'ok' : 'part') : 'no'),
  build(body) {
    let n = 0; const o = out(standalone() ? '' : 'Install the app first; badges only appear on installed app icons.');
    body.append(row(
      btn('+1 badge', async () => { try { await navigator.setAppBadge(++n); setOut(o, `Badge set to ${n}. Go to the home screen to see it.`); } catch (e) { showErr(o, e); } }, 'primary'),
      btn('Clear', async () => { n = 0; try { await navigator.clearAppBadge(); setOut(o, 'Badge cleared.'); } catch (e) { showErr(o, e); } })
    ), o);
  }
});

demo({
  id: 'share', cat: 'Native', icon: '📤', title: 'Share sheet',
  desc: 'Open Android\'s native share sheet with text or files',
  wow: 'navigator.share() opens the exact same share sheet native apps use, including sharing files generated on the fly.',
  support: () => ('share' in navigator ? 'ok' : 'no'),
  build(body) {
    const o = out();
    const shareText = async () => {
      try { await navigator.share({ title: 'Web Superpowers', text: 'Look what a website can do on my phone!', url: location.href.split('?')[0] }); setOut(o, 'Shared!'); }
      catch (e) { if (e.name !== 'AbortError') showErr(o, e); else setOut(o, 'Share cancelled.'); }
    };
    const shareImg = async () => {
      try {
        const blob = await (await fetch(makeBanner())).blob();
        const file = new File([blob], 'web-superpowers.png', { type: 'image/png' });
        if (!navigator.canShare?.({ files: [file] })) throw Object.assign(new Error('File sharing not supported'), { name: 'NotSupportedError' });
        await navigator.share({ files: [file], title: 'Generated image' }); setOut(o, 'Image shared!');
      } catch (e) { if (e.name !== 'AbortError') showErr(o, e); else setOut(o, 'Share cancelled.'); }
    };
    body.append(row(btn('Share link', shareText, 'primary'), btn('Share generated image', shareImg)), o);
  }
});

demo({
  id: 'share-target', cat: 'Native', icon: '📥', title: 'Receive shares',
  desc: 'Appear in other apps\' share sheets',
  wow: 'Once installed, this app is listed in Android\'s share sheet. Share a photo, link or text from any app (Photos, Chrome, YouTube…) and pick "Superpowers": the service worker receives it, even files, with no server involved.',
  support: () => ('serviceWorker' in navigator ? (standalone() ? 'ok' : 'part') : 'no'),
  async build(body) {
    const o = out(standalone() ? 'Nothing received yet. Share something to "Superpowers" from another app.' : 'Install the app, then share something to "Superpowers" from another app.');
    const files = h('div', { class: 'files' });
    body.append(o, files);
    try {
      const r = await fetch('./shared/meta.json', { cache: 'no-store' });
      if (!r.ok) return;
      const meta = await r.json();
      setOut(o, `Received ${new Date(meta.at).toLocaleString()}\n` +
        (meta.title ? `Title: ${meta.title}\n` : '') + (meta.text ? `Text: ${meta.text}\n` : '') + (meta.url ? `URL: ${meta.url}\n` : '') +
        `Files: ${meta.files.length ? meta.files.map((f) => `${f.name} (${f.type}, ${(f.size / 1024).toFixed(1)} KB)`).join(', ') : 'none'}`);
      for (const f of meta.files) {
        if (f.type.startsWith('image/')) files.append(h('img', { class: 'preview', src: f.key, alt: f.name }));
        else if (f.type.startsWith('video/')) files.append(h('video', { src: f.key, controls: true }));
        else if (f.type.startsWith('audio/')) files.append(h('audio', { src: f.key, controls: true }));
      }
    } catch { /* nothing shared */ }
  }
});

demo({
  id: 'contacts', cat: 'Native', icon: '👥', title: 'Contact picker',
  desc: 'Pick contacts from your address book',
  wow: 'The Contact Picker opens Android\'s own contacts UI. You choose exactly which contacts and fields to hand over; the site never sees the rest.',
  support: () => ('contacts' in navigator && 'ContactsManager' in window ? 'ok' : 'no'),
  build(body) {
    const o = out();
    body.append(row(btn('Pick contacts', async () => {
      try {
        const props = await navigator.contacts.getProperties();
        const list = await navigator.contacts.select(props, { multiple: true });
        setOut(o, list.length ? list.map((c) => [c.name?.[0], c.tel?.[0], c.email?.[0]].filter(Boolean).join(' · ')).join('\n') : 'No contacts chosen.');
      } catch (e) { showErr(o, e); }
    }, 'primary')), o);
  }
});

demo({
  id: 'vibration', cat: 'Native', icon: '📳', title: 'Vibration',
  desc: 'Drive the haptic motor with custom patterns',
  wow: 'navigator.vibrate() takes millisecond on/off patterns, so you can play rhythms or even tap out Morse code.',
  support: () => ('vibrate' in navigator ? 'ok' : 'no'),
  build(body) {
    const o = out();
    const v = (p, name) => { const ok = navigator.vibrate(p); setOut(o, ok ? `Playing: ${name}` : 'Vibration was blocked (tap first, and check the phone isn\'t in silent/battery-saver).'); };
    const input = h('input', { type: 'text', value: 'SOS', 'aria-label': 'Text for Morse code' });
    body.append(
      row(btn('Tap', () => v(40, 'tap'), 'primary'), btn('Heartbeat', () => v([80, 120, 80, 600, 80, 120, 80, 600, 80, 120, 80], 'heartbeat')),
        btn('Ramp', () => v([20, 80, 40, 80, 60, 80, 80, 80, 120, 80, 200], 'ramp')), btn('Stop', () => v(0, 'stop'))),
      row(input, btn('Morse', () => v(morse(input.value), `Morse "${input.value}"`))), o);
  }
});
function morse(text) {
  const M = { a: '.-', b: '-...', c: '-.-.', d: '-..', e: '.', f: '..-.', g: '--.', h: '....', i: '..', j: '.---', k: '-.-', l: '.-..', m: '--', n: '-.', o: '---', p: '.--.', q: '--.-', r: '.-.', s: '...', t: '-', u: '..-', v: '...-', w: '.--', x: '-..-', y: '-.--', z: '--..', 0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.' };
  const u = 90, p = [];
  for (const ch of text.toLowerCase()) {
    if (ch === ' ') { p.push(0, u * 7); continue; }
    const code = M[ch]; if (!code) continue;
    for (const s of code) p.push(s === '.' ? u : u * 3, u);
    p[p.length - 1] = u * 3;
  }
  return p;
}

demo({
  id: 'fullscreen', cat: 'Native', icon: '🔄', title: 'Fullscreen & orientation lock',
  desc: 'Go edge-to-edge and lock portrait or landscape',
  wow: 'Games and video players can hide the system bars and lock the screen rotation, just like native apps.',
  support: () => (document.fullscreenEnabled ? (screen.orientation?.lock ? 'ok' : 'part') : 'no'),
  build(body, ctx) {
    const o = out();
    const show = () => setOut(o, `Orientation: ${screen.orientation?.type || 'unknown'} (${screen.orientation?.angle ?? '?'}°)\nFullscreen: ${!!document.fullscreenElement}`);
    const lock = async (t) => {
      try {
        if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        await screen.orientation.lock(t); show(); toast(`Locked to ${t}`);
      } catch (e) { showErr(o, e); }
    };
    screen.orientation?.addEventListener('change', show); document.addEventListener('fullscreenchange', show);
    ctx.onClose(() => { screen.orientation?.removeEventListener('change', show); document.removeEventListener('fullscreenchange', show); });
    show();
    body.append(row(btn('Lock landscape', () => lock('landscape'), 'primary'), btn('Lock portrait', () => lock('portrait')),
      btn('Unlock & exit', async () => { try { screen.orientation.unlock(); if (document.fullscreenElement) await document.exitFullscreen(); show(); } catch (e) { showErr(o, e); } })), o);
  }
});

demo({
  id: 'mediasession', cat: 'Native', icon: '🎵', title: 'Lock-screen media controls',
  desc: 'Album art and play/pause in the notification shade',
  wow: 'The Media Session API puts a full media notification on the lock screen and in Quick Settings, with artwork, a seek bar, and buttons that call back into the web app.',
  support: () => ('mediaSession' in navigator ? 'ok' : 'no'),
  build(body, ctx) {
    const o = out();
    const tracks = [{ title: 'Sine Sunrise', notes: [261.6, 329.6, 392, 523.3] }, { title: 'Minor Mood', notes: [220, 261.6, 329.6, 440] }, { title: 'Pentatonic Drift', notes: [293.7, 329.6, 392, 440, 587.3] }];
    let i = 0; const audio = h('audio', { loop: true, controls: true, style: 'width:100%' });
    const load = async () => {
      const t = tracks[i];
      audio.src = synthWav(t.notes);
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title, artist: 'Web Superpowers', album: 'Generated in your browser',
        artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }]
      });
      await audio.play(); setOut(o, `Playing "${t.title}". Lock the phone or pull down the shade to see the controls.`);
    };
    const ms = navigator.mediaSession;
    ms.setActionHandler('play', () => audio.play());
    ms.setActionHandler('pause', () => audio.pause());
    ms.setActionHandler('nexttrack', () => { i = (i + 1) % tracks.length; load(); });
    ms.setActionHandler('previoustrack', () => { i = (i + tracks.length - 1) % tracks.length; load(); });
    ctx.onClose(() => { audio.pause(); });
    body.append(row(btn('Play', () => load().catch((e) => showErr(o, e)), 'primary'), btn('Next', () => { i = (i + 1) % tracks.length; load(); })), audio, o);
  }
});
function synthWav(notes) {
  const sr = 22050, beat = 0.35, len = Math.floor(sr * beat * notes.length * 2);
  const data = new Int16Array(len);
  for (let n = 0; n < len; n++) {
    const t = n / sr, idx = Math.floor(t / beat) % notes.length, local = t % beat;
    const env = Math.min(1, local * 40) * Math.exp(-local * 5);
    const f = notes[idx];
    data[n] = 12000 * env * (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t));
  }
  const buf = new ArrayBuffer(44 + data.byteLength), v = new DataView(buf);
  const w = (o, s) => [...s].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + data.byteLength, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, data.byteLength, true);
  new Int16Array(buf, 44).set(data);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

/* ===== MEDIA ===== */
demo({
  id: 'camera', cat: 'Media', icon: '📷', title: 'Camera',
  desc: 'Front/back cameras, flashlight, zoom, photos, picture-in-picture',
  wow: 'getUserMedia streams the real camera. Track capabilities expose hardware controls like the torch (flashlight) and optical/digital zoom, and the feed can float in picture-in-picture.',
  support: () => (navigator.mediaDevices?.getUserMedia ? 'ok' : 'no'),
  build(body, ctx) {
    const video = h('video', { playsinline: true, muted: true, autoplay: true });
    const o = out(); const snaps = h('div');
    const extras = h('div', { class: 'row' });
    let stream = null, facing = 'environment', torch = false;
    const start = async () => {
      stopStream(stream); extras.replaceChildren();
      try {
        stream = await startCamera(video, facing);
        const track = stream.getVideoTracks()[0];
        const caps = track.getCapabilities?.() || {}; const s = track.getSettings();
        setOut(o, `${track.label}\n${s.width}×${s.height} @ ${fmt(s.frameRate, 0)} fps` + (caps.torch ? '\nTorch available' : '') + (caps.zoom ? `\nZoom ${caps.zoom.min}–${caps.zoom.max}×` : ''));
        if (caps.torch) extras.append(btn('🔦 Flashlight', async () => { torch = !torch; await track.applyConstraints({ advanced: [{ torch }] }); }));
        if (caps.zoom) {
          const z = h('input', { type: 'range', min: caps.zoom.min, max: caps.zoom.max, step: caps.zoom.step || 0.1, value: s.zoom || caps.zoom.min, 'aria-label': 'Zoom' });
          z.addEventListener('input', () => track.applyConstraints({ advanced: [{ zoom: +z.value }] }));
          extras.append(h('label', {}, 'Zoom ', z));
        }
      } catch (e) { showErr(o, e); }
    };
    const snap = () => {
      if (!stream) return;
      const c = h('canvas'); c.width = video.videoWidth; c.height = video.videoHeight;
      c.getContext('2d').drawImage(video, 0, 0);
      const img = h('img', { class: 'preview', src: c.toDataURL('image/jpeg', 0.9), alt: 'Snapshot' });
      const a = h('a', { href: img.src, download: `photo-${Date.now()}.jpg`, class: 'btn', text: 'Save photo' });
      snaps.prepend(h('div', { style: 'margin-top:10px' }, img, row(a)));
      navigator.vibrate?.(30);
    };
    const pip = async () => {
      try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else await video.requestPictureInPicture(); }
      catch (e) { showErr(o, e); }
    };
    ctx.onClose(() => { stopStream(stream); stream = null; });
    body.append(row(btn('Start camera', start, 'primary'), btn('Flip', () => { facing = facing === 'user' ? 'environment' : 'user'; start(); }), btn('📸 Snap', snap),
      'pictureInPictureEnabled' in document ? btn('Picture-in-picture', pip) : null, btn('Stop', () => { stopStream(stream); stream = null; })), extras, video, o, snaps);
  }
});

demo({
  id: 'barcode', cat: 'Media', icon: '🔳', title: 'QR & barcode scanner',
  desc: 'On-device barcode detection from the camera',
  wow: 'The Shape Detection API uses Android\'s built-in ML barcode scanner: QR, EAN, Code 128, Data Matrix and more, in real time, with no library.',
  support: () => ('BarcodeDetector' in window ? 'ok' : 'no'),
  build(body, ctx) {
    const video = h('video', { playsinline: true, muted: true });
    const o = out('Point the camera at a QR code or barcode.');
    let stream = null, running = false;
    const start = async () => {
      try {
        const formats = await BarcodeDetector.getSupportedFormats();
        const det = new BarcodeDetector({ formats });
        stream = await startCamera(video, 'environment'); running = true;
        setOut(o, `Scanning… formats: ${formats.join(', ')}`);
        let last = '';
        while (running) {
          try {
            const codes = await det.detect(video);
            if (codes.length && codes[0].rawValue !== last) {
              last = codes[0].rawValue; navigator.vibrate?.(60);
              setOut(o, codes.map((c) => `[${c.format}] ${c.rawValue}`).join('\n'));
              if (/^https?:\/\//.test(last)) o.append('\n', h('a', { href: last, target: '_blank', rel: 'noopener', text: 'Open link ↗', style: 'color:var(--accent)' }));
            }
          } catch { /* frame not ready */ }
          await wait(150);
        }
      } catch (e) { showErr(o, e); }
    };
    const stop = () => { running = false; stopStream(stream); stream = null; };
    ctx.onClose(stop);
    body.append(row(btn('Start scanning', start, 'primary'), btn('Stop', stop)), video, o);
  }
});

demo({
  id: 'mic', cat: 'Media', icon: '🎙️', title: 'Microphone & recorder',
  desc: 'Live spectrum analyser and audio recording',
  wow: 'Web Audio gives raw access to the mic signal for real-time analysis, and MediaRecorder encodes recordings on-device.',
  support: () => (navigator.mediaDevices?.getUserMedia && 'MediaRecorder' in window ? 'ok' : 'no'),
  build(body, ctx) {
    const cv = h('canvas', { width: 600, height: 160 }); const meter = h('div', { class: 'meter' }, h('i'));
    const o = out(); const clips = h('div');
    let stream, ac, raf, rec, chunks = [];
    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
        ac = new AudioContext(); const src = ac.createMediaStreamSource(stream);
        const an = ac.createAnalyser(); an.fftSize = 1024; src.connect(an);
        const freq = new Uint8Array(an.frequencyBinCount), time = new Float32Array(an.fftSize);
        const g = cv.getContext('2d');
        const draw = () => {
          an.getByteFrequencyData(freq); an.getFloatTimeDomainData(time);
          let rms = 0; for (const x of time) rms += x * x; rms = Math.sqrt(rms / time.length);
          const db = 20 * Math.log10(rms || 1e-8);
          meter.firstChild.style.width = Math.max(0, Math.min(100, (db + 60) * 1.7)) + '%';
          g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
          const bars = 96, bw = cv.width / bars;
          for (let i = 0; i < bars; i++) {
            const v = freq[Math.floor(i * freq.length / bars / 1.5)] / 255;
            g.fillStyle = `hsl(${190 + i * 1.2},90%,${40 + v * 30}%)`;
            g.fillRect(i * bw, cv.height * (1 - v), bw - 1, cv.height * v);
          }
          setOut(o, `Level: ${fmt(db, 1)} dBFS · sample rate ${ac.sampleRate} Hz`);
          raf = requestAnimationFrame(draw);
        };
        draw();
      } catch (e) { showErr(o, e); }
    };
    const record = async () => {
      if (!stream) await start();
      if (!stream) return;
      if (rec?.state === 'recording') { rec.stop(); return; }
      chunks = []; rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        const url = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType }));
        clips.prepend(h('audio', { src: url, controls: true, style: 'width:100%;margin-top:8px' }));
        recBtn.textContent = '⏺ Record';
      };
      rec.start(); recBtn.textContent = '⏹ Stop recording';
    };
    const stop = () => { cancelAnimationFrame(raf); if (rec?.state === 'recording') rec.stop(); stopStream(stream); stream = null; ac?.close(); ac = null; };
    const recBtn = btn('⏺ Record', record);
    ctx.onClose(stop);
    body.append(row(btn('Start mic', start, 'primary'), recBtn, btn('Stop', stop)), cv, h('div', { style: 'margin-top:8px' }, meter), o, clips);
  }
});

demo({
  id: 'speech', cat: 'Media', icon: '🗣️', title: 'Speech recognition & voice',
  desc: 'Live dictation and text-to-speech',
  wow: 'The Web Speech API uses Android\'s speech engine for live transcription with interim results, and the system TTS voices to read text aloud.',
  support: () => {
    const r = 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window, s = 'speechSynthesis' in window;
    return r && s ? 'ok' : r || s ? 'part' : 'no';
  },
  build(body, ctx) {
    const o = out('Tap Listen and speak.');
    const ta = h('textarea', { value: 'Hello! I am a web page, and I can talk.' });
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let r;
    const listen = () => {
      if (!SR) return setOut(o, 'Speech recognition is not supported here.');
      r = new SR(); r.continuous = true; r.interimResults = true; r.lang = navigator.language;
      let final = '';
      r.onresult = (e) => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) final += e.results[i][0].transcript + ' '; else interim += e.results[i][0].transcript;
        }
        setOut(o, final + (interim ? `\n… ${interim}` : ''));
      };
      r.onerror = (e) => showErr(o, { name: e.error === 'not-allowed' ? 'NotAllowedError' : 'Error', message: e.error });
      r.start(); setOut(o, '🎧 Listening…');
    };
    ctx.onClose(() => { r?.stop(); speechSynthesis?.cancel(); });
    body.append(row(btn('Listen', listen, 'primary'), btn('Stop', () => r?.stop())), o,
      h('div', { style: 'margin-top:12px' }, ta),
      row(btn('🔊 Speak', () => {
        if (!('speechSynthesis' in window)) return toast('Text-to-speech not supported');
        const u = new SpeechSynthesisUtterance(ta.value); u.lang = navigator.language; speechSynthesis.cancel(); speechSynthesis.speak(u);
      })));
  }
});

/* ===== SENSORS ===== */
demo({
  id: 'geolocation', cat: 'Sensors', icon: '📍', title: 'GPS location',
  desc: 'High-accuracy position, altitude, speed and heading',
  wow: 'With enableHighAccuracy the browser uses the phone\'s GNSS chip, giving metre-level accuracy plus altitude, speed and heading while you move.',
  support: () => ('geolocation' in navigator ? 'ok' : 'no'),
  build(body, ctx) {
    const o = out(); const info = h('div'); const map = h('div');
    let id = null, last = null, dist = 0;
    const start = () => {
      setOut(o, 'Waiting for a GPS fix…');
      id = navigator.geolocation.watchPosition((p) => {
        const c = p.coords;
        if (last) dist += hav(last, c);
        last = c;
        o.textContent = '';
        info.replaceChildren(kv({
          Latitude: fmt(c.latitude, 6), Longitude: fmt(c.longitude, 6), Accuracy: `± ${fmt(c.accuracy, 0)} m`,
          Altitude: c.altitude == null ? '–' : `${fmt(c.altitude, 0)} m (± ${fmt(c.altitudeAccuracy, 0)})`,
          Speed: c.speed == null ? '–' : `${fmt(c.speed * 3.6, 1)} km/h`, Heading: c.heading == null || Number.isNaN(c.heading) ? '–' : `${fmt(c.heading, 0)}°`,
          'Distance moved': `${fmt(dist, 1)} m`, Updated: new Date(p.timestamp).toLocaleTimeString()
        }));
        if (!map.firstChild || Math.random() < 0.1) {
          const d = 0.004, bbox = [c.longitude - d, c.latitude - d, c.longitude + d, c.latitude + d].join(',');
          map.replaceChildren(h('iframe', { class: 'mapbox', loading: 'lazy', title: 'Map', src: `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${c.latitude},${c.longitude}` }));
        }
      }, (e) => showErr(o, e.code === 1 ? { name: 'NotAllowedError' } : e), { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
    };
    const stop = () => { if (id != null) navigator.geolocation.clearWatch(id); id = null; };
    ctx.onClose(stop);
    body.append(row(btn('Track me', start, 'primary'), btn('Stop', stop)), o, info, h('div', { style: 'margin-top:10px' }, map));
  }
});
function hav(a, b) {
  const R = 6371e3, r = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * r, dLon = (b.longitude - a.longitude) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * r) * Math.cos(b.latitude * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

demo({
  id: 'motion', cat: 'Sensors', icon: '🫧', title: 'Bubble level & compass',
  desc: 'Tilt, rotation and shake detection from motion sensors',
  wow: 'DeviceOrientation and DeviceMotion stream the accelerometer, gyroscope and magnetometer at 60 Hz. Here they power a spirit level, a compass and a shake detector.',
  support: () => ('DeviceOrientationEvent' in window ? 'ok' : 'no'),
  build(body, ctx) {
    const bubble = h('div', { class: 'bubble' }); const level = h('div', { class: 'level' }, bubble);
    const needle = h('div', { class: 'needle' }); const compass = h('div', { class: 'compass' }, needle, h('span', { text: 'N↑' }));
    const o = out('Tap Start, then tilt the phone. Shake it too!');
    let lastShake = 0, on = false, got = false;
    const ori = (e) => {
      got = true;
      const b = Math.max(-45, Math.min(45, e.beta || 0)), g = Math.max(-45, Math.min(45, e.gamma || 0));
      bubble.style.left = 50 - g / 45 * 40 + '%'; bubble.style.top = 50 - b / 45 * 40 + '%';
      const flat = Math.abs(b) < 1.5 && Math.abs(g) < 1.5; bubble.style.filter = flat ? 'hue-rotate(0deg) brightness(1.3)' : '';
      if (e.absolute && e.alpha != null) needle.style.transform = `rotate(${e.alpha}deg)`;
      setOut(o, `Pitch (β): ${fmt(e.beta, 1)}°   Roll (γ): ${fmt(e.gamma, 1)}°\nCompass (α): ${fmt(e.alpha, 0)}° ${e.absolute ? '(absolute)' : '(relative)'}${flat ? '\n✅ Perfectly level' : ''}`);
    };
    const mot = (e) => {
      const a = e.acceleration; if (!a) return;
      const m = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
      if (m > 18 && Date.now() - lastShake > 1200) { lastShake = Date.now(); navigator.vibrate?.([60, 40, 60]); toast(`Shake detected! (${fmt(m, 1)} m/s²)`); }
    };
    const evName = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    const start = async () => {
      try { if (typeof DeviceOrientationEvent.requestPermission === 'function') await DeviceOrientationEvent.requestPermission(); } catch (e) { return showErr(o, e); }
      if (on) return; on = true;
      addEventListener(evName, ori); addEventListener('devicemotion', mot);
      setTimeout(() => { if (!got) setOut(o, 'No sensor data received. This device may have no motion sensors (e.g. a desktop).'); }, 1500);
    };
    const stop = () => { on = false; removeEventListener(evName, ori); removeEventListener('devicemotion', mot); };
    ctx.onClose(stop);
    body.append(row(btn('Start', start, 'primary'), btn('Stop', stop)), level, compass, o);
  }
});

demo({
  id: 'sensors', cat: 'Sensors', icon: '🧭', title: 'Raw sensor readouts',
  desc: 'Generic Sensor API: accelerometer, gyroscope, magnetometer…',
  wow: 'The Generic Sensor API exposes individual hardware sensors with their own sampling frequency, including fused orientation quaternions. Each sensor below is detected on its own.',
  support: () => (['Accelerometer', 'Gyroscope', 'Magnetometer', 'AmbientLightSensor'].filter((s) => s in window).length >= 2 ? 'ok' : 'Accelerometer' in window ? 'part' : 'no'),
  build(body, ctx) {
    const list = [
      ['Accelerometer', (s) => `x ${fmt(s.x)}  y ${fmt(s.y)}  z ${fmt(s.z)} m/s²`],
      ['LinearAccelerationSensor', (s) => `x ${fmt(s.x)}  y ${fmt(s.y)}  z ${fmt(s.z)} m/s²`],
      ['GravitySensor', (s) => `x ${fmt(s.x)}  y ${fmt(s.y)}  z ${fmt(s.z)} m/s²`],
      ['Gyroscope', (s) => `x ${fmt(s.x)}  y ${fmt(s.y)}  z ${fmt(s.z)} rad/s`],
      ['Magnetometer', (s) => `x ${fmt(s.x, 1)}  y ${fmt(s.y, 1)}  z ${fmt(s.z, 1)} µT`],
      ['AbsoluteOrientationSensor', (s) => `quat [${(s.quaternion || []).map((q) => fmt(q, 3)).join(', ')}]`],
      ['AmbientLightSensor', (s) => `${fmt(s.illuminance, 0)} lux`]
    ];
    const rows = {}; const active = [];
    const tbl = h('dl', { class: 'kv' });
    for (const [name] of list) { rows[name] = h('dd', { text: name in window ? 'ready' : 'not available' }); tbl.append(h('dt', { text: name.replace('Sensor', '') }), rows[name]); }
    const start = () => {
      for (const [name, f] of list) {
        if (!(name in window)) continue;
        try {
          const s = new window[name]({ frequency: 30 });
          s.addEventListener('reading', () => { rows[name].textContent = f(s); });
          s.addEventListener('error', (e) => { rows[name].textContent = e.error?.name === 'NotAllowedError' ? 'permission denied' : (e.error?.message || 'error'); });
          s.start(); active.push(s);
        } catch (e) { rows[name].textContent = errText(e); }
      }
    };
    const stop = () => { active.splice(0).forEach((s) => s.stop()); };
    ctx.onClose(stop);
    body.append(row(btn('Start sensors', start, 'primary'), btn('Stop', stop)), tbl);
  }
});

demo({
  id: 'touch', cat: 'Sensors', icon: '✍️', title: 'Multi-touch & pressure',
  desc: 'Draw with up to 10 fingers at once',
  wow: 'Pointer Events report every finger separately, with contact size and pressure, at the screen\'s full touch sampling rate.',
  support: () => ('PointerEvent' in window ? 'ok' : 'no'),
  build(body) {
    const cv = h('canvas', { width: 800, height: 600, style: 'touch-action:none;background:#05030f' });
    const o = out('Draw with several fingers at once.');
    const g = cv.getContext('2d'); const pts = new Map(); let maxT = 0;
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { p: pos(e), hue: (e.pointerId * 67) % 360 }); maxT = Math.max(maxT, pts.size); });
    cv.addEventListener('pointermove', (e) => {
      const s = pts.get(e.pointerId); if (!s) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of evs) {
        const p = pos(ev); g.strokeStyle = `hsl(${s.hue},90%,65%)`; g.lineCap = 'round';
        g.lineWidth = 4 + (ev.pressure || 0.5) * 10 + (ev.width || 0) / 4;
        g.beginPath(); g.moveTo(...s.p); g.lineTo(...p); g.stroke(); s.p = p;
      }
      setOut(o, `Fingers now: ${pts.size} · max: ${maxT} · pressure ${fmt(e.pressure)} · contact ${fmt(e.width, 0)}×${fmt(e.height, 0)} px · ${e.pointerType}`);
    });
    const end = (e) => pts.delete(e.pointerId);
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    body.append(cv, row(btn('Clear', () => g.clearRect(0, 0, cv.width, cv.height))), o);
  }
});

/* ===== CONNECT ===== */
demo({
  id: 'nfc', cat: 'Connect', icon: '📶', title: 'NFC tags',
  desc: 'Read and write NFC stickers and cards',
  wow: 'Web NFC lets a web page read and write NDEF tags with the phone\'s NFC antenna. Tap a sticker, transit card or bank card to see its serial number.',
  support: () => ('NDEFReader' in window ? 'ok' : 'no'),
  build(body, ctx) {
    const o = out('Make sure NFC is on in Android settings.');
    const input = h('input', { type: 'text', value: location.href.split('?')[0], 'aria-label': 'Text or URL to write' });
    let ac;
    const scan = async () => {
      try {
        ac?.abort(); ac = new AbortController();
        const r = new NDEFReader(); await r.scan({ signal: ac.signal });
        setOut(o, '📡 Scanning… hold a tag to the back of the phone.');
        r.onreadingerror = () => setOut(o, 'Tag found but could not be read (not NDEF-formatted?).');
        r.onreading = ({ serialNumber, message }) => {
          navigator.vibrate?.(80);
          const lines = [`Serial: ${serialNumber || 'n/a'}`, `Records: ${message.records.length}`];
          for (const rec of message.records) {
            let val = '';
            try { val = rec.recordType === 'text' || rec.recordType === 'url' ? new TextDecoder(rec.encoding || 'utf-8').decode(rec.data) : `${rec.data?.byteLength ?? 0} bytes`; } catch { val = '(binary)'; }
            lines.push(`• ${rec.recordType}${rec.mediaType ? ` (${rec.mediaType})` : ''}: ${val}`);
          }
          setOut(o, lines.join('\n'));
        };
      } catch (e) { showErr(o, e); }
    };
    const write = async () => {
      try {
        const v = input.value.trim(); const rec = /^https?:\/\//.test(v) ? { recordType: 'url', data: v } : { recordType: 'text', data: v };
        setOut(o, '✍️ Hold a writable tag to the phone…');
        await new NDEFReader().write({ records: [rec] }); setOut(o, '✅ Written to tag!'); navigator.vibrate?.([50, 50, 50]);
      } catch (e) { showErr(o, e); }
    };
    ctx.onClose(() => ac?.abort());
    body.append(row(btn('Scan tags', scan, 'primary')), row(input, btn('Write to tag', write)), o);
  }
});

demo({
  id: 'bluetooth', cat: 'Connect', icon: '🦷', title: 'Bluetooth LE',
  desc: 'Connect to nearby BLE devices and read their data',
  wow: 'Web Bluetooth talks GATT directly to fitness bands, heart-rate straps, smart bulbs and microcontrollers. Here it reads battery level, device info and live heart rate if the device offers them.',
  support: () => ('bluetooth' in navigator ? 'ok' : 'no'),
  build(body, ctx) {
    const o = out(); let dev;
    const connect = async () => {
      try {
        if (!(await navigator.bluetooth.getAvailability?.() ?? true)) throw new Error('Bluetooth adapter is off');
        dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: ['battery_service', 'device_information', 'heart_rate'] });
        setOut(o, `Selected: ${dev.name || '(unnamed)'}\nConnecting…`);
        const gatt = await dev.gatt.connect(); const lines = [`Connected: ${dev.name || dev.id}`];
        const tryRead = async (svc, ch, f) => { try { const v = await (await (await gatt.getPrimaryService(svc)).getCharacteristic(ch)).readValue(); lines.push(f(v)); } catch { /* not offered */ } };
        await tryRead('battery_service', 'battery_level', (v) => `Battery: ${v.getUint8(0)}%`);
        const td = new TextDecoder();
        await tryRead('device_information', 'manufacturer_name_string', (v) => `Maker: ${td.decode(v)}`);
        await tryRead('device_information', 'model_number_string', (v) => `Model: ${td.decode(v)}`);
        try {
          const hr = await (await gatt.getPrimaryService('heart_rate')).getCharacteristic('heart_rate_measurement');
          await hr.startNotifications();
          hr.addEventListener('characteristicvaluechanged', (e) => {
            const v = e.target.value; const bpm = v.getUint8(0) & 1 ? v.getUint16(1, true) : v.getUint8(1);
            setOut(o, lines.join('\n') + `\n❤️ ${bpm} bpm`);
          });
          lines.push('Heart rate: subscribed');
        } catch { /* no HR */ }
        try { lines.push(`Services: ${(await gatt.getPrimaryServices()).map((s) => s.uuid.slice(4, 8)).join(', ')}`); } catch { /* only optionalServices visible */ }
        setOut(o, lines.join('\n'));
      } catch (e) { showErr(o, e); }
    };
    ctx.onClose(() => dev?.gatt?.connected && dev.gatt.disconnect());
    body.append(row(btn('Find devices', connect, 'primary'), btn('Disconnect', () => { dev?.gatt?.disconnect(); setOut(o, 'Disconnected.'); })), o);
  }
});

demo({
  id: 'usb', cat: 'Connect', icon: '🔌', title: 'USB, serial & MIDI',
  desc: 'Talk to devices plugged into the USB-C port',
  wow: 'Plug a microcontroller, MIDI keyboard or other USB device into the phone\'s USB-C port (with an OTG adapter if needed). WebUSB, Web Serial and Web MIDI let the page talk to it directly.',
  support: () => { const n = ['usb' in navigator, 'serial' in navigator, 'requestMIDIAccess' in navigator].filter(Boolean).length; return n === 3 ? 'ok' : n ? 'part' : 'no'; },
  build(body) {
    const o = out(`WebUSB: ${'usb' in navigator ? '✅' : '❌'}   Web Serial: ${'serial' in navigator ? '✅' : '❌'}   Web MIDI: ${'requestMIDIAccess' in navigator ? '✅' : '❌'}`);
    const usb = async () => {
      try {
        const d = await navigator.usb.requestDevice({ filters: [] });
        setOut(o, `USB device:\n${d.manufacturerName || ''} ${d.productName || ''}\nVID:PID ${d.vendorId.toString(16).padStart(4, '0')}:${d.productId.toString(16).padStart(4, '0')}\nUSB ${d.usbVersionMajor}.${d.usbVersionMinor} · class ${d.deviceClass} · ${d.configurations.length} config(s)`);
      } catch (e) { showErr(o, e); }
    };
    const serial = async () => {
      try {
        const port = await navigator.serial.requestPort(); await port.open({ baudRate: 115200 });
        setOut(o, 'Serial port open at 115200 baud. Incoming data:\n');
        const reader = port.readable.pipeThrough(new TextDecoderStream()).getReader();
        for (;;) { const { value, done } = await reader.read(); if (done) break; o.textContent += value; }
      } catch (e) { showErr(o, e); }
    };
    const midi = async () => {
      try {
        const m = await navigator.requestMIDIAccess();
        const ins = [...m.inputs.values()];
        setOut(o, ins.length ? `MIDI inputs: ${ins.map((i) => i.name).join(', ')}\nPlay some notes…` : 'No MIDI devices connected.');
        ins.forEach((i) => { i.onmidimessage = (e) => { const [s, n, v] = e.data; if ((s & 0xf0) === 0x90 && v) o.textContent = `Note ${n} velocity ${v} on ${i.name}`; }; });
      } catch (e) { showErr(o, e); }
    };
    body.append(row(
      'usb' in navigator ? btn('WebUSB', usb, 'primary') : null,
      'serial' in navigator ? btn('Web Serial', serial) : null,
      'requestMIDIAccess' in navigator ? btn('Web MIDI', midi) : null), o);
  }
});

demo({
  id: 'gamepad', cat: 'Connect', icon: '🎮', title: 'Game controllers',
  desc: 'Bluetooth or USB gamepads, with rumble',
  wow: 'Pair an Xbox, PlayStation or other controller with the phone and the Gamepad API reads every stick and button, and can even trigger rumble.',
  support: () => ('getGamepads' in navigator ? 'ok' : 'no'),
  build(body, ctx) {
    const o = out('Connect a controller and press any button.'); let raf;
    const loop = () => {
      const pads = [...navigator.getGamepads()].filter(Boolean);
      if (pads.length) setOut(o, pads.map((p) => `${p.id}\nAxes: ${p.axes.map((a) => fmt(a)).join(' ')}\nPressed: ${p.buttons.map((b, i) => (b.pressed ? i : null)).filter((x) => x != null).join(', ') || 'none'}`).join('\n\n'));
      raf = requestAnimationFrame(loop);
    };
    loop(); ctx.onClose(() => cancelAnimationFrame(raf));
    body.append(row(btn('Rumble', () => {
      const p = [...navigator.getGamepads()].find(Boolean);
      if (!p?.vibrationActuator) return toast('No controller with rumble found');
      p.vibrationActuator.playEffect('dual-rumble', { duration: 600, strongMagnitude: 1, weakMagnitude: 0.6 });
    })), o);
  }
});

/* ===== SYSTEM ===== */
demo({
  id: 'device', cat: 'System', icon: '📱', title: 'Device fingerprint',
  desc: 'Model, CPU cores, RAM, screen and refresh rate',
  wow: 'With User-Agent Client Hints, the page can ask for the exact phone model and Android version. Combined with screen metrics and a refresh-rate probe, it knows quite a lot about your hardware.',
  support: () => ('userAgentData' in navigator ? 'ok' : 'part'),
  async build(body) {
    const box = h('div'); body.append(box);
    const info = {
      Screen: `${screen.width}×${screen.height} CSS px @ ${devicePixelRatio}x = ${Math.round(screen.width * devicePixelRatio)}×${Math.round(screen.height * devicePixelRatio)} px`,
      Viewport: `${innerWidth}×${innerHeight}`, 'CPU cores': navigator.hardwareConcurrency ?? '–', 'RAM (rounded)': navigator.deviceMemory ? `${navigator.deviceMemory} GB+` : '–',
      'Touch points': navigator.maxTouchPoints, Language: navigator.language, 'Time zone': Intl.DateTimeFormat().resolvedOptions().timeZone,
      'Dark mode': matchMedia('(prefers-color-scheme: dark)').matches, 'HDR display': matchMedia('(dynamic-range: high)').matches, 'Wide gamut (P3)': matchMedia('(color-gamut: p3)').matches
    };
    try {
      const hi = await navigator.userAgentData.getHighEntropyValues(['model', 'platformVersion', 'architecture', 'fullVersionList']);
      Object.assign(info, { Model: hi.model || '–', Platform: `${hi.platform} ${hi.platformVersion}`, Browser: hi.fullVersionList?.filter((b) => !/Not/.test(b.brand)).map((b) => `${b.brand} ${b.version}`).join(', ') });
    } catch { info['User agent'] = navigator.userAgent; }
    box.replaceChildren(kv(info));
    let n = 0; const t0 = performance.now();
    const tick = () => { if (++n < 120) requestAnimationFrame(tick); else { info['Refresh rate'] = `~${Math.round(120 / ((performance.now() - t0) / 1000))} Hz`; box.replaceChildren(kv(info)); } };
    requestAnimationFrame(tick);
  }
});

demo({
  id: 'battery', cat: 'System', icon: '🔋', title: 'Battery',
  desc: 'Charge level and charging state, live',
  wow: 'The Battery Status API reports level and whether you\'re plugged in, with events as it changes. Plug in your charger and watch.',
  support: () => ('getBattery' in navigator ? 'ok' : 'no'),
  async build(body, ctx) {
    const o = out();
    try {
      const b = await navigator.getBattery();
      const show = () => setOut(o, `${b.charging ? '⚡ Charging' : '🔋 On battery'} · ${Math.round(b.level * 100)}%\n` +
        (b.charging && b.chargingTime !== Infinity ? `Full in ~${Math.round(b.chargingTime / 60)} min` : '') + (!b.charging && b.dischargingTime !== Infinity ? `~${Math.round(b.dischargingTime / 60)} min left` : ''));
      const evs = ['chargingchange', 'levelchange', 'chargingtimechange', 'dischargingtimechange'];
      evs.forEach((e) => b.addEventListener(e, show)); ctx.onClose(() => evs.forEach((e) => b.removeEventListener(e, show)));
      show();
    } catch (e) { showErr(o, e); }
    body.append(o);
  }
});

demo({
  id: 'network', cat: 'System', icon: '🌐', title: 'Network & offline',
  desc: 'Connection type, speed estimate and offline mode',
  wow: 'The service worker caches the whole app, so it opens in airplane mode. Background Sync queues work while offline and runs it when the connection returns, even if the app was closed.',
  support: () => ('connection' in navigator ? 'ok' : 'part'),
  build(body, ctx) {
    const o = out(); const s = h('div');
    const show = () => {
      const c = navigator.connection || {};
      s.replaceChildren(kv({ Online: navigator.onLine ? '✅ yes' : '❌ offline', 'Effective type': c.effectiveType || '–', 'Downlink est.': c.downlink != null ? `${c.downlink} Mbps` : '–', RTT: c.rtt != null ? `${c.rtt} ms` : '–', 'Data saver': c.saveData ? 'on' : 'off', 'Service worker': navigator.serviceWorker?.controller ? 'controlling page ✅' : 'not yet (reload once)' }));
    };
    const evs = [['online', window], ['offline', window], ['change', navigator.connection]];
    evs.forEach(([e, t]) => t?.addEventListener(e, show)); ctx.onClose(() => evs.forEach(([e, t]) => t?.removeEventListener(e, show)));
    show();
    const sync = async () => {
      try {
        const reg = await navigator.serviceWorker.ready;
        if (!reg.sync) throw Object.assign(new Error('Background Sync not supported'), { name: 'NotSupportedError' });
        await Notification.requestPermission();
        await reg.sync.register('demo-sync');
        setOut(o, navigator.onLine ? 'Sync registered. You\'re online, so it fires almost immediately (watch for a notification). Try again in airplane mode, close the app, then turn the network back on.' : 'Sync queued. Turn the network back on and a notification will appear, even if the app is closed.');
      } catch (e) { showErr(o, e); }
    };
    const periodic = async () => {
      try {
        const reg = await navigator.serviceWorker.ready;
        if (!reg.periodicSync) throw Object.assign(new Error('Periodic Background Sync not supported'), { name: 'NotSupportedError' });
        const st = await navigator.permissions.query({ name: 'periodic-background-sync' });
        if (st.state !== 'granted') throw Object.assign(new Error('Install the app first; Chrome only grants periodic sync to installed apps.'), { name: 'Error' });
        await reg.periodicSync.register('demo-periodic', { minInterval: 12 * 60 * 60 * 1000 });
        setOut(o, 'Periodic sync registered (about every 12 h, decided by Android).');
      } catch (e) { showErr(o, e); }
    };
    body.append(s, row(btn('Background Sync', sync, 'primary'), btn('Periodic sync', periodic)), o);
  }
});

demo({
  id: 'wakelock', cat: 'System', icon: '☀️', title: 'Keep screen awake',
  desc: 'Stop the display from sleeping',
  wow: 'The Screen Wake Lock API is what recipe and navigation apps use to keep the screen on. It\'s released automatically when you switch away.',
  support: () => ('wakeLock' in navigator ? 'ok' : 'no'),
  build(body, ctx) {
    const o = out('Screen may sleep normally.'); let lock = null, want = false;
    const acquire = async () => {
      try {
        lock = await navigator.wakeLock.request('screen'); want = true;
        lock.addEventListener('release', () => { setOut(o, want ? 'Released (app hidden). It will re-lock when you come back.' : 'Released. Screen may sleep normally.'); b.textContent = 'Keep awake'; });
        setOut(o, '☀️ Wake lock active. The screen will stay on.'); b.textContent = 'Release';
      } catch (e) { showErr(o, e); }
    };
    const toggle = () => { if (lock && !lock.released) { want = false; lock.release(); } else acquire(); };
    const vis = () => { if (want && document.visibilityState === 'visible' && (!lock || lock.released)) acquire(); };
    document.addEventListener('visibilitychange', vis); ctx.onClose(() => document.removeEventListener('visibilitychange', vis));
    const b = btn('Keep awake', toggle, 'primary');
    body.append(row(b), o);
  }
});

demo({
  id: 'passkey', cat: 'System', icon: '🔐', title: 'Fingerprint / passkey',
  desc: 'Biometric authentication with WebAuthn',
  wow: 'WebAuthn uses the phone\'s fingerprint sensor or screen lock to create a passkey bound to this site. The private key never leaves the phone\'s secure hardware. (Demo only: nothing is sent to a server.)',
  support: () => ('PublicKeyCredential' in window ? 'ok' : 'no'),
  build(body) {
    const o = out('Creates a demo passkey in your Google Password Manager. You can delete it there later.');
    const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
    const create = async () => {
      try {
        if (!(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())) throw Object.assign(new Error('No fingerprint/screen lock authenticator'), { name: 'NotSupportedError' });
        const cred = await navigator.credentials.create({ publicKey: {
          challenge: rnd(32), rp: { name: 'Web Superpowers demo' },
          user: { id: rnd(16), name: 'demo@web-superpowers', displayName: 'Web Superpowers demo' },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' }, timeout: 60000
        } });
        try { localStorage.setItem('passkeyId', cred.id); } catch { /* storage unavailable */ }
        setOut(o, `✅ Passkey created, verified with your biometrics.\nCredential ID: ${cred.id.slice(0, 32)}…`);
      } catch (e) { showErr(o, e); }
    };
    const verify = async () => {
      try {
        const a = await navigator.credentials.get({ publicKey: { challenge: rnd(32), userVerification: 'required', timeout: 60000 } });
        setOut(o, `✅ Verified it's you (credential ${a.id.slice(0, 16)}…). The signature was made inside the phone's secure hardware.`);
      } catch (e) { showErr(o, e); }
    };
    body.append(row(btn('Create passkey', create, 'primary'), btn('Verify with fingerprint', verify)), o);
  }
});

demo({
  id: 'files', cat: 'System', icon: '📁', title: 'Files & private storage',
  desc: 'Open, save and keep files on the device',
  wow: 'Pages can open files from your phone (including straight from the camera), save files back, and keep a private sandboxed file system (OPFS) that persists between launches.',
  support: () => (navigator.storage?.getDirectory ? 'ok' : 'part'),
  build(body) {
    const o = out(); const prev = h('div', { class: 'files' });
    const input = h('input', { type: 'file', multiple: true, hidden: true });
    input.addEventListener('change', () => {
      const fs = [...input.files]; prev.replaceChildren();
      setOut(o, fs.map((f) => `${f.name} · ${f.type || '?'} · ${(f.size / 1024).toFixed(1)} KB · modified ${new Date(f.lastModified).toLocaleString()}`).join('\n'));
      fs.filter((f) => f.type.startsWith('image/')).slice(0, 3).forEach((f) => prev.append(h('img', { class: 'preview', src: URL.createObjectURL(f), alt: f.name, style: 'margin-top:8px' })));
    });
    const save = async () => {
      const text = `Saved by Web Superpowers at ${new Date().toLocaleString()}\n`;
      try {
        if ('showSaveFilePicker' in window) {
          const hdl = await showSaveFilePicker({ suggestedName: 'superpowers.txt', types: [{ description: 'Text', accept: { 'text/plain': ['.txt'] } }] });
          const w = await hdl.createWritable(); await w.write(text); await w.close(); setOut(o, `Saved ${hdl.name}`);
        } else {
          h('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/plain' })), download: 'superpowers.txt' }).click();
          setOut(o, 'Downloaded superpowers.txt');
        }
      } catch (e) { if (e.name !== 'AbortError') showErr(o, e); }
    };
    const opfs = async () => {
      try {
        const root = await navigator.storage.getDirectory();
        const fh = await root.getFileHandle('launches.txt', { create: true });
        const n = (parseInt(await (await fh.getFile()).text(), 10) || 0) + 1;
        const w = await fh.createWritable(); await w.write(String(n)); await w.close();
        const est = await navigator.storage.estimate(); const persisted = await navigator.storage.persisted?.();
        setOut(o, `Private file counter: ${n} (close the app and tap again; it persists)\nStorage used: ${(est.usage / 1e6).toFixed(2)} MB of ${(est.quota / 1e9).toFixed(1)} GB quota\nPersistent storage: ${persisted ? 'yes' : 'no'}`);
      } catch (e) { showErr(o, e); }
    };
    const persist = async () => { try { setOut(o, (await navigator.storage.persist()) ? '✅ Storage marked persistent: Android won\'t evict it under pressure.' : 'Persistence not granted (installing the app usually grants it).'); } catch (e) { showErr(o, e); } };
    body.append(row(btn('Open files', () => input.click(), 'primary'), btn('Save a file', save), btn('Private storage', opfs), btn('Persist', persist)), input, o, prev);
  }
});

demo({
  id: 'clipboard', cat: 'System', icon: '📋', title: 'Clipboard',
  desc: 'Copy and paste text and images',
  wow: 'The async Clipboard API reads and writes the system clipboard, including images, after asking permission.',
  support: () => (navigator.clipboard?.write ? 'ok' : navigator.clipboard ? 'part' : 'no'),
  build(body) {
    const o = out();
    body.append(row(
      btn('Copy text', async () => { try { await navigator.clipboard.writeText(`Copied by Web Superpowers at ${new Date().toLocaleTimeString()}`); setOut(o, 'Copied! Paste it anywhere.'); } catch (e) { showErr(o, e); } }, 'primary'),
      btn('Copy image', async () => { try { const b = await (await fetch(makeBanner())).blob(); await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]); setOut(o, 'Image copied! Paste it into a chat app.'); } catch (e) { showErr(o, e); } }),
      btn('Paste', async () => { try { setOut(o, `Clipboard says:\n${await navigator.clipboard.readText()}`); } catch (e) { showErr(o, e); } })), o);
  }
});

demo({
  id: 'gpu', cat: 'System', icon: '⚡', title: 'WebGPU',
  desc: 'Direct access to the phone\'s GPU',
  wow: 'WebGPU is a modern low-level GPU API (like Vulkan) in the browser. This shader renders every pixel on the GPU in real time; the same API runs ML models on-device.',
  support: () => ('gpu' in navigator ? 'ok' : 'WebGL2RenderingContext' in window ? 'part' : 'no'),
  build(body, ctx) {
    const cv = h('canvas', { width: 720, height: 480, style: 'touch-action:none' }); const o = out(); let raf, run = false;
    const start = async () => {
      if (run) return;
      try {
        if (!navigator.gpu) throw Object.assign(new Error('WebGPU not available here'), { name: 'NotSupportedError' });
        const adapter = await navigator.gpu.requestAdapter(); if (!adapter) throw new Error('No GPU adapter');
        const dev = await adapter.requestDevice(); const ai = adapter.info || {};
        const g = cv.getContext('webgpu'); const fmtx = navigator.gpu.getPreferredCanvasFormat();
        g.configure({ device: dev, format: fmtx, alphaMode: 'opaque' });
        const ubuf = dev.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
        const mod = dev.createShaderModule({ code: `
          struct U { t: f32, w: f32, h: f32, p: f32 };
          @group(0) @binding(0) var<uniform> u: U;
          @vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
            var p = array<vec2f,3>(vec2f(-1,-3), vec2f(-1,1), vec2f(3,1)); return vec4f(p[i], 0, 1); }
          @fragment fn fs(@builtin(position) pos: vec4f) -> @location(0) vec4f {
            var uv = (pos.xy - 0.5*vec2f(u.w,u.h)) / u.h; var c = vec3f(0);
            var z = uv * 1.6; let k = vec2f(0.7885*cos(u.t*0.3), 0.7885*sin(u.t*0.3)); var n = 0.0;
            for (var i = 0; i < 96; i++) { z = vec2f(z.x*z.x - z.y*z.y, 2.0*z.x*z.y) + k; if (dot(z,z) > 16.0) { break; } n += 1.0; }
            let f = n / 96.0; c = 0.5 + 0.5*cos(6.28*(f*1.4 + vec3f(0.0,0.33,0.67) + u.t*0.05));
            return vec4f(c * sqrt(f), 1); }` });
        const pipe = dev.createRenderPipeline({ layout: 'auto', vertex: { module: mod, entryPoint: 'vs' }, fragment: { module: mod, entryPoint: 'fs', targets: [{ format: fmtx }] }, primitive: { topology: 'triangle-list' } });
        const bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubuf } }] });
        run = true; const t0 = performance.now(); let frames = 0, last = t0;
        const frame = () => {
          if (!run) return;
          const t = (performance.now() - t0) / 1000;
          dev.queue.writeBuffer(ubuf, 0, new Float32Array([t, cv.width, cv.height, 0]));
          const enc = dev.createCommandEncoder();
          const pass = enc.beginRenderPass({ colorAttachments: [{ view: g.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] });
          pass.setPipeline(pipe); pass.setBindGroup(0, bg); pass.draw(3); pass.end(); dev.queue.submit([enc.finish()]);
          if (++frames % 30 === 0) { const now = performance.now(); setOut(o, `GPU: ${[ai.vendor, ai.architecture, ai.description].filter(Boolean).join(' · ') || 'unknown'}\n${fmt(30000 / (now - last), 0)} fps · ${cv.width * cv.height * 96 / 1e6 | 0}M iterations/frame`); last = now; }
          raf = requestAnimationFrame(frame);
        };
        frame();
      } catch (e) {
        showErr(o, e);
        const gl = h('canvas').getContext('webgl2'); const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
        if (gl) o.textContent += `\nWebGL2 is available${dbg ? `: ${gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)}` : ''}`;
      }
    };
    ctx.onClose(() => { run = false; cancelAnimationFrame(raf); });
    body.append(row(btn('Run shader', start, 'primary'), btn('Stop', () => { run = false; })), cv, o);
  }
});

/* ---------- render ---------- */
const grid = $('#grid'); let cat = 'All';
const status = {};
function render() {
  grid.replaceChildren();
  let supported = 0;
  for (const d of demos) {
    let s = 'no'; try { s = d.support(); } catch { /* treat as unsupported */ }
    status[d.id] = s; if (s !== 'no') supported++;
    const pill = { ok: ['ok', 'Supported'], part: ['part', 'Partial'], no: ['no', 'Not here'] }[s];
    const card = h('details', { class: 'card' + (s === 'no' ? ' unsupported' : ''), id: d.id, 'data-cat': d.cat, 'data-q': `${d.title} ${d.desc} ${d.cat}`.toLowerCase() },
      h('summary', {}, h('div', { class: 'ico', 'aria-hidden': 'true', text: d.icon }),
        h('div', { class: 'meta' }, h('h2', { text: d.title }), h('p', { text: d.desc })),
        h('span', { class: `pill ${pill[0]}`, text: pill[1] })),
      h('div', { class: 'body' }, h('p', { class: 'wow', text: d.wow })));
    let cleanups = [], built = false;
    card.addEventListener('toggle', async () => {
      if (card.open && !built) {
        built = true;
        const body = h('div'); card.lastChild.append(body);
        if (s === 'no') body.append(h('p', { class: 'err', text: 'This API isn\'t available in this browser. Open the app in Chrome on Android to try it.' }));
        try { await d.build(body, { onClose: (f) => cleanups.push(f) }); } catch (e) { body.append(h('div', { class: 'out err', text: errText(e) })); }
      } else if (!card.open && built) {
        cleanups.forEach((f) => { try { f(); } catch { /* ignore */ } }); cleanups = [];
        card.lastChild.lastChild.remove(); built = false;
      }
    });
    grid.append(card);
  }
  $('#statSupported').textContent = supported; $('#statTotal').textContent = demos.length;
  applyFilter();
}
function applyFilter() {
  const q = $('#search').value.trim().toLowerCase();
  for (const c of grid.children) c.hidden = !((cat === 'All' || c.dataset.cat === cat) && (!q || c.dataset.q.includes(q)));
}
const filters = $('#filters');
for (const c of CATS) {
  filters.append(h('button', { class: 'chip', role: 'tab', 'aria-selected': c === cat ? 'true' : 'false', text: c, onclick: (e) => {
    cat = c; [...filters.children].forEach((b) => b.setAttribute('aria-selected', b === e.currentTarget ? 'true' : 'false')); applyFilter();
  } }));
}
$('#search').addEventListener('input', applyFilter);

function updateStats() {
  $('#statMode').textContent = standalone() ? 'App' : 'Browser';
  $('#statNet').textContent = navigator.onLine ? (navigator.connection?.effectiveType || 'online') : 'offline';
}
addEventListener('online', updateStats); addEventListener('offline', updateStats);
navigator.connection?.addEventListener('change', updateStats);

function openFromUrl(url = location.href) {
  const id = new URL(url).searchParams.get('open') || location.hash.slice(1);
  const el = id && document.getElementById(id);
  if (el) { el.open = true; setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }
}

/* ---------- install + service worker ---------- */
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; $('#installBtn').hidden = false; });
$('#installBtn').addEventListener('click', async () => {
  if (!deferredInstall) return; deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; $('#installBtn').hidden = true;
});
addEventListener('appinstalled', () => { toast('Installed! Find it on your home screen.'); $('#installBtn').hidden = true; });
matchMedia('(display-mode: standalone)').addEventListener('change', () => { updateStats(); render(); });

if ('launchQueue' in window) launchQueue.setConsumer((p) => { if (p.targetURL) openFromUrl(p.targetURL); });

if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    $('#swStatus').textContent = 'Offline ready: service worker installed.';
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw?.addEventListener('statechange', () => { if (nw.state === 'activated' && hadController) toast('App updated. Reload for the latest version.'); });
    });
  }).catch((e) => { $('#swStatus').textContent = `Service worker failed: ${e.message}`; });
}

render(); updateStats(); openFromUrl();
