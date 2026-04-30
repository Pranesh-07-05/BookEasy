// =============================================
// SmartTicket Chatbot – Main Express App
// =============================================

require('dotenv').config();
const express    = require('express');
const cors       = require('cors');
const bodyParser = require('body-parser');
const path       = require('path');
const http       = require('http');

const authRoutes    = require('./routes/authRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const chatRoutes    = require('./routes/chatRoutes');

const app    = express();
const server = http.createServer(app);
const PORT   = process.env.PORT || 3000;

// ── Middleware ───────────────────────────────
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// ── Serve Static Frontend ─────────────────────
app.use(express.static(path.join(__dirname, '../client/chatbot-ui')));

// ── API Routes ────────────────────────────────
app.use('/api/auth',    authRoutes);
app.use('/api',         bookingRoutes);
app.use('/api/chat',    chatRoutes);

// Dialogflow-compatible webhook alias
app.use('/webhook',     chatRoutes);

// ── Health Check ─────────────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), service: 'SmartTicket Chatbot' });
});

// ── SPA Fallback ──────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/chatbot-ui/index.html'));
});

// ── Start Server ──────────────────────────────
server.listen(PORT, () => {
  console.log('\n');
  console.log('╔════════════════════════════════════════╗');
  console.log('║    🤖  SmartTicket Chatbot Server       ║');
  console.log('╠════════════════════════════════════════╣');
  console.log(`║  ✅  Running on http://localhost:${PORT}  ║`);
  console.log('║  📡  API ready at /api/*               ║');
  console.log('║  💬  Chat at /api/chat                 ║');
  console.log('╠════════════════════════════════════════╣');
  console.log('║  Demo Login:                           ║');
  console.log('║  📧  demo@chatbot.com                  ║');
  console.log('║  🔑  demo123                           ║');
  console.log('╚════════════════════════════════════════╝');
  console.log('\n');
});

module.exports = app;
