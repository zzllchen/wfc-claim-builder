/* Name cards: the parts that need no browser. node tests/cards.test.js  (all people here are made up) */
'use strict';
const assert = require('assert');
const C = require('../js/cards.js');

// reading Claude's answer
const reply = (text) => ({ content: [{ type: 'thinking', thinking: '' }, { type: 'text', text }] });
assert.deepStrictEqual(C.parseReply(reply('{"isCard":true,"name":" Tan  Mei Ling ","company":"Contoh Sdn Bhd","jobTitle":"Manager","phone":"+6012 345 6789","email":"meiling@contoh.example","extra":1}')),
  { isCard: true, name: 'Tan Mei Ling', company: 'Contoh Sdn Bhd', jobTitle: 'Manager', phone: '+6012 345 6789', email: 'meiling@contoh.example' });
assert.deepStrictEqual(C.parseReply(reply('{"isCard":false,"name":null}')), { isCard: false, name: '', company: '', jobTitle: '', phone: '', email: '' });
assert.strictEqual(C.parseReply(reply('sorry')), null);
assert.strictEqual(C.parseReply(null), null);
assert.ok(C.SYSTEM.length < 10000);

// WhatsApp numbers
assert.strictEqual(C.waNumber('012-345 6789'), '60123456789');
assert.strictEqual(C.waNumber('+60 (0)12 345 6789'), '60123456789');
assert.strictEqual(C.waNumber('+012-345 6789'), '60123456789');
assert.strictEqual(C.waNumber('+65 9123 4567'), '6591234567');
assert.strictEqual(C.waNumber('13800138000'), '8613800138000');

// the message
const lead = { id: 'a', name: 'Mei Ling', company: 'Contoh, Sdn', phone: '012 345 6789', place: 'Their office', when: Date.UTC(2026, 11, 10, 2, 0), createdAt: 1 };
const msg = C.buildMessage({ name: 'Alex', title: 'Manager' }, lead);
assert.match(msg, /^Hi Mei Ling,/);
assert.match(msg, /I'm Alex, Manager from WFC Systems\. We provide AI solutions & AMR automation\./);
assert.match(msg, /We have made an appointment:\nDate: .*December 2026\nTime: .*\nVenue: Their office$/);
assert.strictEqual(C.buildMessage({}, { name: 'X' }), 'Hi X,\n\nIt was great meeting you! We provide AI solutions & AMR automation.');

// calendar, CSV, vCard
assert.match(C.buildIcs(lead), /DTSTART:20261210T020000Z[\s\S]*Contoh\\, Sdn[\s\S]*TRIGGER:-PT1H/);
assert.match(C.gcalUrl(lead), /dates=20261210T020000Z%2F20261210T030000Z/);
assert.match(C.toCsv([{ name: '=HYPERLINK("x")', phone: '+60123' }]), /"'=HYPERLINK\(""x""\)",.*"\+60123"/);
const vcf = C.toVcf([{ name: 'Mei; Ling', company: 'Contoh, Sdn', phone: '+60123', notes: 'a\nEND:VCARD' }, { name: 'B' }]);
assert.strictEqual(vcf.split('\r\n').filter((l) => l === 'BEGIN:VCARD').length, 2);
assert.strictEqual(vcf.split('\r\n').filter((l) => l === 'END:VCARD').length, 2);          // typed text cannot end a card early
assert.ok(vcf.includes('FN:Mei\\; Ling\r\n') && vcf.includes('ORG:Contoh\\, Sdn\r\n') && vcf.includes('TEL;TYPE=CELL:+60123\r\n'));

// duplicates and escaping
assert.strictEqual(C.findDuplicate([lead], { id: 'b', phone: '+60 12-345 6789' }), lead);
assert.strictEqual(C.findDuplicate([lead], { id: 'b', phone: '', email: '' }), undefined);
assert.strictEqual(C.esc('<img onerror="x">'), '&#60;img onerror=&#34;x&#34;&#62;');
console.log('cards tests passed');
