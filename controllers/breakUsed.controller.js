const { BreakUsed } = require('../models');
const { Op } = require('sequelize'); // Import Sequelize operators for date queries

// Create a new BreakUsed entry
exports.createBreakUsed = async (req, res) => {
    try {
        const { breakId, isUsed, employeeId, dateUsed } = req.body;
        console.log(req.body);

        // Check if the breakId already exists for the employee on the same date
        const existingBreakUsed = await BreakUsed.findOne({
            where: { breakId, employeeId, dateUsed },
        });
        if (existingBreakUsed) {
            return res.status(400).json({ message: 'Break already used by this employee.' });
        }

        const newBreakUsed = await BreakUsed.create({
            breakId,
            isUsed,
            employeeId,
            dateUsed,
        });

        res.status(201).json({ message: 'BreakUsed created successfully!', data: newBreakUsed });
    } catch (error) {
        res.status(500).json({ message: 'Error creating BreakUsed', error: error.message });
    }
};

// Get all BreakUsed entries for an employee (for today)
exports.getBreaksUsedByEmployee = async (req, res) => {
    try {
        const { employeeId } = req.params;
        const today = new Date();
        today.setHours(0, 0, 0, 0); // Start of today
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1); // Start of tomorrow

        const breaksUsed = await BreakUsed.findAll({
            where: {
                userId: employeeId,
                dateUsed: {
                    [Op.gte]: today, // Greater than or equal to today
                    [Op.lt]: tomorrow, // Less than tomorrow
                },
            },
        });

        res.status(200).json({ data: breaksUsed });
    } catch (error) {
        res.status(500).json({ message: 'Error fetching BreakUsed entries', error: error.message });
    }
};

// Update a BreakUsed entry
exports.updateBreakUsed = async (req, res) => {
    try {
        const { id } = req.params;
        const { isUsed, dateUsed } = req.body;

        const [updated] = await BreakUsed.update(
            { isUsed, dateUsed, updatedAt: new Date() },
            { where: { id } }
        );

        if (!updated) {
            return res.status(404).json({ message: 'BreakUsed not found.' });
        }

        const updatedBreakUsed = await BreakUsed.findByPk(id);
        res.status(200).json({ message: 'BreakUsed updated successfully!', data: updatedBreakUsed });
    } catch (error) {
        res.status(500).json({ message: 'Error updating BreakUsed', error: error.message });
    }
};

// Delete a BreakUsed entry
exports.deleteBreakUsed = async (req, res) => {
    try {
        const { id } = req.params;
        const breakUsed = await BreakUsed.findByPk(id);

        if (!breakUsed) {
            return res.status(404).json({ message: 'BreakUsed not found.' });
        }

        await breakUsed.destroy();
        res.status(200).json({ message: 'BreakUsed deleted successfully!' });
    } catch (error) {
        res.status(500).json({ message: 'Error deleting BreakUsed', error: error.message });
    }
};

module.exports = {
    createBreakUsed: exports.createBreakUsed,
    getBreaksUsedByEmployee: exports.getBreaksUsedByEmployee,
    updateBreakUsed: exports.updateBreakUsed,
    deleteBreakUsed: exports.deleteBreakUsed,
};