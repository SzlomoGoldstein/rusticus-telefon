// Strona aplikacji Rusticus na telefonie: instalacja, włączenie powiadomień, kod parowania dla komputera, historia.
const $ = (id) => document.getElementById(id);

// klucz publiczny komputera (VAPID) przychodzi w adresie z kodu QR: …/#k=<klucz>; zapamiętujemy go
const fromHash = new URLSearchParams(location.hash.slice(1)).get('k');
if (fromHash) {
  localStorage.setItem('vapid', fromHash);
  history.replaceState(null, '', location.pathname);
}
const vapid = localStorage.getItem('vapid');

const b64ToBytes = (s) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
const toB64Url = (str) => btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function pairingCode(sub) {
  const j = sub.toJSON();
  return toB64Url(JSON.stringify({ endpoint: j.endpoint, keys: j.keys }));
}

const DAYS = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
$('date').textContent = new Date().toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });

function when(ms) {
  const d = new Date(ms);
  const time = d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
  const day0 = new Date().setHours(0, 0, 0, 0);
  const diff = Math.round((day0 - new Date(ms).setHours(0, 0, 0, 0)) / 86400000);
  if (diff === 0) return `dziś ${time}`;
  if (diff === 1) return `wczoraj ${time}`;
  if (diff < 7) return `${DAYS[d.getDay()]} ${time}`;
  return `${d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' })}, ${time}`;
}

async function renderList() {
  let items = [];
  try {
    items = await allMessages();
  } catch {
    /* brak bazy */
  }
  const list = $('list');
  list.replaceChildren();
  $('empty').hidden = items.length > 0;
  const fresh = Date.now() - 6 * 3600 * 1000;
  for (const m of items) {
    const li = document.createElement('li');
    li.className = 'item' + (m.at > fresh ? ' fresh' : '');
    const head = document.createElement('div');
    head.className = 'item-head';
    const t = document.createElement('span');
    t.className = 'item-title';
    t.textContent = m.t;
    const time = document.createElement('span');
    time.className = 'item-time';
    time.textContent = when(m.at);
    head.append(t, time);
    li.append(head);
    if (m.b) {
      const b = document.createElement('p');
      b.className = 'item-body';
      b.textContent = m.b;
      li.append(b);
    }
    list.append(li);
  }
}

function showCode(code) {
  $('code').value = code;
  $('pair').hidden = false;
  $('show-code').hidden = true;
}

async function refresh() {
  const standalone = matchMedia('(display-mode: standalone)').matches;
  $('install').hidden = standalone;
  $('nokey').hidden = Boolean(vapid);
  if (!vapid || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    $('enable').hidden = true;
    if (vapid && !('PushManager' in window)) {
      $('enable').hidden = false;
      $('enable-btn').hidden = true;
      $('enable-error').hidden = false;
      $('enable-error').textContent = 'Ta przeglądarka nie obsługuje powiadomień push. Otwórz stronę w Chrome.';
    }
    return;
  }
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  $('enable').hidden = Boolean(sub) && Notification.permission === 'granted';
  $('show-code').hidden = !sub || !$('pair').hidden;
}

$('enable-btn').addEventListener('click', async () => {
  $('enable-error').hidden = true;
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Bez zgody na powiadomienia Rusticus nie może pisać. Włącz je w ustawieniach aplikacji.');
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(vapid) });
    showCode(pairingCode(sub));
    refresh();
  } catch (e) {
    $('enable-error').textContent = e.message || String(e);
    $('enable-error').hidden = false;
  }
});

$('share').addEventListener('click', async () => {
  const text = $('code').value;
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Kod parowania Rusticusa', text });
      return;
    } catch {
      /* anulowane — zostaje kopiowanie */
    }
  }
  $('copy').click();
});
$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('code').value);
  } catch {
    $('code').select();
    document.execCommand('copy');
  }
  $('copied').hidden = false;
});
$('pair-done').addEventListener('click', () => {
  $('pair').hidden = true;
  refresh();
});
$('show-code').addEventListener('click', async () => {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (sub) showCode(pairingCode(sub));
});

let installEvent = null;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvent = e;
  $('install-btn').hidden = false;
  $('install-hint').hidden = true;
});
$('install-btn').addEventListener('click', async () => {
  if (!installEvent) return;
  installEvent.prompt();
  await installEvent.userChoice;
  installEvent = null;
  refresh();
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js');
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.type === 'nowe') renderList();
  });
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) renderList();
});
renderList();
refresh();
