const express = require('express');
const router = express.Router();
const adminController = require('../controllers/admin.controller'); // Adjust path if necessary
const { param } = require('express-validator');
const jwt = require('jsonwebtoken'); // For authentication middleware

// Middleware to authenticate JWT token
const authenticateToken = (req, res, next) => {
  const token = req.cookies.token || req.headers['authorization']?.split(' ')[1]; // Check cookie or Authorization header
  if (!token) {
    return res.status(401).json({ message: 'Authentication required' });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // Attach decoded token data (e.g., admin ID)
    next();
  } catch (error) {
    return res.status(403).json({ message: 'Invalid or expired token' });
  }
};

// Middleware to validate :id parameter
const validateId = [
  param('id')
    .isInt({ min: 1 })
    .withMessage('ID must be a positive integer'),
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: 'Validation failed', errors: errors.array() });
    }
    next();
  }
];

// POST: Create a new admin (Register)
router.post('/register', adminController.createAdmin); // No auth required for registration

// GET: Retrieve an admin by ID (Protected)
router.get('/:id', authenticateToken, validateId, adminController.getAdminById);

// PUT: Update an admin's details (Protected)
router.put('/:id', authenticateToken, validateId, adminController.updateAdmin);

// DELETE: Delete an admin by ID (Protected)
router.delete('/:id', authenticateToken, validateId, adminController.deleteAdmin);

// POST: Sign in (Login)
router.post('/login', adminController.signIn); // No auth required for login

module.exports = router;