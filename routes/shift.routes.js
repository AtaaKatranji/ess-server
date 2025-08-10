const express = require('express');
const router = express.Router();
//const { authenticateToken } = require('../middleware/auth');
// If I want to use the token middleware, I need to add it to the router
const { 
    createShift, 
    getAllShifts, 
    getInstitutionShifts, 
    getShiftById, 
    updateShift, 
    deleteShift, 
    assignEmployee, 
    removeEmployeeFromShift, 
    moveEmployee, 
    getTimeShift,
    shiftMonthlySummaryController,
} = require('../controllers/shift.controller');

// Create a new shift
router.post('/', createShift);

// Get all shifts
router.get('/', getAllShifts);

// Get all institution's shifts (kept POST, but could be GET with query)
router.get('/institution', getInstitutionShifts); // Renamed from /Ins

router.get('/time', getTimeShift);
// Get a single shift by ID
router.get('/:shiftId', getShiftById);

// Update a shift by ID
router.put('/:shiftId', updateShift);

// Employee management
router.put('/:shiftId/assign', assignEmployee);
router.post('/:shiftId/remove', removeEmployeeFromShift);
router.post('/:shiftId/move', moveEmployee);

// Get employee's shifts (changed to GET with query)
 // Adjust controller below if using this

// Delete a shift by ID
router.delete('/:id', deleteShift);

router.post('/summary', shiftMonthlySummaryController);

module.exports = router;