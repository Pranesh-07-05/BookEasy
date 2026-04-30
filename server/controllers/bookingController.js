// =============================================
// Booking Controller
// =============================================

const store = require('../config/store');
const QRCode = require('qrcode');

// GET /api/events
function getEvents(req, res) {
  res.json(store.getAllEvents());
}

// GET /api/tickets  (auth required)
async function getTickets(req, res) {
  try {
    const tickets = store.getTicketsByUser(req.userId);
    // Attach QR codes
    const result = await Promise.all(tickets.map(async t => {
      let qrCode = null;
      if (t.status === 'confirmed') {
        try {
          qrCode = await QRCode.toDataURL(JSON.stringify({
            id: t.id, event: t.eventName, date: t.date, count: t.count
          }), { width: 200 });
        } catch (e) {}
      }
      return { ...t, qrCode };
    }));
    res.json(result);
  } catch (err) {
    console.error('Get tickets error:', err);
    res.status(500).json({ error: 'Server error' });
  }
}

// POST /api/tickets/cancel/:id  (auth required)
function cancelTicket(req, res) {
  const ticket = store.cancelTicket(req.params.id, req.userId);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found or already cancelled' });
  res.json({ message: 'Ticket cancelled successfully', ticket });
}

module.exports = { getEvents, getTickets, cancelTicket };
