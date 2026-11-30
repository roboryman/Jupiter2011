#!/usr/bin/env node
/* ============================================================================
 *  CHANGELOG  (tools/changelog.js)
 * ============================================================================
 *  Writes CHANGELOG.md from the changelog in js/content.js (TEXT.changelog),
 *  so the game's Settings page and the repository always say the same thing.
 *
 *      node tools/changelog.js
 *
 *  Edit the words in js/content.js, then run this.
 * ========================================================================== */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const ctx = { console };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/content.js'), 'utf8'), ctx, { filename: 'js/content.js' });

const lines = ['# Changelog', '', 'What changed in each version of JUPITER 2011, newest first. (Also in the game, under Settings.)', ''];
for (const e of ctx.J.TEXT.changelog) {
  lines.push(`## v${e.v}${e.date ? ' · ' + e.date : ''}`, '');
  e.items.forEach((i) => lines.push('- ' + i));
  lines.push('');
}
fs.writeFileSync(path.join(ROOT, 'CHANGELOG.md'), lines.join('\n'));
console.log('wrote CHANGELOG.md (' + ctx.J.TEXT.changelog.length + ' versions)');
