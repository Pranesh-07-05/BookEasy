// =============================================
// Rule-Based NLP Chatbot Service
// Handles intent detection + entity extraction
// + multi-turn state machine conversations
// =============================================

const store = require('../config/store');
const paymentService = require('./paymentService');
const { v4: uuidv4 } = require('uuid');
const QRCode = require('qrcode');

// ── Intent Patterns ─────────────────────────
const INTENTS = {
  greet:              /\b(hello|hi|hey|good\s*(morning|evening|afternoon)|namaste|hola|howdy|sup)\b/i,
  list_events:        /\b(show|list|what|available|see|display|tell|browse)\b.{0,20}\b(event|show|exhibit|tour|program|activity|attraction|place)\b|\bevents?\b|\bwhat'?s? (on|available|happening)\b/i,
  book_ticket:        /\b(book|reserve|buy|purchase|get|want|need|i'?d like)\b.{0,20}\b(ticket|seat|entry|pass|spot)\b|\bbook\b.{0,10}\b(for|to|at)\b/i,
  cancel_ticket:      /\b(cancel|refund|delete|remove|void)\b.{0,15}\b(ticket|booking|reservation|order)\b/i,
  check_availability: /\b(available|availability|seats?\s+left|any\s+seat|space|capacity|how many seats|is there\s+room)\b/i,
  show_tickets:       /\b(my|show|view|see|display|list)\b.{0,10}\b(ticket|booking|reservation|order)\b|\bmy bookings?\b|\bshow me my\b/i,
  help:               /\b(help|what can you do|commands|guide|how|assist|options|menu|support)\b/i,
  confirm:            /^\s*(yes|yeah|yep|yup|confirm|ok|okay|sure|proceed|go ahead|do it|absolutely|definitely)\s*$/i,
  deny:               /^\s*(no|nope|nah|cancel|stop|exit|quit|back|never mind|nevermind|dont|don'?t)\s*$/i,
  thanks:             /\b(thank|thanks|thank you|thx|ty|great|awesome|perfect|nice)\b/i
};

// ── Entity Extractors ────────────────────────
function extractEventName(text) {
  const events = store.getAllEvents();
  const lower = text.toLowerCase();
  // Try to find event name or category in text
  for (const evt of events) {
    if (lower.includes(evt.name.toLowerCase())) return evt;
    if (lower.includes(evt.category.toLowerCase())) return evt;
    // Try first word of event name
    const firstWord = evt.name.split(' ')[0].toLowerCase();
    if (firstWord.length > 3 && lower.includes(firstWord)) return evt;
  }
  return null;
}

function extractCount(text) {
  // Number words
  const words = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const lower = text.toLowerCase();
  for (const [word, num] of Object.entries(words)) {
    if (new RegExp(`\\b${word}\\b`).test(lower)) return num;
  }
  // Digit
  const match = text.match(/\b([1-9][0-9]?)\b/);
  return match ? parseInt(match[1]) : null;
}

function extractDate(text) {
  const lower = text.toLowerCase();
  const today = new Date();
  
  if (/\btoday\b/.test(lower)) return formatDate(today);
  if (/\btomorrow\b/.test(lower)) {
    const d = new Date(today); d.setDate(d.getDate() + 1); return formatDate(d);
  }
  if (/\bday after tomorrow\b/.test(lower)) {
    const d = new Date(today); d.setDate(d.getDate() + 2); return formatDate(d);
  }
  if (/\bnext week\b/.test(lower)) {
    const d = new Date(today); d.setDate(d.getDate() + 7); return formatDate(d);
  }
  // Day names
  const days = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
  for (let i = 0; i < days.length; i++) {
    if (lower.includes(days[i])) {
      const d = new Date(today);
      const diff = (i - d.getDay() + 7) % 7 || 7;
      d.setDate(d.getDate() + diff);
      return formatDate(d);
    }
  }
  // Month name patterns: "May 1", "1st May", "01/05"
  const monthNames = ['january','february','march','april','may','june','july','august','september','october','november','december'];
  for (let m = 0; m < monthNames.length; m++) {
    const re = new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?\\s+${monthNames[m]}|${monthNames[m]}\\s+(\\d{1,2})`, 'i');
    const match = text.match(re);
    if (match) {
      const day = parseInt(match[1] || match[2]);
      const year = today.getFullYear();
      const d = new Date(year, m, day);
      if (d < today) d.setFullYear(year + 1);
      return formatDate(d);
    }
  }
  // dd/mm/yyyy or dd-mm-yyyy
  const dmyMatch = text.match(/(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1]);
    const month = parseInt(dmyMatch[2]) - 1;
    const year = dmyMatch[3] ? parseInt(dmyMatch[3]) : today.getFullYear();
    return formatDate(new Date(year, month, day));
  }
  return null;
}

function formatDate(d) {
  return d.toISOString().split('T')[0]; // YYYY-MM-DD
}

function formatDateDisplay(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

// ── QR Code Generator ────────────────────────
async function generateQR(ticket) {
  const data = JSON.stringify({
    id: ticket.id,
    event: ticket.eventName,
    date: ticket.date,
    count: ticket.count,
    status: ticket.status
  });
  return await QRCode.toDataURL(data, { width: 200, margin: 1, color: { dark: '#000', light: '#fff' } });
}

// ── Response Helpers ─────────────────────────
function eventCard(evt) {
  return `${evt.emoji} *${evt.name}*\n📍 ${evt.venue} | 💰 ₹${evt.price}/ticket | 💺 ${evt.availableSeats} seats left`;
}

// ── Session Store ─────────────────────────────
const sessions = new Map();

function getSession(sessionId) {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, { state: 'idle', context: {}, history: [] });
  }
  return sessions.get(sessionId);
}

function resetSession(sessionId) {
  sessions.set(sessionId, { state: 'idle', context: {}, history: [] });
}

// ── Intent Detection ─────────────────────────
function detectIntent(text, session) {
  // State-aware overrides
  if (session.state !== 'idle') {
    if (INTENTS.confirm.test(text)) return 'confirm';
    if (INTENTS.deny.test(text)) return 'deny';
  }
  for (const [intent, pattern] of Object.entries(INTENTS)) {
    if (pattern.test(text)) return intent;
  }
  return 'unknown';
}

// ── Main Message Processor ───────────────────
async function processMessage(message, sessionId, userId) {
  const session = getSession(sessionId);
  const intent = detectIntent(message, session);
  const event = extractEventName(message);
  const count = extractCount(message);
  const date  = extractDate(message);

  // Merge extracted entities into context
  if (event) session.context.event = event;
  if (count) session.context.count = count;
  if (date)  session.context.date  = date;

  // ── State Machine ────────────────────────
  if (session.state !== 'idle') {
    return await handleStatefulMessage(message, intent, session, sessionId, userId);
  }

  // ── Idle State Intent Routing ─────────────
  switch (intent) {
    case 'greet':       return handleGreet(userId);
    case 'list_events': return handleListEvents();
    case 'book_ticket': return await handleBookTicket(session, sessionId, userId);
    case 'cancel_ticket': return handleCancelInit(session, sessionId, userId);
    case 'show_tickets': return await handleShowTickets(userId);
    case 'check_availability': return handleCheckAvailability(session);
    case 'help':        return handleHelp();
    case 'thanks':      return { text: "You're welcome! 😊 Is there anything else I can help you with?", type: 'text' };
    default:            return handleUnknown();
  }
}

// ── Stateful Message Handler ─────────────────
async function handleStatefulMessage(message, intent, session, sessionId, userId) {
  if (intent === 'deny') {
    resetSession(sessionId);
    return { text: '❌ Alright, I\'ve cancelled that. How else can I help you?', type: 'text' };
  }

  switch (session.state) {
    case 'awaiting_event': {
      if (!session.context.event) {
        return { text: '❓ I couldn\'t find that event. Please try:\n' + store.getAllEvents().map(e => `• ${e.emoji} ${e.name}`).join('\n'), type: 'text' };
      }
      session.state = 'awaiting_date';
      if (session.context.date) {
        session.state = 'awaiting_count';
        return { text: `📅 Great! You chose *${session.context.event.name}* on *${formatDateDisplay(session.context.date)}*.\nHow many tickets do you need? (1-10)`, type: 'text' };
      }
      return { text: `🎉 Great choice! *${session.context.event.name}* at ${session.context.event.venue}.\n📅 What date would you like to visit?\n_(e.g., tomorrow, May 5th, next Monday)_`, type: 'text' };
    }

    case 'awaiting_date': {
      if (!session.context.date) {
        return { text: '📅 I didn\'t catch the date. Please try:\n• "tomorrow"\n• "May 5th"\n• "next Monday"\n• "15/05"', type: 'text' };
      }
      session.state = 'awaiting_count';
      return { text: `✅ Date set: *${formatDateDisplay(session.context.date)}*\nHow many tickets do you need? (1-10)`, type: 'text' };
    }

    case 'awaiting_count': {
      if (!session.context.count) {
        return { text: '🎫 How many tickets? Please enter a number between 1 and 10.', type: 'text' };
      }
      if (session.context.count > 10) {
        return { text: '⚠️ Maximum 10 tickets per booking. How many would you like?', type: 'text' };
      }
      const evt = session.context.event;
      if (session.context.count > evt.availableSeats) {
        return { text: `😔 Sorry, only *${evt.availableSeats}* seats are available for ${evt.name}. How many would you like?`, type: 'text' };
      }
      const total = evt.price * session.context.count;
      session.state = 'awaiting_confirmation';
      return {
        text: `📋 *Booking Summary:*\n\n${evt.emoji} *${evt.name}*\n📍 ${evt.venue}\n📅 ${formatDateDisplay(session.context.date)}\n🎫 ${session.context.count} ticket(s)\n💰 ₹${evt.price} × ${session.context.count} = *₹${total}*\n\n✅ Confirm booking? (yes/no)`,
        type: 'confirmation'
      };
    }

    case 'awaiting_confirmation': {
      if (intent === 'confirm') {
        return await completeBooking(session, sessionId, userId);
      }
      resetSession(sessionId);
      return { text: '❌ Booking cancelled. No worries! Type *book ticket* to start again.', type: 'text' };
    }

    case 'awaiting_cancel_id': {
      const ticketId = message.trim();
      if (!userId) {
        resetSession(sessionId);
        return { text: '🔒 Please log in first to cancel a ticket.', type: 'text' };
      }
      const cancelled = store.cancelTicket(ticketId, userId);
      resetSession(sessionId);
      if (!cancelled) return { text: '❌ Ticket not found or already cancelled. Check your ticket ID.', type: 'text' };
      return { text: `✅ Ticket *#${ticketId.slice(0,8)}...* has been cancelled.\n💸 Refund of ₹${cancelled.totalAmount} will be processed in 3-5 business days.`, type: 'text' };
    }

    default:
      resetSession(sessionId);
      return handleUnknown();
  }
}

// ── Intent Handlers ──────────────────────────

function handleGreet(userId) {
  const user = userId ? store.getUserById(userId) : null;
  const name = user ? `, ${user.name.split(' ')[0]}` : '';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return {
    text: `${greeting}${name}! 👋 Welcome to **SmartTicket** — your AI booking assistant.\n\nI can help you:\n🎫 Book event tickets\n📋 View your bookings\n❌ Cancel tickets\n🔍 Check availability\n\nTry: *"Show me events"* or *"Book 2 tickets for Museum"*`,
    type: 'greeting'
  };
}

function handleListEvents() {
  const events = store.getAllEvents();
  const list = events.map(e => `${e.emoji} *${e.name}* — ₹${e.price}/ticket\n   📍 ${e.venue} | 💺 ${e.availableSeats} seats`).join('\n\n');
  return {
    text: `🎪 *Available Events & Attractions:*\n\n${list}\n\nType *"Book tickets for [event name]"* to get started!`,
    type: 'events',
    events: events
  };
}

async function handleBookTicket(session, sessionId, userId) {
  const ctx = session.context;

  // Check all entities present
  if (ctx.event && ctx.date && ctx.count) {
    const evt = ctx.event;
    if (ctx.count > evt.availableSeats) {
      return { text: `😔 Only *${evt.availableSeats}* seats available for *${evt.name}*. Try a smaller count.`, type: 'text' };
    }
    const total = evt.price * ctx.count;
    session.state = 'awaiting_confirmation';
    return {
      text: `📋 *Booking Summary:*\n\n${evt.emoji} *${evt.name}*\n📍 ${evt.venue}\n📅 ${formatDateDisplay(ctx.date)}\n🎫 ${ctx.count} ticket(s)\n💰 ₹${evt.price} × ${ctx.count} = *₹${total}*\n\n✅ Confirm booking? (yes/no)`,
      type: 'confirmation'
    };
  }

  if (!ctx.event) {
    session.state = 'awaiting_event';
    const evtList = store.getAllEvents().map(e => `${e.emoji} ${e.name}`).join('\n');
    return { text: `🎪 Which event would you like to book tickets for?\n\n${evtList}`, type: 'text' };
  }

  if (!ctx.date) {
    session.state = 'awaiting_date';
    return { text: `📅 When would you like to visit *${ctx.event.name}*?\n_(e.g., tomorrow, May 5th, next Monday)_`, type: 'text' };
  }

  if (!ctx.count) {
    session.state = 'awaiting_count';
    return { text: `🎫 How many tickets do you need for *${ctx.event.name}*? (1-10)`, type: 'text' };
  }
}

async function completeBooking(session, sessionId, userId) {
  if (!userId) {
    resetSession(sessionId);
    return { text: '🔒 Please **log in** to complete your booking. Click the Login button above!', type: 'auth_required' };
  }

  const { event, date, count } = session.context;

  // Mock payment
  const payment = paymentService.processPayment(userId, event.price * count);
  if (!payment.success) {
    resetSession(sessionId);
    return { text: '❌ Payment failed. Please try again.', type: 'text' };
  }

  // Reduce seats
  const seatsReserved = store.reduceSeats(event.id, count);
  if (!seatsReserved) {
    resetSession(sessionId);
    return { text: `😔 Sorry, seats were just taken. Only ${event.availableSeats} left now.`, type: 'text' };
  }

  // Create transaction
  const tx = store.createTransaction(userId, event.price * count);

  // Create ticket
  const ticket = store.createTicket(userId, event.id, date, count, tx.id);

  // Generate QR code
  let qrCode = null;
  try {
    qrCode = await generateQR(ticket);
  } catch (e) { /* non-fatal */ }

  resetSession(sessionId);

  return {
    text: `✅ *Booking Confirmed!* 🎉\n\n${event.emoji} *${event.name}*\n📍 ${event.venue}\n📅 ${formatDateDisplay(date)}\n🎫 ${count} ticket(s)\n💰 Total Paid: *₹${ticket.totalAmount}*\n🔖 Booking ID: \`${ticket.id.slice(0,12)}...\`\n\nYour QR ticket is ready! Type *"my tickets"* to view all bookings.`,
    type: 'booking_success',
    ticket,
    qrCode
  };
}

function handleCancelInit(session, sessionId, userId) {
  if (!userId) {
    return { text: '🔒 Please **log in** to cancel a ticket.', type: 'auth_required' };
  }
  const myTickets = store.getTicketsByUser(userId).filter(t => t.status === 'confirmed');
  if (myTickets.length === 0) {
    return { text: '📭 You have no active bookings to cancel.', type: 'text' };
  }
  session.state = 'awaiting_cancel_id';
  const list = myTickets.map(t => `🎫 \`${t.id.slice(0,12)}...\` — ${t.eventEmoji} ${t.eventName} on ${t.date}`).join('\n');
  return { text: `Which ticket would you like to cancel?\n\n${list}\n\nPlease paste the Booking ID (or first 12 characters):`, type: 'text' };
}

async function handleShowTickets(userId) {
  if (!userId) {
    return { text: '🔒 Please **log in** to view your tickets.', type: 'auth_required' };
  }
  const myTickets = store.getTicketsByUser(userId);
  if (myTickets.length === 0) {
    return { text: '📭 You don\'t have any bookings yet.\n\nType *"show events"* to explore and book!', type: 'text' };
  }

  // Generate QR codes for confirmed tickets
  const ticketData = await Promise.all(myTickets.map(async t => {
    let qrCode = null;
    if (t.status === 'confirmed') {
      try { qrCode = await generateQR(t); } catch (e) {}
    }
    return { ...t, qrCode };
  }));

  const confirmed = ticketData.filter(t => t.status === 'confirmed').length;
  const cancelled = ticketData.filter(t => t.status === 'cancelled').length;

  return {
    text: `🎫 *Your Bookings* (${confirmed} active, ${cancelled} cancelled):`,
    type: 'tickets',
    tickets: ticketData
  };
}

function handleCheckAvailability(session) {
  const evt = session.context.event;
  if (evt) {
    const pct = Math.round((evt.availableSeats / evt.totalSeats) * 100);
    const bar = '█'.repeat(Math.round(pct / 10)) + '░'.repeat(10 - Math.round(pct / 10));
    return { text: `💺 *${evt.name}* Availability:\n${bar} ${pct}%\n${evt.availableSeats} of ${evt.totalSeats} seats available\n💰 ₹${evt.price}/ticket`, type: 'text' };
  }
  const events = store.getAllEvents();
  const summary = events.map(e => {
    const pct = Math.round((e.availableSeats / e.totalSeats) * 100);
    const status = pct > 50 ? '🟢' : pct > 20 ? '🟡' : '🔴';
    return `${status} ${e.emoji} ${e.name}: ${e.availableSeats}/${e.totalSeats} seats`;
  }).join('\n');
  return { text: `💺 *Real-time Seat Availability:*\n\n${summary}`, type: 'text' };
}

function handleHelp() {
  return {
    text: `🤖 *SmartTicket Bot — What I Can Do:*\n\n🎪 **Browse Events**\n   _"Show events"_ or _"What's available?"_\n\n🎫 **Book Tickets**\n   _"Book 2 tickets for Museum tomorrow"_\n   _"I want to visit Planetarium on May 5th"_\n\n📋 **View Bookings**\n   _"Show my tickets"_ or _"My bookings"_\n\n❌ **Cancel Tickets**\n   _"Cancel my ticket"_\n\n💺 **Check Availability**\n   _"How many seats for Heritage Walk?"_\n\n🎤 **Voice Input**\n   Click the 🎤 mic button and speak!\n\n💡 *Tip: You can say things like:*\n_"Book 3 tickets for Science Exhibition next Monday"_`,
    type: 'help'
  };
}

function handleUnknown() {
  const suggestions = [
    'show events', 'book tickets', 'my bookings', 'check availability', 'help'
  ];
  return {
    text: `🤔 I didn't quite understand that. Here are some things you can try:\n\n${suggestions.map(s => `• _"${s}"_`).join('\n')}\n\nOr type **help** for a full guide.`,
    type: 'text'
  };
}

module.exports = { processMessage };
