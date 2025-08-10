const { BreakType, Shift } = require('../models');
const { getEmployeeShifts } = require('./shift.controller'); // Assuming this is also Sequelize-based now

// Create a new break type
exports.createBreakType = async (req, res) => {
    try {
        const { name, duration, shiftId, icon } = req.body;
        console.log(req.body);
        const newBreakType = await BreakType.create({ name, duration, shiftId, icon });
        res.status(201).json({ message: 'Break type created successfully', data: newBreakType });
    } catch (error) {
        res.status(400).json({ message: 'Error creating break type', error: error.message });
    }
};

// Get all break types
exports.getAllBreakTypes = async (req, res) => {
    try {
        const breakTypes = await BreakType.findAll({
            include: [{
                model: Shift,
                as: 'shift',
                attributes: ['id', 'startTime', 'endTime'], // Select specific fields if needed
            }],
        });
        res.status(200).json({ message: 'Break types fetched successfully', data: breakTypes });
    } catch (error) {
        res.status(400).json({ message: 'Error fetching break types', error: error.message });
    }
};

// Get a single break type by ID
exports.getBreakTypeById = async (req, res) => {
    try {
        const breakType = await BreakType.findByPk(req.params.id, {
            include: [{
                model: Shift,
                as: 'shift',
            }],
        });
        if (!breakType) {
            return res.status(404).json({ message: 'Break type not found' });
        }
        res.status(200).json({ message: 'Break type fetched successfully', data: breakType });
    } catch (error) {
        res.status(400).json({ message: 'Error fetching break type', error: error.message });
    }
};

// Update a break type
exports.updateBreakType = async (req, res) => {
    try {
        const { name, duration, shiftId, icon } = req.body;
        const [updated] = await BreakType.update(
            { name, duration, shiftId, icon },
            { where: { id: req.params.id } }
        );
        if (!updated) {
            return res.status(404).json({ message: 'Break type not found' });
        }
        const breakType = await BreakType.findByPk(req.params.id);
        res.status(200).json({ message: 'Break type updated successfully', data: breakType });
    } catch (error) {
        res.status(400).json({ message: 'Error updating break type', error: error.message });
    }
};

// Delete a break type
exports.deleteBreakType = async (req, res) => {
    try {
        const breakType = await BreakType.findByPk(req.params.id);
        if (!breakType) {
            return res.status(404).json({ message: 'Break type not found' });
        }
        await breakType.destroy();
        res.status(200).json({ message: 'Break type deleted successfully', data: breakType });
    } catch (error) {
        res.status(400).json({ message: 'Error deleting break type', error: error.message });
    }
};

// Get all break types for a specific shift ID
exports.getBreakTypesByShiftId = async (req, res) => {
    try {
        const shiftId = req.params.shiftId;
        const breakTypes = await BreakType.findAll({
            where: { shiftId },
        });
        if (breakTypes.length === 0) {
            return res.status(404).json({ message: 'No break types found for this shift' });
        }
        res.status(200).json({ message: 'Break types fetched successfully', data: breakTypes });
    } catch (error) {
        res.status(400).json({ message: 'Error fetching break types', error: error.message });
    }
};

// Get all break types for a specific employee ID
exports.getBreakTypesByEmployeeId = async (req, res) => {
    try {
        const employeeId = req.params.employeeId;
        const shifts = await getEmployeeShifts(employeeId); // Assuming this returns Sequelize Shift instances
        if (!shifts || shifts.length === 0) {
            return res.status(404).json({ message: 'No shifts found for this employee' });
        }
        const firstShiftId = shifts[0].id; // Adjusted from _id to id for Sequelize
        console.log("this shift id of employee ", firstShiftId);

        const breakTypes = await BreakType.findAll({
            where: { shiftId: firstShiftId },
        });
        if (breakTypes.length === 0) {
            return res.status(404).json({ message: 'No break types found for this shift' });
        }
        res.status(200).json({ message: 'Break types fetched successfully', data: breakTypes });
    } catch (error) {
        res.status(400).json({ message: 'Error fetching break types', error: error.message });
    }
};

module.exports = {
    createBreakType: exports.createBreakType,
    getAllBreakTypes: exports.getAllBreakTypes,
    getBreakTypeById: exports.getBreakTypeById,
    updateBreakType: exports.updateBreakType,
    deleteBreakType: exports.deleteBreakType,
    getBreakTypesByShiftId: exports.getBreakTypesByShiftId,
    getBreakTypesByEmployeeId: exports.getBreakTypesByEmployeeId,
};