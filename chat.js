let shop, me;
const say = (text, mine) => { const m = el('div', { className: 'msg' + (mine ? ' me' : '') }, text); $('main').append(m); m.scrollIntoView(); return m; };
const bar = (...kids) => { $('bar').hidden = !kids.length; $('bar').replaceChildren(...kids); };

function ask(question, options = [], type = 'text') {
  say(question);
  return new Promise(done => {
    const answer = v => { bar(); say(v, true); done(v); };
    if (options.length) return bar(el('div', { className: 'chips' }, ...options.map(o => el('button', { onclick: () => answer(o) }, o))));
    const input = el('input', { type, placeholder: 'Type here', maxLength: 200 });
    const form = el('form', {}, input, el('button', {}, 'Send'));
    form.onsubmit = e => { e.preventDefault(); if (input.value.trim()) answer(input.value.trim()); };
    bar(form); input.focus();
  });
}
function askFile() {
  say('Send your file (PDF, photo or Word, up to 20 MB).');
  return new Promise(done => {
    const input = el('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png,.doc,.docx' });
    input.onchange = () => {
      const f = input.files[0];
      if (!f) return;
      if (f.size > 20 * 1024 * 1024) return say('That file is over 20 MB. Please send a smaller one.');
      bar(); say(f.name, true); done(f);
    };
    bar(input);
  });
}
async function order(name, phone) {
  const file = await askFile();
  const answers = [];
  for (const q of shop.questions) answers.push({ q: q.q, a: await ask(q.q, q.options) });
  answers.push({ q: 'Note', a: await ask('Any other instruction? Type "no" if none.') });
  const wait = say('Sending...');
  const path = `${shop.id}/${me}/${crypto.randomUUID()}.${file.name.split('.').pop().toLowerCase()}`;
  const up = await db.storage.from('files').upload(path, file);
  const res = up.error ? up : await db.from('orders').insert({ shop_id: shop.id, customer_name: name, phone, file_path: path, file_name: file.name, answers }).select().single();
  if (res.error) { wait.textContent = 'Could not send: ' + res.error.message; }
  else {
    wait.textContent = `${file.name}: Received`;
    let last = 'Received';
    const timer = setInterval(async () => {
      const { data } = await db.from('orders').select('status').eq('id', res.data.id).single();
      if (data && data.status !== last) { last = data.status; say(`${file.name}: ${last}`); }
      if (last === 'Ready for pickup' || last === 'Declined') clearInterval(timer);
    }, 8000);
  }
  bar(el('button', { onclick: () => { bar(); order(name, phone); } }, 'Send another file'));
}
(async () => {
  $('main').className = 'chat-page';
  $('main').replaceChildren(el('div', { className: 'card loading-card' },
    el('span', { className: 'spinner', 'aria-hidden': 'true' }),
    el('span', {}, 'Connecting to the print shop…')));
  const slug = new URLSearchParams(location.search).get('s');
  let result;
  try {
    result = await db.from('shops').select('id,name,slug,questions').eq('slug', slug).maybeSingle();
  } catch (error) {
    console.error('Could not connect to the PrintDesk shop:', error);
    $('main').replaceChildren();
    return say('Could not connect to this shop. Check your connection and try again.');
  }
  const { data, error } = result;
  $('main').replaceChildren();
  if (error) return say('Could not connect to this shop. Check your connection and try again.');
  shop = data;
  if (!shop) return say('Shop not found. Check the link.');
  $('title').textContent = shop.name;
  let session;
  try {
    session = must(await db.auth.getSession()).session;
    if (!session) session = must(await db.auth.signInAnonymously()).session;
  } catch (error) {
    return say('Could not start a secure session. Refresh the page and try again.');
  }
  me = session.user.id;
  let saved = {}; try { saved = JSON.parse(localStorage.pdCustomer || '{}'); } catch {}
  say(`Hi, welcome to ${shop.name}.`);
  const name = saved.name || (await ask('What is your name?')).slice(0, 60);
  const phone = saved.phone || (await ask('Your phone number?', [], 'tel')).slice(0, 20);
  try { localStorage.pdCustomer = JSON.stringify({ name, phone }); } catch {}
  order(name, phone);
})();
