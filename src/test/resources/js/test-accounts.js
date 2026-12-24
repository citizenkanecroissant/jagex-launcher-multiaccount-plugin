// Tests that accounts keep their own tokens and sessions:
// 1. a switch keeps newer tokens that were saved after the list was drawn
// 2. 'Expired - Relog' ends when an account has new tokens
// 3. logging out removes the account and its session
// 4. saving a new account does not give it another account's session
// 5. an expired session at the start does not reject the accounts
// 6. refreshing the tokens at the start does not undo a switch or a removal
// 7. removing the only account logs it out
const fs = require('fs');
const patched = fs.readFileSync('target/mcatest/index-patched.js', 'utf8');
let failed = false;
const realLog = console.log;
console.log = () => {};
function check(name, ok, extra) {
  realLog(name + ': ' + (ok ? 'PASS' : 'FAIL') + (ok ? '' : '  [' + JSON.stringify(extra) + ']'));
  if (!ok) failed = true;
}
const wait = ms => new Promise(r => setTimeout(r, ms));
// The payload has - and _ in base64url, which atob does not accept.
const cred = (sub, rt, exp) => ({
  idToken: 'x.' + Buffer.from(JSON.stringify({ sub, n: '~~~???ÿÿÿ' })).toString('base64url') + '.y',
  refreshToken: rt, accessToken: 'at', accessTokenExpiry: exp,
});
const copy = o => JSON.parse(JSON.stringify(o));

const ls = {};
global.window = { __mca: null, open: () => ({ document: { write() {} }, close() {}, location: { replace() {} } }) };
window.localStorage = { getItem: k => ls[k] ?? null, setItem: (k, v) => { ls[k] = String(v); } };
let file = null;
let active = 'A';
const lis = {};
let labels = [];
function el(tag) {
  const e = { tag, style: {}, attrs: {}, children: [], on: {}, className: '', textContent: '',
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; },
    appendChild(c) { this.children.push(c); if (c.tag === 'li') { lis[c.attrs['data-testid'].slice(26)] = c; labels.push(c.children[0].textContent); } },
    addEventListener(k, f) { this.on[k] = f; }, querySelector: () => null, insertBefore() {}, contains: () => true };
  return e;
}
const parent = el('div'); const outer = el('div'); parent.parentElement = outer;
const box = el('div'); box.parentElement = outer; box.nextElementSibling = parent;
const clients = el('button'); clients.parentElement = parent;
global.document = { cookie: '', head: { appendChild() {} }, body: {}, addEventListener() {},
  getElementById: id => id === 'mca-account-select' ? box : id === 'mca-account-style' ? {} : null,
  querySelector: q => q.includes('clients-select') ? clients : null, createElement: el };
global.alert = m => { throw new Error('alert: ' + m); };
window.__mca = {
  Xe: { environment: 'production' },
  getState: () => ({ accounts: { jagexAccount: { accountId: active } }, auth: { openIdConfig: {} } }),
  cz: async () => copy(file),
  LUe: async (e, s) => { file = copy(s); },
  qB: async c => { if (c.refreshToken === 'bad') throw new Error('Token response was 400'); return { ...c, refreshToken: c.refreshToken + '+' }; },
  IYe: async id => ({ displayName: id, suffix: '1' }),
  FYe: async () => {}, dispatch: async () => {}, HI: () => ({}), iI: () => ({}), uG: () => ({}),
};
const token = id => file.credentialsList.find(c => Buffer.from(c.idToken.split('.')[1], 'base64url').toString().includes('"' + id + '"')).refreshToken;

eval(patched.slice(patched.indexOf('(M=>{\n  let last='), patched.indexOf('/*mca-bridge*/'))); // M.change
// The launcher saves tokens through the same queue; see spa/mca8-save.js.
const change = f => window.__mca.change(s => { f(s); return s; });

(async () => {
  const a = patched.indexOf('/*mca-picker2*/');
  const picker = patched.slice(a, patched.indexOf('})();', a) + 5);
  file = { credentialsList: [cred('A', 'a1', 1), cred('B', 'b1', 1), cred('C', 'bad', 1)], gameSessionId: 'sA' };
  ls['mca.sessions'] = JSON.stringify({ B: { sessionId: 'sB' } });
  eval(picker);
  await wait(1600);
  check('T2a an account that fails is marked', labels.some(l => /Expired - Relog/.test(l)), labels);
  // The launcher saves new tokens after the list was drawn.
  await change(s => { s.credentialsList[0].refreshToken = 'a2'; s.credentialsList[1].refreshToken = 'b7'; });
  lis.B.on.click();
  await wait(100);
  check('T1a the switch keeps the newer token of another account', token('A') === 'a2', file);
  check('T1b the switch refreshes the newest token', token('B') === 'b7+', file);
  check('T1c the switched account is first, with its own session', token('B') === file.credentialsList[0].refreshToken
    && file.gameSessionId === 'sB' && file.credentialsList.length === 3, file);
  labels = [];
  await change(s => { s.credentialsList = s.credentialsList.map(c => c.refreshToken === 'bad' ? cred('C', 'c2', 2) : c); });
  await wait(1300);
  check('T2b new tokens end it', labels.length === 3 && !labels.some(l => /Relog/.test(l)), labels);

  // The server only answers for C when the test says so.
  const again = async list => {
    ls['mca.sessions'] = JSON.stringify({ B: { sessionId: 'sB' } }); ls['mca.dead'] = '{}'; active = 'A';
    window.__mcaPickerReady = false; window.__mca.saved = null;
    file = { credentialsList: list, gameSessionId: 'sA' };
    eval(picker);
    await wait(1600);
  };
  const quick = window.__mca.qB, asked = [];
  let answer = {};
  window.__mca.qB = async c => { asked.push(c.refreshToken); if (answer[c.refreshToken]) await answer[c.refreshToken].wait; return quick(c); };
  const slow = t => { let go; answer[t] = { wait: new Promise(r => { go = r; }) }; answer[t].go = go; };
  slow('c1');
  await again([cred('A', 'a1', 1), cred('B', 'b1', 1), cred('C', 'c1', 1)]);
  lis.B.on.click();
  await wait(100);
  const switched = token('B');
  answer.c1.go();
  await wait(100);
  check('T6a a refresh that ends after a switch does not undo it', token('B') === switched && file.gameSessionId === 'sB'
    && file.credentialsList[0].refreshToken === switched, file);
  check('T6b and its own new token is saved', token('C') === 'c1+', file);
  slow('c3');
  await again([cred('A', 'a1', 1), cred('C', 'c3', 1)]);
  await change(s => { s.credentialsList = s.credentialsList.filter(c => c.refreshToken !== 'c3'); });
  answer.c3.go();
  await wait(100);
  check('T6c an account that was removed meanwhile stays away', file.credentialsList.length === 1 && token('A') === 'a1', file);
  slow('b5');
  await again([cred('A', 'a1', 1), cred('B', 'b5', 1)]);
  lis.B.on.click();
  await wait(100);
  answer.b5.go();
  await wait(100);
  check('T6d no token is used twice', asked.filter(t => t === 'b5').length === 1 && token('B').startsWith('b5+'), [asked, file]);
  window.__mca.qB = quick;

  const logout = [];
  window.__mca.fJe = a => ({ logout: a.accountId });
  window.__mca.dispatch = async a => { if (a && a.logout) logout.push(a.logout); };
  let button = null; // the last 'Remove account' that was drawn; it is for the active account
  document.createElement = tag => { const e = el(tag); if (tag === 'button') made.push(e); return e; };
  const made = [];
  const remove = async () => { button = made.filter(e => e.className === 'mca-remove').pop(); button.onclick(); await wait(100); };
  await again([cred('A', 'a1', 1)]);
  await remove();
  check('T7a removing the only account logs it out', logout.join() === 'A', logout);
  await again([cred('A', 'a1', 1), cred('B', 'b1', 1)]);
  await remove();
  check('T7b with another account it does not', logout.join() === 'A' && file.credentialsList.length === 1, [logout, file]);

  const between = (from, to) => { const i = patched.lastIndexOf(from, patched.indexOf(to)); return patched.slice(i, patched.indexOf(to)); };
  const prune = between('await(async()=>{try{', '/*mca9a*/');
  const logOut = id => new Function(prune.match(/keep=s\.credentialsList\.filter\(x=>tc\(x\)!==([\w$]+)\.accountId/)[1],
    'return(async()=>{' + prune + '})()')({ accountId: id });
  file = { credentialsList: [cred('A', 'a', 1), cred('B', 'b', 1)], gameSessionId: 'sA' };
  ls['mca.sessions'] = JSON.stringify({ A: { sessionId: 'sA' }, B: { sessionId: 'sB' } }); document.cookie = '';
  ls['mca.dead'] = JSON.stringify({ A: '1' });
  window.__mca.gotName('A', { displayName: 'A', suffix: '1' });
  check('T3 before', 'A' in JSON.parse(ls['mca.names']), ls);
  await logOut('A');
  check('T3a logout removes the account', file.credentialsList.length === 1 && token('B') === 'b', file);
  check('T3b the next account gets its own session', file.gameSessionId === 'sB', file);
  check('T3c nothing of it is left', ['mca.sessions', 'mca.names', 'mca.dead'].every(k => !('A' in JSON.parse(ls[k]))), ls);

  const src8 = between('(async()=>{\nconst tc=', '/*mca8*/');
  const names8 = src8.match(/let sid=([\w$]+);[^]*credentialsList:\[([\w$]+)\?cr:/);
  const run8 = async (cr, sess) => { new Function('cr', names8[2], names8[1], src8)(cr, sess ? null : cr, sess); await wait(20); };
  file = { credentialsList: [cred('B', 'b', 1)], gameSessionId: 'sB' };
  await run8(cred('D', 'd', 1), null);
  check('T4a a new account does not get another session', file.credentialsList.length === 2 && file.gameSessionId === null, file);
  await run8(cred('D', 'd2', 2), null);
  await run8(cred('D', 'old', 1), 'sD');
  check('T4b it is saved once, with its own session and newest token', file.credentialsList.length === 2 && token('D') === 'd2'
    && file.gameSessionId === 'sD', file);
  await run8(cred('B', 'b2', 1), null);
  check('T4c signing in as an account that is there puts it first, without the session of the other one',
    file.credentialsList.map(c => c.refreshToken).join() === 'b2,d2' && file.gameSessionId === null, file);

  const src5 = between('{accountId:', '/*mca-startsession*/');
  const n5 = src5.match(/^\{accountId:([\w$]+)\}=([\w$]+)\(([\w$]+)\.idToken\),([\w$]+)=await[^]*?const file=([\w$]+)\.gameSessionId[^]*?await ([\w$]+)\(sid,([\w$]+)\)/);
  const start = (id, sessions, saved, check5) => {
    ls['mca.sessions'] = JSON.stringify(sessions); document.cookie = '';
    return new Function(n5[2], n5[3], n5[5], n5[6], n5[7], 'return(async()=>{const ' + src5 + ';return ' + n5[4] + '})()')(
      () => ({ accountId: id }), {}, { credentialsList: [cred('A', 'a', 1), cred('B', 'b', 1)], gameSessionId: saved }, check5, 'p');
  };
  const works = async () => {};
  const invalid = async () => { throw new Error('Game session id was invalid when loading persisted credentials'); };
  check('T5a a working session is used', await start('A', {}, 's', works) === 's');
  check('T5b an expired one is left out', await start('A', {}, 's', invalid) === null);
  let thrown = false;
  try { await start('A', {}, 's', async () => { throw new Error('Game session id validity unknown'); }); } catch (e) { thrown = true; }
  check('T5c a network problem still makes the launcher try again', thrown);
  const two = { A: { sessionId: 'sA' }, B: { sessionId: 'sB' } };
  check('T5d an account gets its own session', await start('B', two, 'sA', works) === 'sB');
  check('T5e and never that of another one', await start('B', { A: two.A }, 'sA', works) === null);
  process.exit(failed ? 1 : 0);
})().catch(e => { realLog('FAIL', e); process.exit(1); });
