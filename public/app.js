const $ = (id) => document.getElementById(id);
let token = localStorage.getItem('token');
let user = null;
let chatId = null;
let mode = 'login';
let busy = false;

async function api(path, method = 'GET', body) {
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) { logout(); }
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

/* ---------- auth ---------- */
function setMode(m) {
  mode = m;
  $('tabLogin').classList.toggle('active', m === 'login');
  $('tabReg').classList.toggle('active', m === 'register');
  $('name').hidden = m === 'login';
  $('authBtn').textContent = m === 'login' ? 'Log in' : 'Create account';
  $('authErr').textContent = '';
}
$('tabLogin').onclick = () => setMode('login');
$('tabReg').onclick = () => setMode('register');

$('authBtn').onclick = async () => {
  $('authErr').textContent = '';
  try {
    const body = { email: $('email').value, password: $('password').value };
    if (mode === 'register') body.name = $('name').value;
    const data = await api('/auth/' + mode, 'POST', body);
    token = data.token; user = data.user;
    localStorage.setItem('token', token);
    showApp();
  } catch (e) { $('authErr').textContent = e.message; }
};
$('password').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('authBtn').click(); });

function logout() {
  token = null; user = null; chatId = null;
  localStorage.removeItem('token');
  $('appView').hidden = true; $('authView').hidden = false;
}
$('logout').onclick = logout;

async function showApp() {
  $('authView').hidden = true; $('appView').hidden = false;
  $('who').textContent = user ? 'Hi, ' + user.name : '';
  newChat();
  loadChats();
}

/* ---------- chats ---------- */
async function loadChats() {
  const { chats } = await api('/chat');
  const ul = $('chatList'); ul.innerHTML = '';
  chats.forEach((c) => {
    const li = document.createElement('li');
    if (c._id === chatId) li.className = 'active';
    const t = document.createElement('span'); t.textContent = c.title;
    const del = document.createElement('button'); del.textContent = '✕'; del.setAttribute('aria-label', 'Delete chat');
    del.onclick = async (e) => {
      e.stopPropagation();
      await api('/chat/' + c._id, 'DELETE');
      if (chatId === c._id) newChat();
      loadChats();
    };
    li.append(t, del);
    li.onclick = () => openChat(c._id);
    ul.appendChild(li);
  });
}

function newChat() {
  chatId = null; $('messages').innerHTML = ''; $('empty').hidden = false;
  $('sidebar').classList.remove('open');
}
$('newChat').onclick = () => { newChat(); loadChats(); };

async function openChat(id) {
  const { chat } = await api('/chat/' + id);
  chatId = chat._id; $('messages').innerHTML = ''; $('empty').hidden = true;
  chat.messages.forEach((m) => addMsg(m.role, m.content, m.emergency));
  $('sidebar').classList.remove('open');
  loadChats();
}

function addMsg(role, text, emergency) {
  const d = document.createElement('div');
  d.className = 'msg ' + role + (emergency && role === 'assistant' ? ' emergency' : '');
  d.textContent = text;
  const box = $('messages'); box.appendChild(d); box.scrollTop = box.scrollHeight;
  return d;
}

async function send(text) {
  text = (text ?? $('input').value).trim();
  if (!text || busy) return;
  busy = true; $('send').disabled = true;
  $('empty').hidden = true; $('input').value = ''; autoGrow();
  addMsg('user', text);
  const typing = addMsg('assistant', 'MediMate soch raha hai…'); typing.classList.add('typing');
  try {
    const data = await api('/chat', 'POST', { chatId, message: text });
    chatId = data.chatId;
    typing.remove();
    addMsg('assistant', data.reply, data.emergency);
    loadChats();
  } catch (e) {
    typing.textContent = e.message;
  } finally { busy = false; $('send').disabled = false; $('input').focus(); }
}
$('send').onclick = () => send();
$('input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
});
function autoGrow() { const i = $('input'); i.style.height = 'auto'; i.style.height = Math.min(i.scrollHeight, 140) + 'px'; }
$('input').addEventListener('input', autoGrow);
document.querySelectorAll('.chips button').forEach((b) => (b.onclick = () => send(b.textContent)));
$('menu').onclick = () => $('sidebar').classList.toggle('open');

/* ---------- profile ---------- */
$('profileBtn').onclick = () => {
  const p = (user && user.profile) || {};
  $('pAge').value = p.age || ''; $('pGender').value = p.gender || '';
  $('pAllergies').value = p.allergies || ''; $('pConditions').value = p.conditions || '';
  $('profileDlg').showModal();
};
$('pCancel').onclick = () => $('profileDlg').close();
$('pSave').onclick = async () => {
  const data = await api('/auth/profile', 'PUT', {
    age: Number($('pAge').value) || undefined, gender: $('pGender').value,
    allergies: $('pAllergies').value, conditions: $('pConditions').value
  });
  user = data.user; $('profileDlg').close();
};

/* ---------- boot ---------- */
(async () => {
  if (!token) return;
  try { user = (await api('/auth/me')).user; showApp(); } catch { logout(); }
})();
