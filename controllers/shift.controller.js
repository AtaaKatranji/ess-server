// controllers/shift.controller.js
const { Shift, User, BreakType } = require('../models');
const attendanceService = require('../services/attendance.service');
// Create a new shift
const createShift = async (req, res) => {
    try {
        // Optional: log mode for clarity
        console.log('Mode:', req.body.mode);
        console.log('Days input:', req.body.days);

        // Automatically remove empty "overrides" if not in advanced mode, to avoid validation confusion
        if (req.body.mode === 'standard') {
            delete req.body.overrides;
        }

        const shift = await Shift.create(req.body);
        console.log("shift",shift)
        res.status(201).json(shift);
    } catch (error) {
        console.error('Error creating shift:', error);
        if (error.name === 'SequelizeValidationError') {
            const messages = error.errors.map(err => err.message);
            return res.status(400).json({ message: 'Validation failed', errors: messages });
        }
        // General error
        res.status(400).json({ message: 'Error creating shift', error: error.message });
    }
};

// Get all shifts
const getAllShifts = async (req, res) => {
    try {
        const shifts = await Shift.findAll({
            include: [{ model: User, as: 'employees', attributes: ['id', 'name'] }]
        });
        res.status(200).json(shifts);
    } catch (error) {
        console.error('Error fetching shifts:', error);
        res.status(500).json({ message: 'Error fetching shifts', error: error.message });
    }
};

// Get all institution's shifts
const getInstitutionShifts = async (req, res) => {
    const { institutionKey } = req.query;
    try {
        const shifts = await Shift.findAll({
            where: { institutionKey },
            include: [
                { model: User, as: 'employees', attributes: ['id', 'name'] },
                { model: BreakType, as: 'breakTypes' }
            
            ]
        });
        res.status(200).json(shifts);
    } catch (error) {
        console.error('Error fetching shifts:', error);
        res.status(500).json({ message: 'Error fetching shifts', error: error.message });
    }
};

// Get a single shift by ID
const getShiftById = async (req, res) => {
    try {
        const shift = await Shift.findByPk(req.params.id, {
            include: [{ model: User, as: 'employees', attributes: ['id', 'name'] }]
        });
        if (!shift) {
            return res.status(404).json({ message: 'Shift not found' });
        }
        res.status(200).json(shift);
    } catch (error) {
        console.error('Error fetching shift:', error);
        res.status(500).json({ message: 'Error fetching shift', error: error.message });
    }
};

// Update a shift by ID
const updateShift = async (req, res) => {
    try {
        console.log('Days input:', req.body.days);
        const updatedRows = await Shift.update(req.body, {
            where: { id: req.params.shiftId }
        });

        if (updatedRows[0] === 0) {
            return res.status(404).json({ message: 'Shift not found' });
        }

        // const updatedShift = await Shift.findByPk(req.params.shiftId, {
        //     include: [{ model: User, as: 'employees', attributes: ['id', 'name'] }]
        // });
        const updatedShift = await Shift.findByPk(req.params.shiftId,{
            include: [
                { model: User, as: 'employees', attributes: ['id', 'name'] },
                { model: BreakType, as: 'breakTypes' }
            
            ]

        });
        if (!updatedShift) {
            return res.status(404).json({ message: 'Shift not found after update' });
        }
        res.status(200).json(updatedShift);
    } catch (error) {
        console.error('Error updating shift:', error);
        res.status(400).json({ message: 'Error updating shift', error: error.message });
    }
};

// Assign an employee to a shift
const assignEmployee = async (req, res) => {
    try {
        const { selectedShift } = req.params; // Shift ID
        // const { employeeId } = req.body;
        
        const shift = await Shift.findByPk(selectedShift);
        if (!shift) {
            return res.status(404).json({ message: `Shift not found ${selectedShift}` });
        }

        const user = await User.findByPk(employeeId);
        if (!user) {
            return res.status(404).json({ message: 'Employee not found' });
        }

        // Update user's shiftId
        await User.update({ shiftId: selectedShift }, { where: { id: employeeId } });

        // Fetch updated shift with employees
        const updatedShift = await Shift.findByPk(selectedShift, {
            include: [{ model: User, as: 'employees', attributes: ['id', 'name'] }]
        });
        res.status(200).json(updatedShift);
    } catch (error) {
        console.error('Error assigning employee:', error);
        res.status(500).json({ message: 'Error assigning employee', error: error.message });
    }
};

// Remove employee from a shift
const removeEmployeeFromShift = async (req, res) => {
    try {
        const { shiftId } = req.params;
        const { employeeId } = req.body;

        const shift = await Shift.findByPk(shiftId);
        if (!shift) {
            return res.status(404).json({ message: 'Shift not found' });
        }

        // Set user's shiftId to null
        const updatedRows = await User.update(
            { shiftId: null },
            { where: { id: employeeId, shiftId } }
        );

        if (updatedRows[0] === 0) {
            return res.status(404).json({ message: 'Employee not found in this shift' });
        }

        const updatedShift = await Shift.findByPk(shiftId, {
            include: [{ model: User, as: 'employees', attributes: ['id', 'name'] }]
        });
        res.status(200).json(updatedShift);
    } catch (error) {
        console.error('Error removing employee:', error);
        res.status(500).json({ message: 'Error removing employee', error: error.message });
    }
};

// Move employee from one shift to another
const moveEmployee = async (req, res) => {
    try {
        const { shiftId } = req.params;
        const { toShiftId, employeeId } = req.body;

        const fromShift = await Shift.findByPk(shiftId);
        const toShift = await Shift.findByPk(toShiftId);
        if (!fromShift || !toShift) {
            return res.status(404).json({ message: 'One or both shifts not found' });
        }

        const user = await User.findByPk(employeeId);
        if (!user) {
            return res.status(404).json({ message: 'Employee not found' });
        }

        // Update user's shiftId to new shift
        await User.update({ shiftId: toShiftId }, { where: { id: employeeId } });

        const updatedShift = await Shift.findByPk(toShiftId, {
            include: [{ model: User, as: 'employees', attributes: ['id', 'name'] }]
        });
        res.status(200).json(updatedShift);
    } catch (error) {
        console.error('Error moving employee:', error);
        res.status(500).json({ message: 'Error moving employee', error: error.message });
    }
};

// Delete a shift
const deleteShift = async (req, res) => {
    try {

        // First, remove all employees from this shift
        await User.update({ shiftId: null }, { where: { shiftId: req.params.id } });

        const deletedRows = await Shift.destroy({ where: { id: req.params.id } });
        if (deletedRows === 0) {
            return res.status(404).json({ message: 'Shift not found' });
        }
        res.status(200).json({ message: 'Shift deleted successfully' });
    } catch (error) {
        console.error('Error deleting shift:', error);
        res.status(500).json({ message: 'Error deleting shift', error: error.message });
    }
};

// Get employee's shifts
const getEmployeeShifts = async (userId) => {
    try {
        const user = await User.findByPk(userId, {
            include: [{ model: Shift, as: 'shift', attributes: ['name','mode', 'startTime', 'endTime','overrides', 'days', 'institutionKey'] }]
        });
        if (!user) {
            return { found: false, message: 'User not found', shifts: [] };
        }
        if (!user.shift) {
            return { found: false, message: 'Shift not found for user', shifts: [] };
        }
        return  [user.shift]; // Return array for consistency
    } catch (error) {
        console.error('Error fetching shifts:', error);
        throw new Error('Error fetching shifts');
    }
};

const getTimeShift = async (req, res) => {
    const { employeeId } = req.query;
    if (!employeeId) {
        return res.status(400).json({ success: false, message: 'employeeId is required' });
    }
    try {
        const result = await getEmployeeShifts(employeeId);
        res.status(200).json({ success: true, ...result });
    } catch (error) {
        console.error('Error in getTimeShift:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};
// Controller to handle POST /shifts/summary
const shiftMonthlySummaryController = async (req, res) => {
    try {
      const { shiftId, month, institutionKey } = req.body;
      const summary = await attendanceService.shiftMonthlySummary({ shiftId, month, institutionKey });
      res.status(200).json(summary);
    } catch (err) {
      console.error('Error in shiftMonthlySummary:', err);
      res.status(500).json({ error: err.message || 'Server error' });
    }
  };

module.exports = {
    createShift,
    getAllShifts,
    getInstitutionShifts,
    getShiftById,
    updateShift,
    assignEmployee,
    removeEmployeeFromShift,
    moveEmployee,
    deleteShift,
    getEmployeeShifts,
    getTimeShift,
    shiftMonthlySummaryController,
};