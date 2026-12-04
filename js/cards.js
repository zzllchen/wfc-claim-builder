/* Flow: the Name cards tab. Scan a card, check it, book a meeting, send a short introduction by WhatsApp or email.
   Contacts stay on this device (IndexedDB "cards-db"), listed per signed-in email. The only thing sent out is the card photo, to Claude to be read
   (through PlanB: the saved key or the company connection). Pure parts work in Node for testing; the screens only run in the browser. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Cards = api;
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';

  /* ---------- reading the card ---------- */
  const FIELDS = ['name', 'company', 'jobTitle', 'phone', 'email'];
  const SYSTEM = `You read a photo of a business name card. A second image, if there is one, is the back of the same card. Give the person's details exactly as printed.
- name: the person's name, in normal capitals even if the card prints it all in capitals (TAN MEI LING becomes Tan Mei Ling). If an English and a Chinese name are both printed, give the English one with the Chinese one after it in brackets.
- company: the company's full name.
- jobTitle: the person's job title.
- phone: one number only: the mobile (H/P, M, WhatsApp) if printed, otherwise the office number. Keep the country code if printed. Never a fax number.
- email: one address, the person's own rather than a general one.
Use an empty string for anything that is not on the card or cannot be read. Never guess. Set isCard to false if the photo is not a name card.`;
  const SCHEMA = {
    type: 'object', additionalProperties: false, required: ['isCard'].concat(FIELDS),
    properties: Object.assign({ isCard: { type: 'boolean' } }, ...FIELDS.map((f) => ({ [f]: { type: 'string' } }))),
  };
  /* Claude's reply -> { isCard, name, company, jobTitle, phone, email } or null */
  function parseReply(reply) {
    const s = ((reply && reply.content) || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
    let o; try { o = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)); } catch (e) { return null; }
    if (!o || typeof o !== 'object') return null;
    const out = { isCard: o.isCard !== false };
    FIELDS.forEach((f) => { out[f] = String(o[f] == null ? '' : o[f]).replace(/\s+/g, ' ').trim().slice(0, 120); });
    return out;
  }

  /* ---------- words, numbers, files ---------- */
  const DEFAULTS = { name: '', title: '', company: 'WFC Systems', intro: 'We provide AI solutions & AMR automation.', place: '' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const fmtDate = (ms) => new Date(ms).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const fmtTime = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  /* phone number as wa.me wants it; local numbers are taken as Malaysian */
  function waNumber(phone) {
    const raw = String(phone == null ? '' : phone).trim().replace(/\(0\)/g, ''), d = raw.replace(/\D/g, '');
    if (d.startsWith('00')) return d.slice(2);
    if (d.startsWith('0')) return '60' + d.slice(1);                                  // also covers cards misprinted "+012..."
    if (!raw.startsWith('+') && /^1[3-9]\d{9}$/.test(d)) return '86' + d;             // China mobile printed without +86
    return d;
  }
  function buildMessage(me, c) {
    const p = Object.assign({}, DEFAULTS, me);
    const who = [p.name && `I'm ${p.name}`, p.title].filter(Boolean).join(', ');
    const appt = c.when && ['We have made an appointment:', `Date: ${fmtDate(c.when)}`, `Time: ${fmtTime(c.when)}`, c.place && `Venue: ${c.place}`].filter(Boolean).join('\n');
    return [`Hi ${c.name || 'there'},`, ['It was great meeting you!', who && `${who} from ${p.company}.`, p.intro].filter(Boolean).join(' '), appt].filter(Boolean).join('\n\n');
  }
  const HOUR = 36e5, DAY = 864e5;
  const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const eventTitle = (c) => `Meeting: ${c.name || 'Contact'}${c.company ? ` (${c.company})` : ''}`;
  const eventNotes = (c) => [c.phone, c.email, c.notes].filter(Boolean).join('\n');
  const gcalUrl = (c) => 'https://calendar.google.com/calendar/render?' + new URLSearchParams({
    action: 'TEMPLATE', text: eventTitle(c), dates: `${stamp(c.when)}/${stamp(c.when + HOUR)}`, details: eventNotes(c), location: c.place || '' });
  const text = (s) => String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');      // the escaping .ics and .vcf share
  function buildIcs(c) {
    const alarm = (before) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text(eventTitle(c))}`, `TRIGGER:${before}`, 'END:VALARM'];
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//WFC Systems//Flow//EN', 'BEGIN:VEVENT', `UID:${c.id}@wfc-flow`, `DTSTAMP:${stamp(Date.now())}`,
      `DTSTART:${stamp(c.when)}`, `DTEND:${stamp(c.when + HOUR)}`, `SUMMARY:${text(eventTitle(c))}`, `LOCATION:${text(c.place)}`, `DESCRIPTION:${text(eventNotes(c))}`,
      ...alarm('-P1D'), ...alarm('-PT1H'), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  }
  function toCsv(list) {
    const cell = (v) => {
      let s = String(v == null ? '' : v);
      if (/^[=@\t\r]|^[+-](?![\d\s])/.test(s)) s = "'" + s;                           // a spreadsheet must not run it as a formula
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = list.map((c) => [c.name, c.jobTitle, c.company, c.phone, c.email, c.when ? `${fmtDate(c.when)} ${fmtTime(c.when)}` : '', c.place, c.done ? 'Met' : '', c.notes]);
    return [['Name', 'Title', 'Company', 'Phone', 'Email', 'Appointment', 'Venue', 'Status', 'Notes']].concat(rows).map((r) => r.map(cell).join(',')).join('\r\n');
  }
  const toVcf = (list) => list.map((c) => ['BEGIN:VCARD', 'VERSION:3.0', `N:;${text(c.name)};;;`, `FN:${text(c.name)}`,
    c.company && `ORG:${text(c.company)}`, c.jobTitle && `TITLE:${text(c.jobTitle)}`, c.phone && `TEL;TYPE=CELL:${text(c.phone)}`,
    c.email && `EMAIL;TYPE=INTERNET:${text(c.email)}`, c.notes && `NOTE:${text(c.notes)}`, 'END:VCARD'].filter(Boolean).join('\r\n')).join('\r\n') + '\r\n';
  /* the same person already saved? matched by email or phone */
  function findDuplicate(list, c) {
    const mail = (c.email || '').trim().toLowerCase(), num = waNumber(c.phone);
    return list.find((o) => o.id !== c.id && ((mail && (o.email || '').trim().toLowerCase() === mail) || (num.length > 7 && waNumber(o.phone) === num)));
  }

  const pure = { SYSTEM, SCHEMA, DEFAULTS, parseReply, esc, waNumber, buildMessage, buildIcs, gcalUrl, toCsv, toVcf, findDuplicate };
  if (!root.document) return pure;

  /* ================= in the browser ================= */
  const doc = root.document;
  const view = doc.getElementById('viewCards');
  const S = { screen: 'home', id: null, draft: null, list: [], owner: null, query: '', job: 0, urls: [] };

  const owner = () => ((root.Auth.get() || {}).email || '');

  /* ---------- kept on this device ---------- */
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((resolve, reject) => {
    const r = root.indexedDB.open('cards-db', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('contacts', { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result); r.onerror = () => { dbp = null; reject(r.error); };
  }));
  const tx = async (mode, fn) => {
    const d = await db();
    return new Promise((resolve, reject) => {
      const t = d.transaction('contacts', mode), req = fn(t.objectStore('contacts'));
      t.oncomplete = () => resolve(req && req.result); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error);
    });
  };
  // this person's contacts; as in My receipts, ones saved without signing in belong to whoever uses this browser
  async function load() {
    const me = owner();
    S.list = ((await tx('readonly', (s) => s.getAll())) || []).filter((c) => (c.owner || '') === me || (!c.owner && me));
  }
  async function save(c) {
    try {
      await tx('readwrite', (s) => s.put(c));
      if (root.navigator.storage && root.navigator.storage.persist) root.navigator.storage.persist().catch(() => {});
      await load(); return true;
    } catch (e) { say('Could not save on this device: ' + ((e && e.message) || e)); return false; }
  }
  const contact = (id) => S.list.find((c) => c.id === id);

  const ME = () => 'cards-me:' + owner();
  function me() {
    let kept = {}; try { kept = JSON.parse(root.localStorage.getItem(ME())) || {}; } catch (e) { /* nothing kept */ }
    return Object.assign({}, DEFAULTS, { name: (root.Auth.get() || {}).name || '' }, kept);
  }

  /* ---------- small helpers ---------- */
  const $ = (s) => view.querySelector(s);
  const on = (s, ev, fn) => view.querySelectorAll(s).forEach((el) => el.addEventListener(ev, fn));
  const formData = (f) => Object.fromEntries(Array.from(new FormData(f)).map(([k, v]) => [k, v.trim()]));
  function say(msg) { const n = $('#cdMsg'); if (n) { n.textContent = msg; n.hidden = !msg; if (msg) n.scrollIntoView({ block: 'nearest' }); } }
  const midnight = (ms) => new Date(ms === undefined ? Date.now() : ms).setHours(0, 0, 0, 0);
  const dayLabel = (ms) => { const d = Math.round((midnight(ms) - midnight()) / DAY); return d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : new Date(ms).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); };
  const until = (ms) => { const m = Math.round((ms - Date.now()) / 6e4); return m <= 1 ? 'now' : m < 60 ? `in ${m} minutes` : `at ${fmtTime(ms)}`; };
  const upcoming = () => S.list.filter((c) => c.when && !c.done && c.when > Date.now() - HOUR).sort((a, b) => a.when - b.when);
  const overdue = () => S.list.filter((c) => c.when && !c.done && c.when <= Date.now() - HOUR).sort((a, b) => b.when - a.when);
  const initials = (n) => (n || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const photoUrl = (blob) => { const u = URL.createObjectURL(blob); S.urls.push(u); return u; };
  function download(name, type, body) {
    const a = doc.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  const field = (label, name, value, attrs, type) => `<label class="f">${label}<input type="${type || 'text'}" name="${name}" value="${esc(value)}" ${attrs || ''}></label>`;
  const msgBox = '<p class="note warn" id="cdMsg" role="status" hidden></p>';
  const back = '<button class="link cd-back" type="button" data-go="home">&lsaquo; All name cards</button>';
  const page = (title, sub, body) => `${back}<section class="card"><h2>${esc(title)}</h2>${sub ? `<p class="muted cd-sub">${esc(sub)}</p>` : ''}${msgBox}${body}</section>`;
  const fileInputs = '<input type="file" id="cdCamera" accept="image/*" capture="environment" hidden><input type="file" id="cdPick" accept="image/*" hidden>';

  function go(screen, id) { S.screen = screen; S.id = id || null; render(); root.scrollTo(0, 0); }
  function render() {
    S.urls.forEach((u) => URL.revokeObjectURL(u)); S.urls = [];
    (screens[S.screen] || screens.home)();
    on('[data-go]', 'click', (e) => { const b = e.currentTarget; if (b.dataset.go === 'home') { S.job++; S.draft = null; } go(b.dataset.go, b.dataset.id); });
  }

  const apptRow = (c) => `<button type="button" class="cd-row" data-go="contact" data-id="${esc(c.id)}"><span class="cd-when">${esc(dayLabel(c.when))}<b>${esc(fmtTime(c.when))}</b></span>
    <span class="cd-who"><b>${esc(c.name || 'No name')}</b><span>${esc([c.company, c.place].filter(Boolean).join(' · '))}</span>${c.sentAt ? '' : '<span class="status warn">Not sent</span>'}</span></button>`;
  const contactRow = (c) => `<button type="button" class="cd-row" data-go="contact" data-id="${esc(c.id)}"><span class="cd-initials" aria-hidden="true">${esc(initials(c.name))}</span>
    <span class="cd-who"><b>${esc(c.name || 'No name')}</b><span>${esc(c.company || c.phone || c.email)}</span></span>${c.done ? '<span class="status ok">Met</span>' : c.when ? `<span class="status">${esc(dayLabel(c.when))}</span>` : ''}</button>`;

  const screens = {
    home() {
      const up = upcoming(), late = overdue(), p = me();
      view.innerHTML = `<section class="card" id="cdAdd">
          <h2>Add a name card</h2>
          ${p.name && p.title ? '' : '<p class="note ok">Add your name and job title so they appear in your messages. <button class="link" type="button" data-go="me">Set up</button></p>'}
          ${msgBox}
          <div class="cd-actions"><button class="primary" type="button" id="cdTake">Take photo</button><button class="ghost" type="button" id="cdChoose">Choose a photo</button><button class="link" type="button" id="cdType">Type it in</button></div>
          <p class="hint">The photo is sent to Claude to be read. Contacts are saved only on this device.<span class="cd-desk"> You can also drop a photo here or press Ctrl + V.</span></p>
          ${fileInputs}
        </section>
        ${up.length || late.length ? `<section class="card"><h2>Appointments</h2>${up.length ? `<div class="cd-list">${up.map(apptRow).join('')}</div>` : '<p class="muted">Nothing coming up.</p>'}
          ${late.length ? `<h3 class="cd-h3">Past, needs follow-up</h3><div class="cd-list">${late.map(apptRow).join('')}</div>` : ''}</section>` : ''}
        <section class="card"><h2>Contacts${S.list.length ? ` (${S.list.length})` : ''}</h2>
          ${S.list.length ? `<input type="search" id="cdSearch" placeholder="Search name, company, phone" aria-label="Search contacts" value="${esc(S.query)}"><div class="cd-list" id="cdContacts"></div>
          <div class="cd-actions"><button class="ghost" type="button" id="cdCsv">Export to Excel (CSV)</button><button class="ghost" type="button" id="cdVcf">Export to phone contacts (vCard)</button></div>`
          : '<p class="empty">No contacts yet. Add your first name card above.</p>'}
          <p class="hint"><button class="link" type="button" data-go="me">Your details and alerts</button></p>
        </section>`;
      $('#cdTake').onclick = () => $('#cdCamera').click();
      $('#cdChoose').onclick = () => $('#cdPick').click();
      $('#cdType').onclick = () => { S.draft = {}; go('check'); };
      on('#cdCamera, #cdPick', 'change', (e) => { const f = Array.from(e.target.files); e.target.value = ''; addFiles(f); });
      const zone = $('#cdAdd');
      zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('cd-over'); });
      zone.addEventListener('dragleave', () => zone.classList.remove('cd-over'));
      zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('cd-over'); addFiles(Array.from(e.dataTransfer.files)); });
      if (!S.list.length) return;
      const paint = () => {
        const q = S.query.toLowerCase();
        const hit = S.list.filter((c) => [c.name, c.company, c.phone, c.email].join(' ').toLowerCase().includes(q)).sort((a, b) => b.createdAt - a.createdAt);
        $('#cdContacts').innerHTML = hit.map(contactRow).join('') || '<p class="muted">No contact matches.</p>';
        view.querySelectorAll('#cdContacts [data-go]').forEach((b) => { b.onclick = () => go(b.dataset.go, b.dataset.id); });
      };
      paint();
      $('#cdSearch').oninput = (e) => { S.query = e.target.value; paint(); };
      $('#cdCsv').onclick = () => download('flow-contacts.csv', 'text/csv', '\ufeff' + toCsv(S.list));
      $('#cdVcf').onclick = () => download('flow-contacts.vcf', 'text/vcard', toVcf(S.list));
    },

    reading() { view.innerHTML = page('Reading the card…', 'This takes a few seconds.', '<div class="cd-spin" role="status" aria-label="Reading"></div>'); },

    retake() {
      const why = { blurry: 'This photo looks blurry.', dark: 'This photo looks too dark.', small: 'This photo is very small.' }[S.draft.problem] || 'This photo may be hard to read.';
      view.innerHTML = page(why, 'A clearer photo is read more accurately: card flat, filling the frame, no glare.',
        `<div class="cd-actions"><button class="primary" type="button" id="cdTake">Take it again</button><button class="ghost" type="button" id="cdAnyway">Read this one anyway</button></div>${fileInputs}`);
      $('#cdTake').onclick = () => $('#cdCamera').click();
      $('#cdAnyway').onclick = () => scan(S.draft.file, true);
      $('#cdCamera').onchange = (e) => { const f = e.target.files[0]; if (f) scan(f); };
    },

    check() {
      const c = S.id ? contact(S.id) : S.draft;
      if (!c) return go('home');
      view.innerHTML = page(S.id ? 'Edit contact' : 'Check the details', 'Correct anything that was read wrongly.',
        `${c.warning ? `<p class="note warn">${esc(c.warning)}</p>` : ''}
        ${c.photo ? `<div class="cd-photos"><img src="${photoUrl(c.photo)}" alt="Front of the name card">${c.back ? `<img src="${photoUrl(c.back)}" alt="Back of the name card">` : ''}</div>` : ''}
        ${!S.id && c.photo && !c.back ? '<button class="link" type="button" id="cdAddBack">+ Add the back of the card</button><input type="file" id="cdBack" accept="image/*" capture="environment" hidden>' : ''}
        <form class="cd-form">
          ${field('Name', 'name', c.name, 'required autocomplete="off"')}
          ${field('Company', 'company', c.company, 'autocomplete="off"')}
          ${field('Job title', 'jobTitle', c.jobTitle, 'autocomplete="off"')}
          ${field('Mobile number', 'phone', c.phone, 'inputmode="tel" autocomplete="off"')}
          ${field('Email', 'email', c.email, 'autocomplete="off"', 'email')}
          <label class="f cd-wide">Notes<textarea name="notes" rows="2" placeholder="What they are interested in">${esc(c.notes)}</textarea></label>
          <div class="cd-actions cd-wide"><button class="primary">${S.id ? 'Save changes' : 'Next: pick date and time'}</button></div>
        </form>`);
      const form = $('form');
      if ($('#cdAddBack')) {
        $('#cdAddBack').onclick = () => $('#cdBack').click();
        $('#cdBack').onchange = (e) => { const f = e.target.files[0]; if (f) addBack(c, formData(form), f); };
      }
      form.onsubmit = async (e) => {
        e.preventDefault();
        const kept = Object.assign({}, c); delete kept.warning;
        let next = Object.assign(kept, formData(form));
        if (!S.id) {
          Object.assign(next, { id: crypto.randomUUID(), owner: owner(), createdAt: Date.now() });
          const dup = findDuplicate(S.list, next);
          if (dup && root.confirm(`${dup.name || 'This contact'} is already saved. Update that contact instead of adding a new one?`)) {
            next = Object.assign({}, dup, Object.fromEntries(Object.entries(next).filter(([k, v]) => v && !['id', 'owner', 'createdAt'].includes(k))));
          }
        }
        const isNew = !S.id;
        if (!(await save(next))) return;
        S.draft = null;
        go(isNew ? 'book' : 'contact', next.id);
      };
    },

    book() {
      const c = contact(S.id);
      if (!c) return go('home');
      const iso = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * 6e4).toISOString();
      const days = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getTime(); });
      const times = ['09:00', '10:00', '11:00', '12:00', '14:00', '15:00', '16:00', '17:00'];
      view.innerHTML = page('Pick date and time', [c.name, c.company].filter(Boolean).join(' · '),
        `<form class="cd-form">
          <div class="cd-chips cd-wide" id="cdDays">${days.map((ms, n) => `<button type="button" class="ghost" data-v="${iso(ms).slice(0, 10)}">${n === 0 ? 'Today' : n === 1 ? 'Tmrw' : esc(new Date(ms).toLocaleDateString('en-GB', { weekday: 'short' }))}<small>${esc(new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }))}</small></button>`).join('')}</div>
          ${field('Date', 'date', c.when ? iso(c.when).slice(0, 10) : '', `required min="${iso(Date.now()).slice(0, 10)}"`, 'date')}
          ${field('Time', 'time', c.when ? iso(c.when).slice(11, 16) : '', 'required', 'time')}
          <div class="cd-chips cd-wide" id="cdTimes">${times.map((t) => `<button type="button" class="ghost" data-v="${t}">${esc(fmtTime(new Date(`2000-01-01T${t}`).getTime()))}<small></small></button>`).join('')}</div>
          <p class="note warn cd-wide" id="cdClash" hidden></p>
          <label class="f cd-wide">Venue<input type="text" name="place" value="${esc(c.place === undefined ? me().place : c.place)}" placeholder="Their office, our office, Google Meet…"></label>
          <div class="cd-actions cd-wide"><button class="primary">Confirm appointment</button><button class="link" type="button" data-go="send" data-id="${esc(c.id)}">No date yet, just send the introduction</button></div>
        </form>`);
      const form = $('form'), { date, time } = form.elements;
      const others = S.list.filter((o) => o.id !== c.id && o.when && !o.done);
      const near = (ms) => others.find((o) => Math.abs(o.when - ms) < HOUR);
      const sync = () => {
        [['#cdDays', date], ['#cdTimes', time]].forEach(([box, input]) => view.querySelectorAll(`${box} button`).forEach((b) => b.classList.toggle('cd-on', b.dataset.v === input.value)));
        view.querySelectorAll('#cdTimes button').forEach((b) => { b.querySelector('small').textContent = date.value && near(new Date(`${date.value}T${b.dataset.v}`).getTime()) ? 'Busy' : ''; });
        const hit = date.value && time.value && near(new Date(`${date.value}T${time.value}`).getTime());
        $('#cdClash').hidden = !hit;
        if (hit) $('#cdClash').textContent = `You already meet ${hit.name || 'someone'} at ${fmtTime(hit.when)} that day.`;
      };
      [['#cdDays', date], ['#cdTimes', time]].forEach(([box, input]) => { $(box).onclick = (e) => { const b = e.target.closest('button'); if (b) { input.value = b.dataset.v; sync(); } }; });
      date.oninput = time.oninput = sync;
      sync();
      form.onsubmit = async (e) => {
        e.preventDefault();
        const f = formData(form), when = new Date(`${f.date}T${f.time}`).getTime();
        if (!(when > Date.now())) return say('Please choose a time in the future.');
        const moved = when !== c.when || f.place !== (c.place || '');
        if (await save(Object.assign({}, c, { when, place: f.place, done: false, sentAt: moved ? null : c.sentAt || null }))) go('send', c.id);
      };
    },

    send() {
      const c = contact(S.id);
      if (!c) return go('home');
      const subject = c.when ? `Our appointment on ${fmtDate(c.when)} - ${me().company}` : `Nice meeting you - ${me().company}`;
      view.innerHTML = page(c.when ? 'Appointment saved' : 'Send introduction', c.when ? `${c.name} · ${fmtDate(c.when)}, ${fmtTime(c.when)}` : c.name,
        `<label class="f">Message (you can edit it before sending)<textarea id="cdText" rows="10">${esc(buildMessage(me(), c))}</textarea></label>
        <div class="cd-actions">
          ${c.phone ? '<a class="cd-btn primary" id="cdWa" target="_blank" rel="noopener">Send by WhatsApp</a>' : ''}
          ${c.email ? `<a class="cd-btn ${c.phone ? 'ghost' : 'primary'}" id="cdMail">Send by email</a>` : ''}
          ${c.phone || c.email ? '' : `<p class="note warn">No phone or email saved. <button class="link" type="button" data-go="check" data-id="${esc(c.id)}">Add one</button></p>`}
        </div>
        ${c.when ? `<h3 class="cd-h3">Add to my calendar</h3><div class="cd-actions"><a class="cd-btn ghost" target="_blank" rel="noopener" href="${esc(gcalUrl(c))}">Google Calendar</a><button class="ghost" type="button" id="cdIcs">Phone calendar</button></div>` : ''}
        <h3 class="cd-h3">Next</h3><div class="cd-actions"><button class="ghost" type="button" data-go="home">Scan the next card</button></div>`);
      const box = $('#cdText'), wa = $('#cdWa'), mail = $('#cdMail');
      const links = () => {
        if (wa) wa.href = `https://wa.me/${waNumber(c.phone)}?text=${encodeURIComponent(box.value)}`;
        if (mail) mail.href = `mailto:${encodeURIComponent(c.email).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(box.value.replace(/\n/g, '\r\n'))}`;
      };
      box.oninput = links; links();
      [wa, mail].forEach((a) => a && a.addEventListener('click', () => setTimeout(() => save(Object.assign({}, contact(c.id), { sentAt: Date.now() })))));
      if ($('#cdIcs')) $('#cdIcs').onclick = () => download('appointment.ics', 'text/calendar', buildIcs(c));
    },

    contact() {
      const c = contact(S.id);
      if (!c) return go('home');
      const id = esc(c.id);
      view.innerHTML = page(c.name || 'No name', [c.jobTitle, c.company].filter(Boolean).join(' · '),
        `<p class="cd-lines">${c.phone ? `<a href="tel:${esc(c.phone.replace(/[^\d+]/g, '').replace(/^\+0/, '0'))}">${esc(c.phone)}</a>` : ''}${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ''}</p>
        ${c.notes ? `<p class="cd-notes">${esc(c.notes)}</p>` : ''}
        ${c.when ? `<p><b>${esc(fmtDate(c.when))}, ${esc(fmtTime(c.when))}</b>${c.place ? ` · ${esc(c.place)}` : ''}<br><span class="status ${c.done || c.sentAt ? 'ok' : 'warn'}">${c.done ? 'Met' : c.sentAt ? 'Message sent' : 'Message not sent'}</span></p>` : '<p class="muted">No appointment yet.</p>'}
        <div class="cd-actions">
          <button class="primary" type="button" data-go="book" data-id="${id}">${c.when ? 'Change date and time' : 'Make appointment'}</button>
          <button class="ghost" type="button" data-go="send" data-id="${id}">Message and calendar</button>
          ${c.when && !c.done ? '<button class="ghost" type="button" id="cdDone">Mark as met</button>' : ''}
          <button class="ghost" type="button" data-go="check" data-id="${id}">Edit details</button>
        </div>
        ${c.photo ? `<div class="cd-photos"><img src="${photoUrl(c.photo)}" alt="Front of the name card">${c.back ? `<img src="${photoUrl(c.back)}" alt="Back of the name card">` : ''}</div>` : ''}
        <p class="hint"><button class="link cd-del" type="button" id="cdDel">Delete this contact</button></p>`);
      if ($('#cdDone')) $('#cdDone').onclick = async () => { if (await save(Object.assign({}, c, { done: true }))) render(); };
      $('#cdDel').onclick = async () => {
        if (!root.confirm(`Delete ${c.name || 'this contact'}? This cannot be undone.`)) return;
        try { await tx('readwrite', (s) => s.delete(c.id)); await load(); go('home'); } catch (e) { say('Could not delete: ' + ((e && e.message) || e)); }
      };
    },

    me() {
      const p = me(), N = root.Notification;
      view.innerHTML = page('Your details', 'Used in the message you send.',
        `<form class="cd-form">
          ${field('Your name', 'name', p.name, 'required')}
          ${field('Your job title', 'title', p.title, 'placeholder="e.g. Sales Manager"')}
          ${field('Company', 'company', p.company)}
          ${field('Usual venue', 'place', p.place, 'placeholder="Optional"')}
          <label class="f cd-wide">Short company introduction<textarea name="intro" rows="3">${esc(p.intro)}</textarea></label>
          <div class="cd-actions cd-wide"><button class="primary">Save</button></div>
        </form>
        <h3 class="cd-h3">Meeting alerts</h3>
        <p class="muted">${!N ? 'Put Flow on your home screen to allow alerts.' : N.permission === 'granted' ? 'Alerts are on: 1 hour before a meeting, while Flow is open.' : N.permission === 'denied' ? 'Notifications are blocked for Flow in this phone or browser.' : 'Get an alert 1 hour before a meeting, while Flow is open. For alerts when it is closed, add the meeting to your calendar.'}</p>
        ${N && N.permission === 'default' ? '<div class="cd-actions"><button class="ghost" type="button" id="cdNotify">Turn on alerts</button></div>' : ''}`);
      $('form').onsubmit = (e) => {
        e.preventDefault();
        try { root.localStorage.setItem(ME(), JSON.stringify(formData(e.target))); go('home'); } catch (x) { say('Could not save on this device.'); }
      };
      if ($('#cdNotify')) $('#cdNotify').onclick = () => N.requestPermission().then(() => { render(); remind(); });
    },
  };

  /* ---------- from photo to details ---------- */
  const base64 = (blob) => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1]); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });
  /* one or two JPEGs -> { fields, warning } ; never throws: the person can always type the details */
  async function readPhotos(blobs) {
    const typeIt = ' Please type the details.';
    if (!root.PlanB || !root.PlanB.available()) return { fields: {}, warning: 'Cards cannot be read right now (no signal, or reading is switched off).' + typeIt };
    try {
      const images = await Promise.all(blobs.map(async (b) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await base64(b) } })));
      const got = parseReply(await root.PlanB.send({
        model: root.PlanB.model(), max_tokens: 1200, system: SYSTEM, output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
        messages: [{ role: 'user', content: images.concat({ type: 'text', text: 'Read this name card.' }) }],
      }, 'scan'));
      if (!got) return { fields: {}, warning: 'The card could not be read.' + typeIt };
      const isCard = got.isCard; delete got.isCard;
      return { fields: got, warning: isCard ? '' : 'This does not look like a name card. Check the photo, or type the details.' };
    } catch (e) {
      const m = (e && e.message) || String(e);
      return { fields: {}, warning: (/limit for today/i.test(m) ? "Today's company limit for reading is used up." : `The card could not be read (${root.PlanB.explain(e)}).`) + typeIt };
    }
  }
  async function scan(file, anyway) {
    const job = ++S.job;
    try {
      if (!anyway) {
        const q = await root.Wallet.quality(file);
        if (job !== S.job) return;
        if (!q.ok) { S.draft = { file, problem: q.problem }; return go('retake'); }
      }
      go('reading');
      const { blob } = await root.Wallet.shrink(file);
      const r = await readPhotos([blob]);
      if (job !== S.job) return;                                                        // the person went elsewhere meanwhile
      S.draft = Object.assign({ photo: blob, warning: r.warning }, r.fields);
      go('check');
    } catch (e) {
      if (job !== S.job) return;
      go('home'); say('That picture could not be opened. Please use a JPG or PNG photo.');
    }
  }
  /* the back of the card: read both sides again and fill only the boxes still empty, so nothing typed is lost */
  async function addBack(c, typed, file) {
    const job = ++S.job, draft = Object.assign({}, c, typed);
    go('reading');
    try {
      const { blob } = await root.Wallet.shrink(file);
      const r = await readPhotos([c.photo, blob]);
      Object.assign(draft, { back: blob, warning: r.warning });
      FIELDS.forEach((f) => { if (!draft[f] && r.fields[f]) draft[f] = r.fields[f]; });
    } catch (e) { draft.warning = 'That picture could not be opened.'; }
    if (job !== S.job) return;
    S.draft = draft; go('check');
  }

  /* files from the buttons, a drop or Ctrl+V */
  function addFiles(files) {
    const photos = Array.from(files || []).filter((f) => /^image\//.test(f.type));
    if (!photos.length) return say('A name card needs to be a photo (JPG or PNG).');
    if (S.screen === 'check' && !S.id && S.draft && !root.confirm('Replace the card you are checking?')) return;
    scan(photos[0]).then(() => { if (photos.length > 1) say('One card at a time: the first photo was used.'); });
  }

  async function show() {
    if (S.owner !== owner()) { S.owner = owner(); S.screen = 'home'; S.draft = null; S.query = ''; S.job++; }
    try { await load(); } catch (e) { S.list = []; }
    // a half-filled form is left as it was when the person comes back to the tab
    if (S.screen === 'home' || !view.firstChild) render();
  }

  /* ---------- an alert 1 hour before, while Flow is open ---------- */
  async function remind() {
    const N = root.Notification;
    if (!N || N.permission !== 'granted' || !root.Auth.get() || !root.navigator.serviceWorker) return;
    const reg = await root.navigator.serviceWorker.getRegistration();
    if (!reg) return;
    await load();
    let seen = []; try { seen = JSON.parse(root.localStorage.getItem('cards-notified')) || []; } catch (e) { /* none yet */ }
    for (const c of upcoming()) {
      const key = `${c.id}@${c.when}`, left = c.when - Date.now();
      if (left > HOUR || left < 0 || seen.includes(key)) continue;
      reg.showNotification(`Meeting ${until(c.when)}: ${c.name || 'Contact'}`, { body: [fmtTime(c.when), c.company, c.place].filter(Boolean).join(' · '), icon: 'icons/icon-192.png', tag: 'cards-' + key });
      seen.push(key);
    }
    root.localStorage.setItem('cards-notified', JSON.stringify(seen.slice(-200)));
  }
  const tick = () => remind().catch(() => {});
  setInterval(tick, 60000);
  doc.addEventListener('visibilitychange', () => { if (!doc.hidden) tick(); });
  tick();

  return Object.assign({ show, addFiles }, pure);
});
