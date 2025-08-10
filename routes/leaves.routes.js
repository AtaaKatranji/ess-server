const express = require('express');
const router = express.Router();
const leaveController = require('../controllers/leaves.controller');
const { authMiddleware, adminMiddleware,authenticateToken } = require('../middleware/auth');
const { body, param, query, validationResult } = require('express-validator');

// Create a new leave request (employee access)
router.post('/', [
    authMiddleware,

    body('startDate').isISO8601().withMessage('Valid start date is required'),
    body('endDate').isISO8601().withMessage('Valid end date is required'),
    (req, res, next) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
        next();
    }
], leaveController.createLeave);

// Get all leave requests (admin access)
router.get('/', authenticateToken, leaveController.getAllLeaves);
router.get('/month', leaveController.getEmployeeMonthLeaves);
// Get monthly leaves for an employee (employee access)
router.get('/user/month',authMiddleware, leaveController.getEmployeeMonthLeavesUser);
// Get a specific leave request by ID (admin access)
router.get('/:id', [
    authenticateToken,
    param('id').isInt().withMessage('ID must be an integer'),
    (req, res, next) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
        next();
    }
], leaveController.getLeaveById);


// Get a specific leave request by ID (admin access)
router.get('/:id', [
    authenticateToken,
    param('id').isInt().withMessage('ID must be an integer'),
    (req, res, next) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
        next();
    }
], leaveController.getLeaveById);

// Update a leave request (admin access)
router.put('/:id', authenticateToken, leaveController.updateLeave);

// Delete a leave request (admin access)
router.delete('/:id', authenticateToken, leaveController.deleteLeave);

// Approve/Reject leave request (admin access)
router.patch('/:id/approve', authenticateToken, leaveController.approveLeaveRequest);
router.patch('/:id/reject', authenticateToken, leaveController.rejectLeaveRequest);


module.exports = router;