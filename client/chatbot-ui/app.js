// =============================================
// SmartTicket Chatbot – Frontend App
// =============================================

const API = 'http://localhost:3000/api';

let state = {
  token: localStorage.getItem('st_token') || null,
  user:  JSON.parse(localStorage.getItem('st_user') || 'null'),
  sessionId: 'sess-' + Date.now(),
  isListening: false,
  recognition: null,
  currentQR: null
};

// ── Init ─────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  updateUserUI();
  loadEvents();
  showWelcomeMessage();
  setupTextareaAutoResize();
  setupEnterKey();
});

function setupTextareaAutoResize() {
  const ta = document.getElementById('chatInput');
  ta.addEventListener('input', () => {
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 120) + 'px';
  });
}

function setupEnterKey() {
  document.getElementById('chatInput').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  });
}

// ── Panel Navigation ─────────────────────────
function showPanel(name) {
  ['chat','events','tickets'].forEach(p => {
    document.getElementById(p + 'Panel').classList.toggle('hidden', p !== name);
    document.getElementById('btnShow' + p.charAt(0).toUpperCase() + p.slice(1))
      .classList.toggle('active', p === name);
  });
  if (name === 'tickets') refreshTickets();
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('collapsed');
}

// ── Auth UI ──────────────────────────────────
function updateUserUI() {
  if (state.user) {
    document.getElementById('userName').textContent  = state.user.name;
    document.getElementById('userEmail').textContent = state.user.email;
    document.getElementById('userAvatar').textContent = state.user.name.charAt(0).toUpperCase();
    document.getElementById('authBtn').textContent = '🚪 Logout';
    document.getElementById('authBtn').onclick = logout;
  } else {
    document.getElementById('userName').textContent  = 'Guest';
    document.getElementById('userEmail').textContent = 'Not logged in';
    document.getElementById('userAvatar').textContent = '?';
    document.getElementById('authBtn').textContent = '🔐 Login';
    document.getElementById('authBtn').onclick = openAuthModal;
  }
}

function openAuthModal() {
  document.getElementById('authModal').classList.remove('hidden');
  document.getElementById('loginForm').classList.remove('hidden');
  document.getElementById('registerForm').classList.add('hidden');
  document.getElementById('authTitle').textContent = 'Welcome Back';
  document.getElementById('authSubtitle').textContent = 'Sign in to book tickets';
  clearAuthError();
}

document.getElementById('closeAuthModal').onclick = () => {
  document.getElementById('authModal').classList.add('hidden');
};
document.getElementById('authModal').addEventListener('click', e => {
  if (e.target.id === 'authModal') document.getElementById('authModal').classList.add('hidden');
});

document.getElementById('switchToRegister').onclick = () => {
  document.getElementById('loginForm').classList.add('hidden');
  document.getElementById('registerForm').classList.remove('hidden');
  document.getElementById('authTitle').textContent = 'Create Account';
  document.getElementById('authSubtitle').textContent = 'Join SmartTicket today';
  clearAuthError();
};
document.getElementById('switchToLogin').onclick = () => {
  document.getElementById('registerForm').classList.add('hidden');
  document.getElementById('loginForm').classList.remove('hidden');
  document.getElementById('authTitle').textContent = 'Welcome Back';
  document.getElementById('authSubtitle').textContent = 'Sign in to book tickets';
  clearAuthError();
};

document.getElementById('loginBtn').onclick = async () => {
  const email    = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  if (!email || !password) return showAuthError('Please fill all fields');
  try {
    const res = await fetch(API + '/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) return showAuthError(data.error);
    saveSession(data.token, data.user);
    document.getElementById('authModal').classList.add('hidden');
    appendBotMessage(`✅ Welcome back, *${data.user.name}*! You're now logged in. How can I help you today?`);
  } catch { showAuthError('Connection error. Is the server running?'); }
};

document.getElementById('registerBtn').onclick = async () => {
  const name     = document.getElementById('regName').value.trim();
  const email    = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;
  if (!name || !email || !password) return showAuthError('Please fill all fields');
  try {
    const res = await fetch(API + '/auth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password })
    });
    const data = await res.json();
    if (!res.ok) return showAuthError(data.error);
    saveSession(data.token, data.user);
    document.getElementById('authModal').classList.add('hidden');
    appendBotMessage(`🎉 Account created! Welcome, *${data.user.name}*! Ready to book some tickets?`);
  } catch { showAuthError('Connection error. Is the server running?'); }
};

function saveSession(token, user) {
  state.token = token;
  state.user  = user;
  localStorage.setItem('st_token', token);
  localStorage.setItem('st_user', JSON.stringify(user));
  updateUserUI();
}

function logout() {
  state.token = null;
  state.user  = null;
  localStorage.removeItem('st_token');
  localStorage.removeItem('st_user');
  updateUserUI();
  appendBotMessage('👋 Logged out successfully. Come back soon!');
}

function showAuthError(msg) {
  const el = document.getElementById('authError');
  el.textContent = msg;
  el.classList.remove('hidden');
}
function clearAuthError() { document.getElementById('authError').classList.add('hidden'); }

// ── Chat Core ─────────────────────────────────
function showWelcomeMessage() {
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  appendBotMessage(`${greet}! 👋 Welcome to **SmartTicket** — your AI booking assistant.\n\nI can help you:\n🎫 Book event tickets\n📋 View your bookings\n❌ Cancel tickets\n🔍 Check availability\n\nTry: *"Show me events"* or *"Book 2 tickets for Museum"*`);
}

async function sendMessage() {
  const input = document.getElementById('chatInput');
  const msg = input.value.trim();
  if (!msg) return;
  input.value = '';
  input.style.height = 'auto';

  appendUserMessage(msg);
  showTyping(true);

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (state.token) headers['Authorization'] = 'Bearer ' + state.token;

    const res = await fetch(API + '/chat', {
      method: 'POST',
      headers,
      body: JSON.stringify({ message: msg, sessionId: state.sessionId })
    });
    const data = await res.json();
    showTyping(false);
    state.sessionId = data.sessionId || state.sessionId;
    handleBotResponse(data);
  } catch (err) {
    showTyping(false);
    appendBotMessage('⚠️ Cannot reach the server. Please make sure it\'s running on port 3000.');
  }
}

function sendQuick(text) {
  document.getElementById('chatInput').value = text;
  sendMessage();
}

function clearChat() {
  document.getElementById('chatMessages').innerHTML = '';
  state.sessionId = 'sess-' + Date.now();
  showWelcomeMessage();
}

// ── Response Handler ───────────────────────────
function handleBotResponse(data) {
  const plainText = data.text || data.error || 'Something went wrong.';

  if (data.type === 'events' && data.events) {
    appendBotMessage(plainText);
    data.events.forEach(evt => appendEventCard(evt));
  } else if (data.type === 'tickets' && data.tickets) {
    appendBotMessage(plainText);
    data.tickets.forEach(t => appendTicketCard(t));
  } else if (data.type === 'booking_success' && data.ticket) {
    appendBotMessage(plainText);
    if (data.qrCode) appendQRPreview(data.ticket, data.qrCode);
  } else if (data.type === 'auth_required') {
    appendBotMessage(plainText);
    setTimeout(openAuthModal, 600);
  } else {
    appendBotMessage(plainText);
  }

  // TTS: read aloud if auto-read is enabled
  const autoRead = document.getElementById('vsAutoRead');
  if (autoRead && autoRead.checked) speakText(plainText);

  // Update voice assistant panel reply box if open
  if (!document.getElementById('voiceOverlay').classList.contains('hidden')) {
    setVoiceReply(plainText);
  }
}


// ── Message Rendering ──────────────────────────
function appendUserMessage(text) {
  const msgs = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = 'msg user';
  div.innerHTML = `
    <div class="msg-avatar">👤</div>
    <div>
      <div class="msg-bubble">${escHtml(text)}</div>
      <div class="msg-time">${timeNow()}</div>
    </div>`;
  msgs.appendChild(div);
  scrollBottom();
}

function appendBotMessage(text) {
  const msgs = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = 'msg bot';
  div.innerHTML = `
    <div class="msg-avatar">🤖</div>
    <div>
      <div class="msg-bubble">${formatMarkdown(text)}</div>
      <div class="msg-time">${timeNow()}</div>
    </div>`;
  msgs.appendChild(div);
  scrollBottom();
}

function appendEventCard(evt) {
  const msgs = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = 'msg bot';
  const pct = Math.round((evt.availableSeats / evt.totalSeats) * 100);
  const statusColor = pct > 50 ? '#10b981' : pct > 20 ? '#f59e0b' : '#ef4444';
  div.innerHTML = `
    <div style="width:32px;flex-shrink:0"></div>
    <div class="chat-event-card" style="max-width:300px">
      <div style="display:flex;align-items:center;gap:10px">
        <span class="evt-emoji">${evt.emoji}</span>
        <strong style="font-size:0.95rem">${escHtml(evt.name)}</strong>
      </div>
      <div class="evt-meta">
        <span class="evt-tag">📍 ${escHtml(evt.venue)}</span>
        <span class="evt-tag">💰 ₹${evt.price}</span>
        <span class="evt-tag" style="color:${statusColor}">💺 ${evt.availableSeats} left</span>
      </div>
      <div style="font-size:0.75rem;color:#94a3b8;margin-top:6px">${escHtml(evt.description)}</div>
      <button class="book-btn" onclick="sendQuick('Book tickets for ${evt.name}')">🎫 Book Now</button>
    </div>`;
  msgs.appendChild(div);
  scrollBottom();
}

function appendTicketCard(ticket) {
  const msgs = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = 'msg bot';
  const statusColor = ticket.status === 'confirmed' ? '#10b981' : '#ef4444';
  div.innerHTML = `
    <div style="width:32px;flex-shrink:0"></div>
    <div class="chat-ticket-card" style="max-width:300px" ${ticket.qrCode ? `onclick="openQRModal(${JSON.stringify(ticket).replace(/"/g,'&quot;')})"` : ''}>
      <div class="evt-title">${ticket.eventEmoji} ${escHtml(ticket.eventName)}</div>
      <div class="evt-detail">📅 ${ticket.date} &nbsp;|&nbsp; 🎫 ${ticket.count} ticket(s)</div>
      <div class="evt-detail">💰 Total: ₹${ticket.totalAmount}</div>
      <span class="status-badge ${ticket.status}">${ticket.status === 'confirmed' ? '✅ Confirmed' : '❌ Cancelled'}</span>
      ${ticket.qrCode ? '<div style="font-size:0.7rem;color:#06b6d4;margin-top:6px">📲 Tap to view QR ticket</div>' : ''}
    </div>`;
  msgs.appendChild(div);
  scrollBottom();
}

function appendQRPreview(ticket, qrCode) {
  const msgs = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = 'msg bot';
  div.innerHTML = `
    <div style="width:32px;flex-shrink:0"></div>
    <div style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:14px;cursor:pointer;max-width:200px;text-align:center" onclick="openQRModal(${JSON.stringify(ticket).replace(/"/g,'&quot;')}, '${qrCode}')">
      <div style="background:#fff;padding:10px;border-radius:8px;display:inline-block">
        <img src="${qrCode}" style="width:120px;height:120px;display:block" alt="QR Ticket"/>
      </div>
      <div style="font-size:0.72rem;color:#06b6d4;margin-top:8px">📲 Tap for full ticket</div>
    </div>`;
  msgs.appendChild(div);
  scrollBottom();
}

// ── QR Modal ──────────────────────────────────
function openQRModal(ticket, qrCode) {
  if (!qrCode && ticket.qrCode) qrCode = ticket.qrCode;
  if (!qrCode) return;
  document.getElementById('qrCodeImg').src = qrCode;
  document.getElementById('qrTicketInfo').innerHTML = `
    <strong>${ticket.eventEmoji || '🎫'} ${ticket.eventName}</strong><br/>
    📅 ${ticket.date}<br/>
    🎫 ${ticket.count} ticket(s) &nbsp;|&nbsp; 💰 ₹${ticket.totalAmount}<br/>
    🔖 ID: ${(ticket.id||'').slice(0,12)}...`;
  state.currentQR = { ticket, qrCode };
  document.getElementById('qrModal').classList.remove('hidden');
}

document.getElementById('closeQRModal').onclick = () => document.getElementById('qrModal').classList.add('hidden');
document.getElementById('qrModal').addEventListener('click', e => {
  if (e.target.id === 'qrModal') document.getElementById('qrModal').classList.add('hidden');
});

document.getElementById('downloadQR').onclick = () => {
  if (!state.currentQR) return;
  const a = document.createElement('a');
  a.href = state.currentQR.qrCode;
  a.download = `ticket-${state.currentQR.ticket.eventName.replace(/\s+/g,'-')}.png`;
  a.click();
};

// ── Events Panel ──────────────────────────────
async function loadEvents() {
  try {
    const res = await fetch(API + '/events');
    const events = await res.json();
    const grid = document.getElementById('eventsGrid');
    grid.innerHTML = '';
    events.forEach(evt => {
      const card = document.createElement('div');
      card.className = 'event-card';
      const pct = Math.round((evt.availableSeats / evt.totalSeats) * 100);
      const statusColor = pct > 50 ? '#10b981' : pct > 20 ? '#f59e0b' : '#ef4444';
      card.innerHTML = `
        <div class="event-card-emoji">${evt.emoji}</div>
        <h3>${escHtml(evt.name)}</h3>
        <p>${escHtml(evt.description)}</p>
        <div class="event-card-meta">
          <span>📍 ${escHtml(evt.venue)}</span>
          <span>🕐 ${escHtml(evt.timings)}</span>
          <span style="color:${statusColor}">💺 ${evt.availableSeats}/${evt.totalSeats} seats</span>
        </div>
        <div class="event-card-footer">
          <div>
            <div class="price-tag">₹${evt.price}<span style="font-size:0.7rem;font-weight:400;color:#94a3b8">/ticket</span></div>
          </div>
          <button class="book-now-btn" onclick="bookFromCard('${evt.name}')">🎫 Book Now</button>
        </div>`;
      grid.appendChild(card);
    });
  } catch {
    document.getElementById('eventsGrid').innerHTML = '<div class="loading-spinner">⚠️ Could not load events. Is the server running?</div>';
  }
}

function bookFromCard(name) {
  showPanel('chat');
  setTimeout(() => {
    document.getElementById('chatInput').value = `Book tickets for ${name}`;
    sendMessage();
  }, 200);
}

// ── Tickets Panel ─────────────────────────────
async function refreshTickets() {
  const list = document.getElementById('ticketsList');
  if (!state.token) {
    list.innerHTML = `<div class="empty-state"><span>🔒</span><p>Please log in to view your tickets.</p><button class="btn-primary btn-sm" onclick="openAuthModal()">Login</button></div>`;
    return;
  }
  list.innerHTML = '<div class="empty-state"><span>⌛</span><p>Loading...</p></div>';
  try {
    const res = await fetch(API + '/tickets', { headers: { 'Authorization': 'Bearer ' + state.token } });
    const tickets = await res.json();
    if (!tickets.length) {
      list.innerHTML = `<div class="empty-state"><span>🎫</span><p>No bookings yet.<br/>Chat to book tickets!</p><button class="btn-primary btn-sm" onclick="showPanel('chat')">Start Booking</button></div>`;
      return;
    }
    list.innerHTML = '';
    tickets.forEach(t => {
      const card = document.createElement('div');
      card.className = `ticket-card ${t.status === 'cancelled' ? 'cancelled' : ''}`;
      card.innerHTML = `
        <div class="ticket-emoji">${t.eventEmoji}</div>
        <div class="ticket-info">
          <h3>${escHtml(t.eventName)}</h3>
          <div class="ticket-meta">
            📍 ${escHtml(t.eventVenue)}<br/>
            📅 ${t.date}<br/>
            🎫 ${t.count} ticket(s)
          </div>
          <div class="ticket-price">₹${t.totalAmount}</div>
          <span class="status-badge ${t.status}">${t.status === 'confirmed' ? '✅ Confirmed' : '❌ Cancelled'}</span>
        </div>
        <div class="ticket-actions">
          ${t.qrCode ? `<button class="btn-qr" onclick='openQRModal(${JSON.stringify(t)}, "${t.qrCode}")'>📲 QR</button>` : ''}
          ${t.status === 'confirmed' ? `<button class="btn-cancel-ticket" onclick="cancelTicket('${t.id}')">❌ Cancel</button>` : ''}
        </div>`;
      list.appendChild(card);
    });
  } catch {
    list.innerHTML = '<div class="empty-state"><span>⚠️</span><p>Error loading tickets.</p></div>';
  }
}

async function cancelTicket(ticketId) {
  if (!confirm('Cancel this ticket? This cannot be undone.')) return;
  try {
    const res = await fetch(API + `/tickets/cancel/${ticketId}`, {
      method: 'POST', headers: { 'Authorization': 'Bearer ' + state.token }
    });
    const data = await res.json();
    if (res.ok) { refreshTickets(); alert('✅ Ticket cancelled. Refund in 3-5 business days.'); }
    else alert('Error: ' + data.error);
  } catch { alert('Connection error.'); }
}

// ════════════════════════════════════════
// VOICE ASSISTANT ENGINE
// ════════════════════════════════════════

const va = {
  isOpen: false,
  isListening: false,
  isSpeaking: false,
  recognition: null,
  synth: window.speechSynthesis,
  speed: 1,
  pitch: 1
};

// ── Text-to-Speech ────────────────────────
function speakText(rawText) {
  if (!va.synth) return;
  const clean = rawText
    .replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1')
    .replace(/_(.+?)_/g, '$1').replace(/`(.+?)`/g, '$1')
    .replace(/https?:\/\/\S+/g, '').trim();
  if (!clean) return;
  va.synth.cancel();
  const utt = new SpeechSynthesisUtterance(clean);
  utt.rate  = va.speed;
  utt.pitch = va.pitch;
  utt.lang  = 'en-IN';
  utt.onstart = () => {
    va.isSpeaking = true;
    document.getElementById('speakingBar').classList.remove('hidden');
    scrollBottom();
    if (va.isOpen) setOrbState('speaking');
  };
  utt.onend = utt.onerror = () => {
    va.isSpeaking = false;
    document.getElementById('speakingBar').classList.add('hidden');
    if (va.isOpen) { setOrbState('idle'); startVoiceListening(); }
  };
  va.synth.speak(utt);
}

function stopSpeaking() {
  va.synth && va.synth.cancel();
  va.isSpeaking = false;
  document.getElementById('speakingBar').classList.add('hidden');
  if (va.isOpen) setOrbState('idle');
}

// ── TTS header toggle ─────────────────────
function toggleAutoRead() {
  const cb  = document.getElementById('vsAutoRead');
  const btn = document.getElementById('ttsToggleBtn');
  cb.checked = !cb.checked;
  btn.classList.toggle('active', cb.checked);
  btn.title = cb.checked ? 'Voice replies ON' : 'Voice replies OFF';
  if (!cb.checked) stopSpeaking();
}

// ── Voice Settings sliders ────────────────
function updateVoiceSettings() {
  va.speed = parseFloat(document.getElementById('vsSpeed').value);
  va.pitch = parseFloat(document.getElementById('vsPitch').value);
  document.getElementById('vsSpeedVal').textContent = va.speed.toFixed(1) + 'x';
  document.getElementById('vsPitchVal').textContent = va.pitch.toFixed(1) + 'x';
  const cb  = document.getElementById('vsAutoRead');
  document.getElementById('ttsToggleBtn').classList.toggle('active', cb.checked);
}

// ── Orb visual state ──────────────────────
function setOrbState(orbState) {
  const orb    = document.getElementById('voiceOrb');
  const core   = document.getElementById('voiceOrbCore');
  const status = document.getElementById('voiceStatus');
  const wave   = document.getElementById('voiceWaveform');
  const btn    = document.getElementById('voiceOrbBtn');
  orb.className    = 'voice-orb ' + orbState;
  status.className = 'voice-status ' + orbState;
  wave.classList.toggle('active', orbState !== 'idle');
  if (orbState === 'idle')      { core.textContent='🎤'; status.textContent='Tap to speak';   btn.textContent='🎤 Tap to Speak';    btn.classList.remove('active'); }
  if (orbState === 'listening') { core.textContent='👂'; status.textContent='Listening...';   btn.textContent='⏹ Stop';             btn.classList.add('active'); }
  if (orbState === 'speaking')  { core.textContent='🔊'; status.textContent='Speaking...';    btn.textContent='⏹ Stop Speaking';   btn.classList.remove('active'); }
}

function setVoiceReply(text) {
  const el = document.getElementById('voiceBotReply');
  const clean = text.replace(/\*\*?(.+?)\*\*?/g, '$1').replace(/_(.+?)_/g, '$1');
  el.textContent = clean.length > 200 ? clean.slice(0, 200) + '...' : clean;
  el.classList.add('visible');
}

function setVoiceTranscript(t) {
  document.getElementById('voiceTranscript').textContent = t ? '"' + t + '"' : '';
}

// ── Open / Close ──────────────────────────
function openVoiceAssistant() {
  document.getElementById('voiceOverlay').classList.remove('hidden');
  document.getElementById('voiceBotReply').classList.remove('visible');
  document.getElementById('voiceTranscript').textContent = '';
  va.isOpen = true;
  setOrbState('idle');
  const h = new Date().getHours();
  const g = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  speakText(g + '! I am your BookEasy voice assistant. Tap the orb and ask me — show events, or book tickets for Museum.');
}

function closeVoiceAssistant() {
  stopSpeaking();
  stopVoiceListening();
  document.getElementById('voiceOverlay').classList.add('hidden');
  va.isOpen = false;
}

document.getElementById('voiceOverlay').addEventListener('click', e => {
  if (e.target.id === 'voiceOverlay') closeVoiceAssistant();
});
document.getElementById('voiceOrb').addEventListener('click', toggleVoiceOrb);

function toggleVoiceOrb() {
  if (va.isSpeaking)  { stopSpeaking(); return; }
  if (va.isListening) { stopVoiceListening(); return; }
  startVoiceListening();
}

// ── Speech Recognition ────────────────────
function startVoiceListening() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { setVoiceReply('Voice not supported. Please use Chrome or Edge.'); return; }
  const recog = new SR();
  recog.lang = 'en-IN';
  recog.interimResults = true;
  recog.maxAlternatives = 1;
  va.recognition = recog;
  va.isListening = true;
  setOrbState('listening');
  recog.onresult = e => {
    const transcript = Array.from(e.results).map(r => r[0].transcript).join('');
    setVoiceTranscript(transcript);
    if (e.results[e.results.length - 1].isFinal) {
      va.isListening = false;
      recog.stop();
      setOrbState('idle');
      document.getElementById('chatInput').value = transcript;
      sendMessage();
    }
  };
  recog.onerror = () => { va.isListening = false; setOrbState('idle'); };
  recog.onend   = () => { va.isListening = false; };
  recog.start();
}

function stopVoiceListening() {
  va.recognition && va.recognition.stop();
  va.isListening = false;
  setOrbState('idle');
}

// ── Inline mic button (chat input) ────────
function toggleVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { alert('Voice not supported. Try Chrome!'); return; }
  const micBtn = document.getElementById('micBtn');
  if (state.isListening) {
    state.recognition && state.recognition.stop();
    state.isListening = false;
    micBtn.classList.remove('listening');
    micBtn.textContent = '🎤';
    return;
  }
  const recog = new SR();
  recog.lang = 'en-IN'; recog.interimResults = false; recog.maxAlternatives = 1;
  state.recognition = recog; state.isListening = true;
  micBtn.classList.add('listening'); micBtn.textContent = '⏹️';
  recog.start();
  recog.onresult = e => {
    document.getElementById('chatInput').value = e.results[0][0].transcript;
    state.isListening = false; micBtn.classList.remove('listening'); micBtn.textContent = '🎤';
    sendMessage();
  };
  recog.onerror = recog.onend = () => {
    state.isListening = false; micBtn.classList.remove('listening'); micBtn.textContent = '🎤';
  };
}


// ── UI Helpers ────────────────────────────────
function showTyping(show) {
  document.getElementById('typingIndicator').classList.toggle('hidden', !show);
  if (show) scrollBottom();
}

function scrollBottom() {
  const msgs = document.getElementById('chatMessages');
  requestAnimationFrame(() => { msgs.scrollTop = msgs.scrollHeight; });
}

function timeNow() {
  return new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

function escHtml(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function formatMarkdown(text) {
  return escHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<strong>$1</strong>')
    .replace(/_(.+?)_/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>')
    .replace(/\n/g, '<br/>');
}
