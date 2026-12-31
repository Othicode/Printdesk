let shop, me;
let progressLabel, progressBar, progressFill, progressTotal = 0;

const bar = (...kids) => {
  const composer = $('bar');
  composer.hidden = !kids.length;
  composer.replaceChildren(...kids);
  const last = $('main').lastElementChild;
  if (kids.length && last && last.classList.contains('message-row')) {
    last.style.scrollMarginBottom = `${composer.getBoundingClientRect().height + 16}px`;
    requestAnimationFrame(() => last.scrollIntoView({ behavior: 'smooth', block: 'end' }));
  }
};

function say(text, mine = false, className = '') {
  const row = el('div', { className: `message-row${mine ? ' mine' : ''}` });
  if (!mine) row.append(el('span', { className: 'bot-avatar', 'aria-hidden': 'true' }, 'P'));
  const message = el('div', {
    className: `msg${mine ? ' me' : ''}${className ? ` ${className}` : ''}`
  }, text);
  if (!mine) message.setAttribute('aria-live', 'polite');
  row.append(message);
  const composer = $('bar');
  if (!composer.hidden) row.style.scrollMarginBottom = `${composer.getBoundingClientRect().height + 16}px`;
  $('main').append(row);
  message.scrollIntoView({ behavior: 'smooth', block: 'end' });
  return message;
}

function setProgress(step, label) {
  if (!progressBar) return;
  progressLabel.textContent = `${label} · ${step} of ${progressTotal}`;
  progressBar.setAttribute('aria-valuenow', String(step));
  progressFill.style.width = `${Math.round(step / progressTotal * 100)}%`;
}

function startProgress(total) {
  progressTotal = total;
  progressLabel = el('span', { className: 'chat-progress-label' });
  progressFill = el('span', { className: 'chat-progress-fill' });
  progressBar = el('div', {
    className: 'chat-progress-track',
    role: 'progressbar',
  }, progressFill);
  progressBar.setAttribute('aria-label', 'Order setup progress');
  progressBar.setAttribute('aria-valuemin', '0');
  progressBar.setAttribute('aria-valuemax', String(total));
  progressBar.setAttribute('aria-valuenow', '0');
  const initials = shop.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  $('main').replaceChildren(
    el('section', { className: 'customer-shop-heading' },
      el('span', { className: 'shop-avatar', 'aria-hidden': 'true' }, initials),
      el('div', {}, el('h1', {}, shop.name), el('p', {}, 'Send a document to print')),
      el('span', { className: 'shop-online' }, el('span', { className: 'online-dot' }), 'Order online')),
    el('section', { className: 'chat-progress' },
      el('div', { className: 'chat-progress-heading' },
        el('span', { className: 'eyebrow' }, 'YOUR PRINT ORDER'),
        progressLabel),
      progressBar)
  );
}

function ask(question, options = [], type = 'text') {
  say(question);
  return new Promise(resolve => {
    const answer = value => {
      bar();
      say(value, true);
      resolve(value);
    };

    if (options.length) {
      const choices = el('div', { className: 'chips', role: 'group' },
        ...options.map(option => el('button', { type: 'button', onclick: () => answer(option) }, option)));
      choices.setAttribute('aria-label', question);
      return bar(choices);
    }

    const input = el('input', {
      type,
      placeholder: type === 'tel' ? 'Your phone number' : 'Type your answer',
      maxLength: 200,
      required: true
    });
    input.setAttribute('aria-label', question);
    const form = el('form', { className: 'chat-form' }, input, el('button', {}, 'Send'));
    form.onsubmit = event => {
      event.preventDefault();
      if (input.value.trim()) answer(input.value.trim());
      else input.focus();
    };
    bar(form);
    input.focus();
  });
}

function askFile() {
  say('Choose the document or photo you want printed.');
  return new Promise(resolve => {
    const input = el('input', {
      type: 'file',
      accept: '.pdf,.jpg,.jpeg,.png,.doc,.docx'
    });
    input.setAttribute('aria-label', 'Choose a PDF, photo, or Word document');
    const hint = el('span', { className: 'file-hint' }, 'PDF, JPG, PNG, DOC or DOCX · Up to 20 MB');
    input.onchange = () => {
      const file = input.files[0];
      if (!file) return;
      if (file.size > 20 * 1024 * 1024) {
        say('That file is over 20 MB. Choose a smaller file to continue.');
        input.value = '';
        return;
      }
      bar();
      say(file.name, true);
      resolve(file);
    };
    bar(el('div', { className: 'file-picker' }, input, hint));
  });
}

async function order(name, phone) {
  const total = 5 + shop.questions.length;
  let step = 3;
  setProgress(step, 'Choose a file');
  const file = await askFile();
  const answers = [];

  for (const question of shop.questions) {
    step += 1;
    setProgress(step, 'Order details');
    answers.push({ q: question.q, a: await ask(question.q, question.options) });
  }

  step += 1;
  setProgress(step, 'Final note');
  answers.push({ q: 'Note', a: await ask('Any other instruction? Type "no" if none.') });
  setProgress(total, 'Sending your order');

  const statusMessage = say('Uploading your file and sending the order…', false, 'message-pending');
  let uploadedPath;
  let uploadComplete = false;
  let orderData;
  try {
    const extension = file.name.split('.').pop().toLowerCase();
    uploadedPath = `${shop.id}/${me}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await db.storage.from('files').upload(uploadedPath, file);
    if (uploadError) throw uploadError;
    uploadComplete = true;

    const { data, error } = await db.from('orders')
      .insert({
        shop_id: shop.id,
        customer_name: name,
        phone,
        file_path: uploadedPath,
        file_name: file.name,
        answers
      })
      .select()
      .single();
    if (error) throw error;
    if (!data) throw new Error('The order was not returned after submission.');
    orderData = data;
  } catch (error) {
    console.error('Could not send the PrintDesk order:', error);
    if (uploadComplete) {
      try {
        const { error: cleanupError } = await db.storage.from('files').remove([uploadedPath]);
        if (cleanupError) throw cleanupError;
      } catch (cleanupError) {
        console.error('Could not remove the incomplete PrintDesk upload:', cleanupError);
      }
    }
    statusMessage.classList.remove('message-pending');
    statusMessage.textContent = 'Could not send your order. Check your connection, then try again.';
    bar(el('button', { type: 'button', onclick: () => { bar(); order(name, phone); } }, 'Try again'));
    return;
  }

  statusMessage.classList.remove('message-pending');
  statusMessage.textContent = `${file.name} was sent to ${shop.name}.`;
  setProgress(total, 'Order sent');
  const trackingMessage = say('We’ll post updates here while the shop prepares your order.');
  let finished = false;

  const checkStatus = async () => {
    try {
      const { data: current, error: statusError } = await db.from('orders')
        .select('status')
        .eq('id', orderData.id)
        .single();
      if (statusError) throw statusError;
      if (current && current.status !== 'Received') {
        trackingMessage.textContent = `${file.name}: ${current.status}`;
      }
      if (current && ['Ready for pickup', 'Declined'].includes(current.status)) finished = true;
    } catch (error) {
      console.error('Could not check the PrintDesk order status:', error);
      trackingMessage.textContent = 'Your order was sent, but its latest status could not be checked. We’ll try again.';
    }
    if (!finished) setTimeout(checkStatus, document.hidden ? 30000 : 10000);
  };
  setTimeout(checkStatus, 8000);
  bar(el('button', { type: 'button', onclick: () => { bar(); order(name, phone); } }, 'Send another file'));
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
  if (error) {
    console.error('Could not load the PrintDesk shop:', error);
    return say('Could not connect to this shop. Check your connection and try again.');
  }
  shop = data;
  if (!shop) return say('Shop not found. Check the link.');
  document.body.classList.add('customer-view');
  shop.questions = Array.isArray(shop.questions)
    ? shop.questions.filter(question => question && typeof question.q === 'string' && question.q.trim())
      .map(question => ({
        q: question.q.trim(),
        options: Array.isArray(question.options) ? question.options.filter(option => typeof option === 'string' && option.trim()) : []
      }))
    : [];
  $('title').textContent = shop.name;

  let session;
  try {
    const { data: sessionData, error: sessionError } = await db.auth.getSession();
    if (sessionError) throw sessionError;
    session = sessionData.session;
    if (!session) {
      const { data: anonymousData, error: anonymousError } = await db.auth.signInAnonymously();
      if (anonymousError) throw anonymousError;
      session = anonymousData.session;
    }
    if (!session || !session.user || !session.user.id) throw new Error('Customer session did not include a user.');
  } catch (error) {
    console.error('Could not start a PrintDesk customer session:', error);
    return say('Could not start a secure session. Check your connection and refresh the page.');
  }
  me = session.user.id;

  let saved = {};
  try {
    saved = JSON.parse(localStorage.pdCustomer || '{}');
  } catch {
    console.warn('Saved PrintDesk customer details could not be read.');
  }

  const nameSaved = typeof saved.name === 'string' && saved.name.trim();
  const phoneSaved = typeof saved.phone === 'string' && saved.phone.trim();
  const total = 5 + shop.questions.length;
  startProgress(total);
  say(`Welcome to ${shop.name}. I’ll help you prepare your print order.`);

  setProgress(1, 'Your name');
  const name = nameSaved ? saved.name.trim() : (await ask('What name should we put on the order?')).slice(0, 60);
  setProgress(2, 'Your phone number');
  const phone = phoneSaved ? saved.phone.trim() : (await ask('What phone number can the shop use to contact you?', [], 'tel')).slice(0, 20);
  try {
    localStorage.pdCustomer = JSON.stringify({ name, phone });
  } catch (error) {
    console.warn('PrintDesk could not save customer details on this device:', error);
  }

  await order(name, phone);
})();
