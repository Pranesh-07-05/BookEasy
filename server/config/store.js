// =============================================
// In-Memory Data Store (replaces MongoDB)
// Pre-seeded with demo events and a test user
// =============================================

const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');

// ── Events ──────────────────────────────────
const events = [
  {
    id: 'evt-001',
    name: 'National Museum',
    venue: 'New Delhi',
    category: 'Museum',
    price: 150,
    availableSeats: 200,
    totalSeats: 200,
    emoji: '🏛️',
    description: 'Explore India\'s rich history spanning 5000 years',
    timings: '10:00 AM – 5:00 PM',
    closedOn: 'Monday'
  },
  {
    id: 'evt-002',
    name: 'Science Exhibition',
    venue: 'Chennai',
    category: 'Exhibition',
    price: 200,
    availableSeats: 150,
    totalSeats: 150,
    emoji: '🔬',
    description: 'Interactive science displays and experiments for all ages',
    timings: '9:00 AM – 6:00 PM',
    closedOn: 'None'
  },
  {
    id: 'evt-003',
    name: 'Art Gallery Tour',
    venue: 'Mumbai',
    category: 'Art',
    price: 100,
    availableSeats: 80,
    totalSeats: 100,
    emoji: '🎨',
    description: 'Contemporary and classical Indian art from top artists',
    timings: '11:00 AM – 7:00 PM',
    closedOn: 'Tuesday'
  },
  {
    id: 'evt-004',
    name: 'Heritage Walk',
    venue: 'Jaipur',
    category: 'Tour',
    price: 250,
    availableSeats: 40,
    totalSeats: 50,
    emoji: '🏰',
    description: 'Guided walk through Jaipur\'s magnificent forts and palaces',
    timings: '7:00 AM – 11:00 AM',
    closedOn: 'Wednesday'
  },
  {
    id: 'evt-005',
    name: 'Planetarium Show',
    venue: 'Bangalore',
    category: 'Science',
    price: 300,
    availableSeats: 60,
    totalSeats: 60,
    emoji: '🔭',
    description: 'Stunning 3D journey through stars, galaxies and black holes',
    timings: '10:00 AM – 8:00 PM (Shows every 2 hrs)',
    closedOn: 'None'
  },
  {
    id: 'evt-006',
    name: 'Cultural Festival',
    venue: 'Kolkata',
    category: 'Festival',
    price: 180,
    availableSeats: 500,
    totalSeats: 500,
    emoji: '🎭',
    description: 'Vibrant showcase of Bengal\'s dance, music and cuisine',
    timings: '12:00 PM – 10:00 PM',
    closedOn: 'None'
  }
];

// ── Users ─────────────────────────────────
// Demo user pre-seeded (password: demo123)
const users = [
  {
    id: 'usr-demo',
    name: 'Demo User',
    email: 'demo@chatbot.com',
    passwordHash: bcrypt.hashSync('demo123', 10),
    createdAt: new Date().toISOString()
  }
];

// ── Tickets ────────────────────────────────
const tickets = [];

// ── Transactions ───────────────────────────
const transactions = [];

// ── Store API ──────────────────────────────
const store = {
  // Events
  getAllEvents: () => events,
  getEventById: (id) => events.find(e => e.id === id),
  getEventByName: (name) => {
    const n = name.toLowerCase();
    return events.find(e =>
      e.name.toLowerCase().includes(n) ||
      e.category.toLowerCase().includes(n) ||
      e.venue.toLowerCase().includes(n)
    );
  },
  reduceSeats: (eventId, count) => {
    const event = events.find(e => e.id === eventId);
    if (event && event.availableSeats >= count) {
      event.availableSeats -= count;
      return true;
    }
    return false;
  },
  restoreSeats: (eventId, count) => {
    const event = events.find(e => e.id === eventId);
    if (event) event.availableSeats = Math.min(event.totalSeats, event.availableSeats + count);
  },

  // Users
  getUserByEmail: (email) => users.find(u => u.email === email.toLowerCase()),
  getUserById: (id) => users.find(u => u.id === id),
  createUser: (name, email, password) => {
    const user = {
      id: uuidv4(),
      name,
      email: email.toLowerCase(),
      passwordHash: bcrypt.hashSync(password, 10),
      createdAt: new Date().toISOString()
    };
    users.push(user);
    return user;
  },

  // Tickets
  createTicket: (userId, eventId, date, count, transactionId) => {
    const event = events.find(e => e.id === eventId);
    const ticket = {
      id: uuidv4(),
      userId,
      eventId,
      eventName: event ? event.name : 'Unknown',
      eventVenue: event ? event.venue : 'Unknown',
      eventEmoji: event ? event.emoji : '🎫',
      date,
      count,
      pricePerTicket: event ? event.price : 0,
      totalAmount: event ? event.price * count : 0,
      status: 'confirmed',
      transactionId,
      bookedAt: new Date().toISOString()
    };
    tickets.push(ticket);
    return ticket;
  },
  getTicketsByUser: (userId) => tickets.filter(t => t.userId === userId),
  getTicketById: (id) => tickets.find(t => t.id === id),
  cancelTicket: (ticketId, userId) => {
    const ticket = tickets.find(t => t.id === ticketId && t.userId === userId);
    if (!ticket) return null;
    if (ticket.status === 'cancelled') return null;
    ticket.status = 'cancelled';
    ticket.cancelledAt = new Date().toISOString();
    store.restoreSeats(ticket.eventId, ticket.count);
    return ticket;
  },

  // Transactions
  createTransaction: (userId, amount, method = 'UPI') => {
    const tx = {
      id: uuidv4(),
      userId,
      amount,
      method,
      status: 'success',
      createdAt: new Date().toISOString()
    };
    transactions.push(tx);
    return tx;
  }
};

module.exports = store;
