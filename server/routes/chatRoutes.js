const express = require('express');
const router  = express.Router();
const { handleChat } = require('../webhook/chatWebhook');
const { optionalAuth } = require('../middleware/auth');

router.post('/', optionalAuth, handleChat);

module.exports = router;
