let shop;
const show = (...kids) => $('main').replaceChildren(...kids);

function login() {
  const email = el('input', { type: 'email', placeholder: 'Email' });
  const pass = el('input', { type: 'password', placeholder: 'Password (6+ characters)' });
  const go = fn => async () => { must(await db.auth[fn]({ email: email.value, password: pass.value })); start(); };
  show(el('div', { className: 'card' }, 'Shop owner', email, pass,
    el('button', { onclick: go('signInWithPassword') }, 'Log in'),
    el('button', { className: 'alt', onclick: go('signUp') }, 'Create account')));
}
function createShop() {
  const name = el('input', { placeholder: 'Business name', maxLength: 60 });
  show(el('div', { className: 'card' }, name, el('button', { onclick: async () => {
    const slug = (name.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'shop') + '-' + Math.random().toString(36).slice(2, 6);
    must(await db.from('shops').insert({ name: name.value.trim(), slug }));
    start();
  } }, 'Create my shop')));
}
// one question per line:  Question | option, option
const toText = qs => qs.map(q => q.q + (q.options.length ? ' | ' + q.options.join(', ') : '')).join('\n');
const toList = text => text.split('\n').filter(l => l.trim()).map(l => {
  const [q, opts = ''] = l.split('|');
  return { q: q.trim(), options: opts.split(',').map(s => s.trim()).filter(Boolean) };
});

async function printFile(o) {
  const blob = must(await db.storage.from('files').download(o.file_path));
  const url = URL.createObjectURL(blob);
  if (/\.docx?$/i.test(o.file_path)) return el('a', { href: url, download: o.file_name }).click(); // print from Word
  const frame = el('iframe', { style: 'position:fixed;width:0;height:0;border:0' });
  const run = () => setTimeout(() => frame.contentWindow.print(), 300);
  document.body.append(frame);
  if (blob.type === 'application/pdf') { frame.onload = run; frame.src = url; }
  else {
    const doc = frame.contentDocument;
    const img = doc.createElement('img');
    img.style.cssText = 'max-width:100%;max-height:98vh';
    img.onload = run; img.src = url; doc.body.append(img);
  }
}
function card(o) {
  const set = async status => { must(await db.from('orders').update({ status }).eq('id', o.id)); o.status = status; box.replaceWith(card(o)); };
  const done = o.status === 'Ready for pickup' || o.status === 'Declined';
  const finish = async status => { await set(status); must(await db.storage.from('files').remove([o.file_path])); };
  const box = el('div', { className: 'card' },
    el('b', {}, `${o.customer_name} · ${o.phone}`),
    el('div', {}, `${o.file_name} · ${o.status}`),
    ...o.answers.map(a => el('div', { className: 'msg me' }, `${a.q} ${a.a}`)),
    ...(done ? [] : [
      el('button', { onclick: async () => { await printFile(o); set('Printing'); } }, /\.docx?$/i.test(o.file_path) ? 'Download to print' : 'Print'),
      el('button', { className: 'alt', onclick: () => finish('Ready for pickup') }, 'Ready (deletes file)'),
      el('button', { className: 'alt', onclick: () => confirm('Decline and delete this file?') && finish('Declined') }, 'Decline')]));
  return box;
}
function dashboard() {
  $('title').textContent = shop.name;
  const link = new URL('chat.html?s=' + shop.slug, location.href).href;
  const qr = el('div', { id: 'qr' });
  const questions = el('textarea', { rows: 6, value: toText(shop.questions) });
  const list = el('div');
  show(
    el('details', { className: 'card' }, el('summary', {}, 'My QR code and link'), qr, el('a', { href: link }, link),
      el('button', { onclick: () => el('a', { href: qr.querySelector('canvas').toDataURL(), download: shop.slug + '-qr.png' }).click() }, 'Download QR')),
    el('details', { className: 'card' }, el('summary', {}, 'Bot questions'), el('p', {}, 'One per line. For buttons: Question | choice, choice'), questions,
      el('button', { onclick: async () => { shop.questions = toList(questions.value); must(await db.from('shops').update({ questions: shop.questions }).eq('id', shop.id)); alert('Saved'); } }, 'Save')),
    list);
  new QRCode(qr, { text: link, width: 220, height: 220 });
  const seen = new Set();
  (async function poll() {
    const { data } = await db.from('orders').select('*').eq('shop_id', shop.id).order('created_at', { ascending: false }).limit(50);
    (data || []).reverse().filter(o => !seen.has(o.id)).forEach(o => { seen.add(o.id); list.prepend(card(o)); });
    setTimeout(poll, 4000);
  })();
}
async function start() {
  const session = must(await db.auth.getSession()).session;
  if (!session || session.user.is_anonymous) return login();
  shop = must(await db.from('shops').select('*').eq('owner', session.user.id).maybeSingle());
  shop ? dashboard() : createShop();
}
start();
