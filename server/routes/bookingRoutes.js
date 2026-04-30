const express = require('express');
const router  = express.Router();
const { getEvents, getTickets, cancelTicket } = require('../controllers/bookingController');
const { requireAuth } = require('../middleware/auth');

router.get('/events',              getEvents);
router.get('/tickets',             requireAuth, getTickets);
router.post('/tickets/cancel/:id', requireAuth, cancelTicket);

module.exports = router;
