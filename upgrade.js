// Their Little One: upgrade. Load AFTER the main script in index.html.
(() => {
const font = document.createElement('link');
font.rel = 'stylesheet';
font.href = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&display=swap';
const css = document.createElement('style');
css.textContent = `
:root{--cream:#fbf4f2;--blush:#f4dcdc;--yellow:#ece2f4;--pink:#e9b3ba;--pink-d:#8e2f4f;--blue:#cdc9ee;--blue-d:#6a5aa8;--ink:#4a1f31;--muted:#83636f;--card:#fffaf9;--line:#ead3d1}
body{background:radial-gradient(800px 500px at 0 0,#f4dcdc,transparent 60%),radial-gradient(800px 500px at 100% 10%,#e6dcf3,transparent 60%),var(--cream);background-attachment:fixed}
h1,h2,h3,.brand,.big,.banner,.cd b,.linkcard b{font-family:'Cormorant Garamond',Georgia,serif!important}
.top{background:rgba(251,244,242,.9)}
.hero{max-width:640px;margin:0 auto;padding:40px 22px 26px;border-radius:320px 320px 28px 28px;background:linear-gradient(#fffaf9,#f7e3e1);border:1px solid #b76e79;outline:1px solid #d9a9a5;outline-offset:7px}
.hero h1{color:var(--pink-d)}
.hero-art path[fill="#fff0b3"]{fill:#eac3bb;stroke:#b76e79}
.seal circle:first-child{fill:#ece2f4}
h2{color:var(--pink-d)}
.card{border-radius:30px;box-shadow:0 14px 34px -22px #8e2f4f66}
.btn{background:var(--pink-d)}
.btn.soft{background:var(--yellow);color:var(--ink)}.btn.pink{background:var(--pink);color:var(--ink)}.btn.ghost{background:transparent;color:var(--ink)}
.overlay.boy{background:linear-gradient(160deg,#eeeafb,#cdc9ee)}.overlay.girl{background:linear-gradient(160deg,#fbeaea,#e9b3ba)}
.chip{display:inline-flex;align-items:center;gap:6px;margin:4px;padding:5px 12px;border-radius:99px;font-weight:700;font-size:.88rem}
.chip button{border:0;background:none;cursor:pointer;font-size:1.1rem;color:var(--ink)}
.album{columns:3 220px;column-gap:16px}
.album figure{break-inside:avoid;margin:0 0 16px;background:#fff;padding:9px;border:1px solid #d9a9a5;border-radius:18px}
.album img{width:100%;display:block;border-radius:12px}`;
document.head.append(font, css);

S.votes = []; S.photos = []; S.mine = []; S.vname = '';
const manager = () => !!S.role;
const canDel = x => manager() || (x.user_id === S.uid && !S.revealed);
const delBtn = (table, id, path = '', bucket = '', key = 'id') =>
  `<button class="btn ghost sm" data-act="del" data-table="${table}" data-id="${esc(id)}" data-key="${key}" data-path="${esc(path || '')}" data-bucket="${bucket}">Delete</button>`;

/* ---------- named votes ---------- */
loadTally = async () => {
  const { data } = await sb.from('votes').select('user_id,name,choice').order('created_at');
  if (!data) return;
  S.votes = data;
  S.tally = { boy: data.filter(v => v.choice === 'boy').length, girl: data.filter(v => v.choice === 'girl').length };
  const me = data.find(v => v.user_id === S.uid);
  S.myVote = me ? me.choice : null;
};
loadMyVote = async () => {};
const baseVote = renderVote;
renderVote = () => {
  const el = $('#vote'); if (!el) return;
  const typing = document.activeElement && document.activeElement.id === 'voteName';
  baseVote();
  const open = S.settings.voting_open && !S.revealed;
  if (open && !S.myVote) {
    el.insertAdjacentHTML('afterbegin', `<input type="text" id="voteName" maxlength="60" placeholder="Type your name, then pick a team" value="${esc(S.vname)}">`);
    if (typing) { const i = $('#voteName'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  }
  el.insertAdjacentHTML('beforeend', '<div style="margin-top:12px">' + S.votes.map(v =>
    `<span class="chip ${v.choice === 'boy' ? 't-boy' : 't-girl'}">${esc(v.name)}: ${cap(v.choice)}${manager() || (open && v.user_id === S.uid)
      ? `<button title="Delete vote" data-act="del" data-table="votes" data-id="${v.user_id}" data-key="user_id">×</button>` : ''}</span>`).join('') + '</div>');
};
document.addEventListener('input', e => { if (e.target.id === 'voteName') S.vname = e.target.value; });
actions.vote = async el => {
  const name = S.vname.trim();
  if (!name) return toast('Please type your name first');
  const { error } = await sb.from('votes').insert({ name, choice: el.dataset.v });
  toast(error ? 'Could not vote. You may have voted already.' : 'Vote counted');
  await loadTally(); renderVote();
};

/* ---------- delete ---------- */
actions.del = async el => {
  if (!confirm('Delete this? It cannot be undone.')) return;
  const { table, id, key, path, bucket } = el.dataset;
  const { data, error } = await sb.from(table).delete().eq(key, id).select();
  if (error || !data.length) return toast('You cannot delete this');
  if (path) await sb.storage.from(bucket).remove([path]);
  toast('Deleted');
  await resync();
  if (manager() && $('#adminBody')) loadAdminTab();
};

/* ---------- each guest's own uploads ---------- */
const MINE = { predictions: ['predictions'], wishes: ['guestbook_entries', 'private_letters'] };
const page = () => location.hash.replace(/^#\/?/, '');
async function loadMine() {
  const tables = MINE[page()] || [];
  const lists = await Promise.all(tables.map(async t =>
    ((await sb.from(t).select('*').eq('user_id', S.uid)).data || []).map(x => ({ ...x, table: t }))));
  if (tables !== (MINE[page()] || tables)) return;
  S.mine = lists.flat();
  renderMine();
}
function renderMine() {
  if (!MINE[page()]) return;
  let el = $('#mine');
  if (!el) { $('#app').insertAdjacentHTML('beforeend', '<div id="mine"></div>'); el = $('#mine'); }
  const list = S.mine.filter(x => MINE[page()].includes(x.table));
  el.innerHTML = list.length ? '<div class="card"><h3>Sent from this device</h3>' + list.map(x => {
    const letter = x.table === 'private_letters';
    const text = x.message || x.body || x.reason || 'Team ' + cap(x.choice);
    return `<div class="item"><b>${esc(x.name)}</b>${letter ? (x.is_public ? ` (public letter, ${x.status})` : ' (private letter)') : ` (${x.status})`}<p>${esc(text.slice(0, 120))}</p>${letter || canDel(x) ? delBtn(x.table, x.id, x.video_path, 'prediction-videos') : ''}</div>`;
  }).join('') + '</div>' : '';
}
function addDeletes(selector, list, table) {
  document.querySelectorAll(selector).forEach((card, i) => {
    const x = list[i];
    if (x && canDel(x) && !card.querySelector('[data-act=del]'))
      card.insertAdjacentHTML('beforeend', `<p>${delBtn(table, x.id, x.video_path, 'prediction-videos')}</p>`);
  });
}
const baseGallery = renderGallery, baseBook = renderGuestbook;
renderGallery = () => { baseGallery(); addDeletes('#gallery .pcard', S.predictions, 'predictions'); };
renderGuestbook = () => { baseBook(); addDeletes('#guestbook .wish', S.guestbook, 'guestbook_entries'); };

/* ---------- photo album ---------- */
NAV.splice(4, 0, ['album', 'Photos']);
views.album = () => '<h2>Photo album</h2><div id="album" class="album"></div>';
const figure = (p, admin) => `<figure><img loading="lazy" src="${esc(photoUrl(p.path))}" alt="${esc(p.caption || 'Family photo')}"><figcaption>${esc(p.caption)}</figcaption>${admin ? delBtn('gallery_photos', p.id, p.path, 'site-photos') : ''}</figure>`;
async function loadPhotos() {
  const { data } = await sb.from('gallery_photos').select('*').order('created_at', { ascending: false });
  if (data) S.photos = data;
}
function renderAlbum() {
  const el = $('#album'); if (!el || !changed(el, S.photos)) return;
  el.innerHTML = S.photos.map(p => figure(p)).join('') || '<p class="muted">Photos are coming soon.</p>';
}
const baseProfiles = loadProfiles;
loadProfiles = async () => { await Promise.all([baseProfiles(), loadPhotos()]); };
const baseLive = renderLive;
renderLive = () => { baseLive(); renderAlbum(); if (S.user) loadMine(); };
const baseResync = resync;
resync = async () => { await baseResync(); renderAlbum(); await loadMine(); };
document.addEventListener('submit', () => setTimeout(loadMine, 2500));

const addTab = list => list.push(['album', 'Photos']);
addTab(TABS.owner); addTab(TABS.parent); TABS.parent.push(['access', 'Access']);
adminHtml.album = () => `<form class="card" data-form="photoForm"><label>Add photos (JPG, PNG or WebP, up to 8 MB each)</label><input type="file" name="photos" multiple required accept="image/jpeg,image/png,image/webp">
  <label>Caption (optional)</label><input type="text" name="caption" maxlength="120"><p><button class="btn" type="submit">Upload</button></p></form>
  <div class="album">${S.photos.map(p => figure(p, true)).join('')}</div>`;
forms.photoForm = async f => {
  const button = f.querySelector('button'); button.disabled = true;
  let failed = 0;
  for (const file of f.elements.photos.files) {
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.type];
    if (!ext || file.size > 8 * 1024 * 1024) { failed++; continue; }
    const path = `album/${crypto.randomUUID()}.${ext}`;
    const up = await sb.storage.from('site-photos').upload(path, file, { contentType: file.type });
    const row = up.error ? up : await sb.from('gallery_photos').insert({ path, caption: f.elements.caption.value.trim() });
    if (row.error) failed++;
  }
  button.disabled = false;
  toast(failed ? failed + ' photo(s) could not be uploaded' : 'Photos added');
  await loadPhotos(); loadAdminTab();
};
const baseSubscribe = subscribe;
subscribe = () => {
  baseSubscribe();
  sb.channel('album').on('postgres_changes', { event: '*', schema: 'public', table: 'gallery_photos' },
    async () => { await loadPhotos(); renderAlbum(); }).subscribe();
};

/* ---------- admin: delete buttons and clearer roles ---------- */
const baseModeration = adminHtml.moderation;
adminHtml.moderation = () => {
  const box = document.createElement('div'); box.innerHTML = baseModeration();
  box.querySelectorAll('[data-s=approved]').forEach(b =>
    b.parentElement.insertAdjacentHTML('beforeend', delBtn(b.dataset.table, b.dataset.id,
      (S.admin.preds.find(p => p.id === b.dataset.id) || {}).video_path, 'prediction-videos')));
  return box.innerHTML;
};
const baseLetters = adminHtml.letters;
adminHtml.letters = () => {
  const box = document.createElement('div'); box.innerHTML = baseLetters();
  box.querySelectorAll('.item').forEach((item, i) => item.insertAdjacentHTML('beforeend', delBtn('private_letters', S.admin.letters[i].id)));
  return box.innerHTML;
};
const baseAccess = adminHtml.access;
adminHtml.access = () => baseAccess().replace('Parent (Mum or Dad)', 'Parent (full access, reveal and letters)');
const baseProfileForms = adminHtml.profiles;
adminHtml.profiles = () => baseProfileForms() + ['dad', 'mum', 'couple'].filter(k => (S.profiles[k] || {}).photo_path)
  .map(k => `<button class="btn ghost sm" data-act="dropPhoto" data-key="${k}">Remove ${k} photo</button> `).join('');
actions.dropPhoto = async el => {
  if (!confirm('Remove this photo?')) return;
  const path = S.profiles[el.dataset.key].photo_path;
  const { error } = await sb.from('parent_profiles').update({ photo_path: null }).eq('key', el.dataset.key);
  if (error) return toast(error.message);
  await sb.storage.from('site-photos').remove([path]);
  await loadProfiles(); loadAdminTab();
};

/* ---------- public or private ---------- */
const pick = def => `<label>Who can see this?</label><div class="radios">${[['public', 'Everyone (after approval)'], ['private', 'Private']].map(([v, l]) =>
  `<label><input type="radio" name="who" value="${v}" ${v === def ? 'checked' : ''}><span class="g">${l}</span></label>`).join('')}</div>`;
const isPublic = f => f.querySelector('[name=who]:checked').value === 'public';
const predView = views.predictions, wishView = views.wishes;
views.predictions = () => predView().replace('<p style="margin-top:16px">', pick('public') + '<p style="margin-top:16px">');
views.wishes = () => wishView()
  .replace('<p><button class="btn" type="submit">Leave a wish', pick('public') + '$&')
  .replace('<p><button class="btn pink"', pick('private') + '$&')
  .replace('Only Mum and Dad can read this. It never appears on the website.', 'Private letters can be read by you, Mum, Dad and the site administrator. Public ones appear here once approved.')
  .replace('Send privately', 'Send letter');

async function send(f, table, row) {
  const { error } = await sb.from(table).insert({ ...row, is_public: isPublic(f) });
  if (error) { toast('Could not send: ' + error.message); return false; }
  toast(isPublic(f) ? 'Sent. It will appear once approved.' : 'Sent privately.');
  f.reset(); loadMine(); return true;
}
forms.wishForm = f => send(f, 'guestbook_entries', { name: f.elements.wname.value.trim(), message: f.elements.message.value.trim() });
forms.letterForm = f => send(f, 'private_letters', { name: f.elements.lname.value.trim(), to_whom: f.elements.to_whom.value, body: f.elements.body.value.trim() });
forms.predForm = async f => {
  const name = f.elements.pname.value.trim(), choice = (f.querySelector('[name=choice]:checked') || {}).value;
  if (!name || !choice) return toast('Please add your name and pick Boy or Girl');
  const button = f.querySelector('button[type=submit]'); button.disabled = true;
  let video_path = null;
  if (S.video) {
    video_path = `${S.uid}/${crypto.randomUUID()}.${S.video.ext}`;
    toast('Uploading your video, please keep this page open');
    const up = await sb.storage.from('prediction-videos').upload(video_path, S.video.blob, { contentType: S.video.type });
    if (up.error) { button.disabled = false; return toast('Video upload failed: ' + up.error.message); }
  }
  if (await send(f, 'predictions', { name, choice, reason: f.elements.reason.value.trim() || null, video_path })) actions.clearVid();
  button.disabled = false;
};

const shared = table => sb.from(table).select('*').eq('status', 'approved').eq('is_public', true).order('created_at', { ascending: false });
loadPredictions = async () => { const { data } = await shared('predictions'); if (data) S.predictions = data; };
loadGuestbook = async () => { const { data } = await shared('guestbook_entries'); if (data) S.guestbook = data; };

S.letters = [];
async function loadLetters() { const { data } = await shared('private_letters'); if (data) S.letters = data; }
function renderLetters() {
  const book = $('#guestbook'); if (!book) return;
  if (!$('#publetters')) book.insertAdjacentHTML('afterend', '<div id="publetters"></div>');
  const el = $('#publetters'); if (!changed(el, S.letters)) return;
  el.innerHTML = S.letters.map(l => `<div class="wish"><b>A letter from ${esc(l.name)}</b><span style="white-space:pre-wrap">${esc(l.body)}</span></div>`).join('');
  addDeletes('#publetters .wish', S.letters, 'private_letters');
}
const profilesAndPhotos = loadProfiles;
loadProfiles = async () => { await Promise.all([profilesAndPhotos(), loadLetters()]); };
const liveBefore = renderLive;
renderLive = () => { liveBefore(); renderLetters(); };
const resyncBefore = resync;
resync = async () => { await resyncBefore(); renderLetters(); };

/* ---------- administrator sees everything sent ---------- */
TABS.owner.push(['letters', 'Letters']);
const lettersBefore = adminHtml.letters;
adminHtml.letters = () => {
  const box = document.createElement('div'); box.innerHTML = lettersBefore();
  box.querySelectorAll('.item').forEach((item, i) => {
    const l = S.admin.letters[i];
    item.insertAdjacentHTML('afterbegin', `<span class="tag st-${l.is_public ? l.status : 'pending'}">${l.is_public ? 'Public, ' + l.status : 'Private'}</span>`);
    if (l.is_public) item.insertAdjacentHTML('beforeend', ['approved', 'rejected'].map(s =>
      `<button class="btn sm soft" data-act="setStatus" data-table="private_letters" data-id="${l.id}" data-s="${s}">${s === 'approved' ? 'Approve' : 'Reject'}</button> `).join(''));
  });
  return box.innerHTML;
};
const moderationBefore = adminHtml.moderation;
adminHtml.moderation = () => {
  const box = document.createElement('div'); box.innerHTML = moderationBefore();
  const all = [...S.admin.preds, ...S.admin.wishes];
  box.querySelectorAll('.item').forEach((item, i) => item.insertAdjacentHTML('afterbegin', `<small class="muted">${all[i].is_public ? 'Public' : 'Private: never shown on the site'}</small>`));
  return box.innerHTML;
};

/* ---------- keep the light colours even if the browser forces dark mode ---------- */
[['color-scheme', 'only light'], ['darkreader-lock', '']].forEach(([name, content]) => {
  const m = document.createElement('meta'); m.name = name; m.content = content; document.head.append(m);
});
css.textContent += `
:root{color-scheme:only light}
#bg{position:fixed;inset:0;z-index:-1;background:center/cover no-repeat;transition:background-image 1.2s}
body.has-bg main{background:#fffaf9d9;border-radius:28px;margin-top:20px;margin-bottom:20px}
body.has-bg footer{background:#fffaf9d9}`;

/* ---------- background pictures: administrator only ---------- */
S.backgrounds = [];
let slide = 0;
const bg = document.createElement('div'); bg.id = 'bg'; document.body.prepend(bg);
function showBackground() {
  const p = S.backgrounds[slide % (S.backgrounds.length || 1)];
  bg.style.backgroundImage = p ? `url("${photoUrl(p.path)}")` : 'none';
  document.body.classList.toggle('has-bg', !!p);
}
setInterval(() => { if (S.backgrounds.length > 1) { slide++; showBackground(); } }, 8000);
async function loadBackgrounds() {
  const { data } = await sb.from('site_backgrounds').select('*').order('created_at');
  if (data) { S.backgrounds = data; showBackground(); }
}
const profilesBeforeBg = loadProfiles;
loadProfiles = async () => { await Promise.all([profilesBeforeBg(), loadBackgrounds()]); };
TABS.owner.push(['bg', 'Background']);
adminHtml.bg = () => `<form class="card" data-form="bgForm"><label>Add background pictures (JPG, PNG or WebP, up to 8 MB each). If you add several, they take turns.</label>
  <input type="file" name="photos" multiple required accept="image/jpeg,image/png,image/webp"><p><button class="btn" type="submit">Upload</button></p></form>
  <div class="album">${S.backgrounds.map(p => `<figure><img src="${esc(photoUrl(p.path))}" alt="Background">${delBtn('site_backgrounds', p.id, p.path, 'site-photos')}</figure>`).join('')}</div>`;
forms.bgForm = async f => {
  const button = f.querySelector('button'); button.disabled = true;
  let failed = 0;
  for (const file of f.elements.photos.files) {
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.type];
    if (!ext || file.size > 8 * 1024 * 1024) { failed++; continue; }
    const path = `bg/${crypto.randomUUID()}.${ext}`;
    const up = await sb.storage.from('site-photos').upload(path, file, { contentType: file.type });
    const row = up.error ? up : await sb.from('site_backgrounds').insert({ path });
    if (row.error) failed++;
  }
  button.disabled = false;
  toast(failed ? failed + ' picture(s) could not be uploaded' : 'Background added');
  await loadBackgrounds(); loadAdminTab();
};
})();
