// =============================================
// Mock Payment Service
// Simulates a full payment flow (Razorpay-like)
// =============================================

const { v4: uuidv4 } = require('uuid');

const PAYMENT_METHODS = ['UPI', 'Credit Card', 'Debit Card', 'Net Banking', 'Wallet'];

function processPayment(userId, amount) {
  // Simulate 95% success rate
  const success = Math.random() > 0.05;
  const method = PAYMENT_METHODS[Math.floor(Math.random() * PAYMENT_METHODS.length)];

  if (!success) {
    return { success: false, error: 'Payment declined by bank. Please try again.' };
  }

  return {
    success: true,
    transactionId: uuidv4(),
    amount,
    method,
    timestamp: new Date().toISOString(),
    message: `Payment of ₹${amount} successful via ${method}`
  };
}

module.exports = { processPayment };
