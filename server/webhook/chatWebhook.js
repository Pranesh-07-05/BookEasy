// =============================================
// Chat Webhook – Processes chatbot messages
// =============================================

const chatbotService = require('../services/chatbotService');

// POST /api/chat
async function handleChat(req, res) {
  try {
    const { message, sessionId } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Message is required' });
    }
    const sid = sessionId || 'guest-' + Date.now();
    const userId = req.userId || null;

    const response = await chatbotService.processMessage(message.trim(), sid, userId);
    res.json({ ...response, sessionId: sid });
  } catch (err) {
    console.error('Chat error:', err);
    res.status(500).json({ error: 'Chatbot error. Please try again.' });
  }
}

module.exports = { handleChat };
