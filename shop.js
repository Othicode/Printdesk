let shop;
const show = (...kids) => $('main').replaceChildren(...kids);
let qrCodePromise;

function loadQRCode() {
  if (window.QRCode) return Promise.resolve(window.QRCode);
  if (!qrCodePromise) {
    qrCodePromise = new Promise((resolve, reject) => {
      const script = el('script', { src: 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js' });
      script.onload = () => window.QRCode
        ? resolve(window.QRCode)
        : reject(new Error('QR-code library loaded without initializing.'));
      script.onerror = () => reject(new Error('Could not load the QR-code library.'));
      document.head.append(script);
    }).catch(error => {
      qrCodePromise = null;
      throw error;
    });
  }
  return qrCodePromise;
}

function login() {
  $('main').className = 'auth-page';
  let mode = 'login';
  const heading = el('h2', {}, '');
  const identifier = el('input', { type: 'text', placeholder: 'Email or username', autocomplete: 'username', required: true });
  const email = el('input', { type: 'email', placeholder: 'Email (optional)', autocomplete: 'email' });
  const username = el('input', { type: 'text', placeholder: 'Username (optional; 3-30 letters, numbers or underscores)', autocomplete: 'username', minLength: 3, maxLength: 30 });
  const pass = el('input', { type: 'password', placeholder: 'Password (6+ characters)', autocomplete: 'current-password', minLength: 6, required: true });
  const note = el('p');
  const submit = el('button', { type: 'submit' }, '');
  const toggle = el('button', { type: 'button', className: 'alt' }, '');
  const form = el('form', { className: 'card auth-card' }, heading, identifier, email, username, pass, submit, toggle, note);

  const render = () => {
    const signingUp = mode === 'signup';
    heading.textContent = signingUp ? 'Create shop owner account' : 'Shop owner';
    identifier.hidden = signingUp;
    identifier.required = !signingUp;
    email.hidden = !signingUp;
    username.hidden = !signingUp;
    pass.autocomplete = signingUp ? 'new-password' : 'current-password';
    note.textContent = signingUp
      ? 'Enter an email, a username, or both. Username-only accounts require email confirmation to be off and need manual password recovery.'
      : '';
    submit.textContent = signingUp ? 'Create account' : 'Log in';
    toggle.textContent = signingUp ? 'Already have an account? Log in' : 'Create account';
  };

  form.onsubmit = async event => {
    event.preventDefault();
    note.textContent = '';
    submit.disabled = true;
    try {
      if (mode === 'signup') {
        const emailValue = email.value.trim();
        const usernameValue = username.value.trim().toLowerCase();
        if (!emailValue && !usernameValue) {
          throw new Error('Enter an email, a username, or both.');
        }
        if (usernameValue && !/^[a-z0-9_]{3,30}$/.test(usernameValue)) {
          throw new Error('Username must be 3-30 characters using lowercase letters, numbers or underscores.');
        }
        username.value = usernameValue;
        // Supabase Auth requires an email identity; this reserved alias cannot receive mail.
        const authEmail = emailValue || `${usernameValue}.${crypto.randomUUID()}@username-only.invalid`;
        const { data, error } = await db.auth.signUp({
          email: authEmail,
          password: pass.value,
          options: { data: usernameValue ? { username: usernameValue } : {} }
        });
        if (error) throw error;
        if (!data.session) {
          note.textContent = emailValue
            ? 'Account created, but email confirmation is enabled in Supabase. Disable confirmations to sign in immediately.'
            : 'This account has no real email address to receive a confirmation message. Disable email confirmations in Supabase before creating username-only accounts.';
          return;
        }
      } else if (identifier.value.trim().includes('@')) {
        const { error } = await db.auth.signInWithPassword({
          email: identifier.value.trim(),
          password: pass.value
        });
        if (error) throw error;
      } else {
        const response = await fetch(`${SUPABASE_URL}/functions/v1/username-login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
          body: JSON.stringify({ username: identifier.value.trim(), password: pass.value })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Invalid username or password.');
        if (!result.access_token || !result.refresh_token) throw new Error('Username sign-in returned an invalid session.');
        const { error } = await db.auth.setSession({
          access_token: result.access_token,
          refresh_token: result.refresh_token
        });
        if (error) throw error;
      }
      await start();
    } catch (error) {
      note.textContent = error.message || 'Could not authenticate. Please try again.';
    } finally {
      submit.disabled = false;
    }
  };

  toggle.onclick = () => {
    mode = mode === 'login' ? 'signup' : 'login';
    note.textContent = '';
    render();
  };
  render();
  show(form);
}
function createShop() {
  $('main').className = 'auth-page';
  const name = el('input', { placeholder: 'Business name', maxLength: 60 });
  show(el('div', { className: 'card auth-card' },
    el('h2', {}, 'Create your shop'),
    el('p', {}, 'Choose the business name customers will see.'),
    name, el('button', { onclick: async () => {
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
  const statusClass = o.status.toLowerCase().replaceAll(' ', '-');
  const box = el('article', { className: 'queue-card' },
    el('div', { className: 'queue-card-heading' },
      el('span', { className: 'queue-code' }, `#${o.id.slice(0, 4).toUpperCase()}`),
      el('span', { className: `status-pill status-${statusClass}` }, o.status)),
    el('div', { className: 'queue-card-main' },
      el('div', { className: 'queue-customer' },
        el('strong', {}, o.customer_name),
        el('a', { href: `tel:${o.phone}` }, o.phone)),
      el('div', { className: 'queue-file' },
        el('span', { className: 'file-icon', 'aria-hidden': 'true' }, 'PDF'),
        el('div', {}, el('strong', {}, o.file_name), el('span', {}, o.answers.map(a => `${a.q}: ${a.a}`).join(' · ') || 'Print request')))),
    ...(done ? [] : [el('div', { className: 'queue-actions' },
      el('button', { onclick: async () => { await printFile(o); set('Printing'); } }, /\.docx?$/i.test(o.file_path) ? 'Download to print' : 'Print job'),
      el('button', { className: 'alt', onclick: () => finish('Ready for pickup') }, 'Mark ready'),
      el('button', { className: 'text-button', onclick: () => confirm('Decline and delete this file?') && finish('Declined') }, 'Decline'))]));
  return box;
}
function dashboard() {
  $('main').className = 'dashboard';
  $('title').textContent = shop.name;
  const link = new URL('chat.html?s=' + shop.slug, location.href).href;
  const qr = el('div', { id: 'qr' });
  const shopName = el('input', { value: shop.name, maxLength: 60, required: true, 'aria-label': 'Shop name' });
  const profileNote = el('span', { className: 'form-note', 'aria-live': 'polite' });
  const questions = el('textarea', { rows: 6, value: toText(shop.questions) });
  const list = el('div', { className: 'orders-list' });
  const status = el('p', { className: 'orders-status', 'aria-live': 'polite' }, 'Loading recent orders…');
  const empty = el('div', { className: 'empty-state' },
    el('span', { className: 'empty-icon', 'aria-hidden': 'true' }, '↗'),
    el('strong', {}, 'Your queue is clear'),
    el('span', {}, 'New customer orders will show up here.'));
  const downloadQr = el('button', { disabled: true, onclick: () => {
    const canvas = qr.querySelector('canvas');
    if (canvas) el('a', { href: canvas.toDataURL(), download: shop.slug + '-qr.png' }).click();
  } }, 'Loading QR code…');
  list.append(status, empty);
  const profileForm = el('form', { className: 'profile-form' },
    el('label', {}, 'Shop name', shopName),
    el('button', { type: 'submit' }, 'Save profile'),
    profileNote);
  profileForm.onsubmit = async event => {
    event.preventDefault();
    const name = shopName.value.trim();
    if (name.length < 2) {
      profileNote.textContent = 'Use at least 2 characters for your shop name.';
      shopName.focus();
      return;
    }
    profileForm.querySelector('button').disabled = true;
    profileNote.textContent = 'Saving…';
    try {
      must(await db.from('shops').update({ name }).eq('id', shop.id));
      shop.name = name;
      $('title').textContent = name;
      profileNote.textContent = 'Profile saved.';
    } catch (error) {
      profileNote.textContent = error.message || 'Could not save your profile.';
    } finally {
      profileForm.querySelector('button').disabled = false;
    }
  };
  show(
    el('aside', { className: 'shop-sidebar' },
      el('a', { className: 'shop-wordmark', href: 'index.html' }, el('img', { className: 'brand-logo brand-logo-compact', src: 'icon.svg', alt: '' }), 'PrintDesk'),
      el('p', { className: 'sidebar-caption' }, 'Your print counter'),
      el('nav', { className: 'shop-nav', 'aria-label': 'Shop dashboard' },
        el('a', { href: '#profile' }, el('span', {}, '01'), 'Shop profile'),
        el('a', { href: '#sharing' }, el('span', {}, '02'), 'Your QR code'),
        el('a', { href: '#orders' }, el('span', {}, '03'), 'Order queue')),
      el('div', { className: 'sidebar-shop' },
          el('span', { className: 'brand-mark' }, shop.name.slice(0, 1).toUpperCase()),
        el('div', {}, el('strong', {}, shop.name), el('span', {}, 'Shop dashboard')))),
    el('div', { className: 'shop-content' },
      el('section', { className: 'shop-welcome' },
        el('span', { className: 'eyebrow' }, 'SHOP DASHBOARD'),
        el('h1', {}, `Welcome to ${shop.name}`),
        el('p', {}, 'Manage your shop profile, share your order link, and keep an eye on incoming print jobs.')),
      el('div', { className: 'dashboard-grid' },
        el('section', { className: 'shop-panel profile-panel', id: 'profile' },
          el('div', { className: 'panel-heading' }, el('span', { className: 'eyebrow' }, '01 / PROFILE'), el('h2', {}, 'Shop profile')),
          profileForm),
        el('section', { className: 'shop-panel qr-panel', id: 'sharing' },
          el('div', { className: 'panel-heading' }, el('span', { className: 'eyebrow' }, '02 / SHARE'), el('h2', {}, 'Customer QR')),
          el('p', {}, 'Let customers scan to send a document to your shop.'),
          qr, el('a', { className: 'shop-link', href: link }, link), downloadQr),
        el('section', { className: 'shop-panel questions-panel' },
          el('div', { className: 'panel-heading' }, el('span', { className: 'eyebrow' }, 'ORDER SETUP'), el('h2', {}, 'Order questions')),
          el('p', {}, 'Ask customers for print details. Add one question per line; use “Question | choice, choice” for options.'),
          questions,
          el('button', { onclick: async () => {
            try {
              const nextQuestions = toList(questions.value);
              must(await db.from('shops').update({ questions: nextQuestions }).eq('id', shop.id));
              shop.questions = nextQuestions;
              alert('Order questions saved.');
            } catch (error) {
              console.error('Could not save PrintDesk order questions:', error);
              alert(error.message || 'Could not save order questions.');
            }
          } }, 'Save questions')),
        el('section', { className: 'shop-panel orders-panel', id: 'orders' },
          el('div', { className: 'orders-heading' },
            el('div', {}, el('span', { className: 'eyebrow' }, '03 / LIVE QUEUE'), el('h2', {}, 'Incoming orders')),
            el('span', { className: 'live-badge' }, el('span', { className: 'online-dot' }), 'Live')),
          list))));
  loadQRCode().then(QRCode => {
    new QRCode(qr, { text: link, width: 220, height: 220 });
    downloadQr.textContent = 'Download QR';
    downloadQr.disabled = false;
  }).catch(error => {
    console.error('Could not load the PrintDesk QR-code library:', error);
    qr.textContent = 'QR code unavailable. You can still share the shop link above.';
    downloadQr.remove();
  });
  const seen = new Set();
  (async function poll() {
    try {
      const { data, error } = await db.from('orders')
        .select('id,customer_name,phone,file_name,file_path,status,answers,created_at')
        .eq('shop_id', shop.id)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      (data || []).reverse().filter(o => !seen.has(o.id)).forEach(o => {
        seen.add(o.id);
        empty.hidden = true;
        list.append(card(o));
      });
      status.textContent = 'Orders refresh automatically.';
      empty.hidden = seen.size > 0;
    } catch (error) {
      console.error('Could not refresh PrintDesk orders:', error);
      status.textContent = 'Orders could not refresh. Check your connection and try again.';
    }
    setTimeout(poll, document.hidden ? 30000 : 10000);
  })();
}
async function start() {
  $('main').className = 'auth-page';
  show(el('div', { className: 'card auth-card loading-card' },
    el('span', { className: 'spinner', 'aria-hidden': 'true' }),
    el('span', {}, 'Loading your shop…')));
  try {
    const { data: sessionData, error: sessionError } = await db.auth.getSession();
    if (sessionError) throw sessionError;
    const session = sessionData.session;
    if (!session || session.user.is_anonymous) return login();
    const { data, error } = await db.from('shops').select('id,name,slug,questions').eq('owner', session.user.id).maybeSingle();
    if (error) throw error;
    shop = data;
  } catch (error) {
    show(el('div', { className: 'card auth-card error-card' },
      el('h2', {}, 'Could not connect'),
      el('p', {}, error.message || 'Check your connection and try again.'),
      el('button', { onclick: start }, 'Try again')));
    return;
  }
  shop ? dashboard() : createShop();
}
start();
