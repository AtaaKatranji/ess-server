const { EmployeeBreak, BreakType, User } = require('../models');

//const { broadcast } = require('../utils/sseUtils');
//const { getIo } = require("../config/websocket");
const { Op } = require('sequelize');
const moment = require('moment-timezone');

// Record a new employee break
exports.createEmployeeBreak = async (req, res) => {
    try {
        const { employeeId, breakTypeId, startTime, duration } = req.body;

        const newEmployeeBreak = await EmployeeBreak.create({
            employeeId,
            breakTypeId,
            startTime,
            duration,
            isCustomBreak: false,
            customBreakName: null,
        });

        res.status(201).json({ message: 'Employee break recorded successfully', data: newEmployeeBreak });
    } catch (error) {
        res.status(400).json({ message: 'Error recording employee break', error: error.message });
    }
};

// Get all employee breaks
exports.getAllEmployeeBreaks = async (req, res) => {
    try {
        const employeeBreaks = await EmployeeBreak.findAll({
            include: [
                { model: User, as: 'user', attributes: ['id', 'name'] },
                { model: BreakType, as: 'breakType' },
            ],
        });
        res.status(200).json({ message: 'Employee breaks fetched successfully', data: employeeBreaks });
    } catch (error) {
        res.status(400).json({ message: 'Error fetching employee breaks gg', error: error.message });
    }
};

// Get all employee breaks by user ID for a specific month
exports.getAllEmployeeBreaksByUserId = async (req, res) => {
    try {
        console.log(req.body);
        const { userId: employeeId, month } = req.body;
        const date = moment(month);
        const startDate = date.startOf('month').toDate();
        const endDate = date.endOf('month').toDate();

        const breaks = await EmployeeBreak.findAll({
            where: {
                employeeId,
                startTime: { [Op.gte]: startDate, [Op.lte]: endDate },
            },
            include: [
                { model: User, as: 'user', attributes: ['id', 'name'] },
                { model: BreakType, as: 'breakType' },
            ],
        });

        console.log(breaks);
        const customBreaks = breaks.filter(b => b.isCustomBreak);
        const regularBreaks = breaks.filter(b => !b.isCustomBreak);
        const totalCustomDuration = customBreaks.reduce((acc, b) => acc + (b.duration || 0), 0);
        const totalRegularDuration = regularBreaks.reduce((acc, b) => acc + (b.breakType?.duration || 0), 0);

        res.json({
            data: {
                custom: { breaks: customBreaks, totalDuration: totalCustomDuration },
                regular: { breaks: regularBreaks, totalDuration: totalRegularDuration },
            },
        });
    } catch (error) {
        res.status(400).json({ message: 'Error fetching employee breaks gg', error: error.message });
    }
};

// Get a single employee break by ID
exports.getEmployeeBreakById = async (req, res) => {
    try {
        const employeeBreak = await EmployeeBreak.findByPk(req.params.id, {
            include: [
                { model: User, as: 'user', attributes: ['id', 'name'] },
                { model: BreakType, as: 'breakType' },
            ],
        });
        if (!employeeBreak) {
            return res.status(404).json({ message: 'Employee break not found' });
        }
        res.status(200).json({ message: 'Employee break fetched successfully', data: employeeBreak });
    } catch (error) {
        res.status(400).json({ message: 'Error fetching employee break', error: error.message });
    }
};

// Update an employee break
exports.updateEmployeeBreak = async (req, res) => {
    try {
        const { employeeId, breakId, isCustomBreak, durationTaken } = req.body;
        const [updated] = await EmployeeBreak.update(
            { employeeId, isCustomBreak, durationTaken, updatedAt: new Date() },
            { where: { id: req.params.id } }
        );
        if (!updated) {
            return res.status(404).json({ message: 'Employee break not found' });
        }
        const employeeBreak = await EmployeeBreak.findByPk(req.params.id);
        res.status(200).json({ message: 'Employee break updated successfully', data: employeeBreak });
    } catch (error) {
        res.status(400).json({ message: 'Error updating employee break', error: error.message });
    }
};

// Record a new custom employee break
exports.requestCustomBreak = async (req, res) => {
    try {
        const { employeeId, startTime, endTime, customBreakName, date } = req.body;
        console.log(req.body);
        if (!employeeId || !startTime || !date) {
            return res.status(400).json({ message: 'employeeId, startTime, and date are required' });
        }

        const baseDate = new Date(date);
        if (isNaN(baseDate)) {
            return res.status(400).json({ message: 'Invalid date format. Use YYYY-MM-DD' });
        }
        console.log(baseDate);
        const [startHours, startMinutes] = startTime.split(':').map(Number);
        if (isNaN(startHours) || isNaN(startMinutes) || startHours < 0 || startHours > 23 || startMinutes < 0 || startMinutes > 59) {
            return res.status(400).json({ message: 'Invalid startTime format. Use HH:MM (e.g., 09:00)' });
        }

        let endTimeDate = null;
        if (endTime) {
            const [endHours, endMinutes] = endTime.split(':').map(Number);
            if (isNaN(endHours) || isNaN(endMinutes) || endHours < 0 || endHours > 23 || endMinutes < 0 || endMinutes > 59) {
                return res.status(400).json({ message: 'Invalid endTime format. Use HH:MM (e.g., 17:30)' });
            }
            endTimeDate = new Date(baseDate);
            endTimeDate.setHours(endHours, endMinutes, 0, 0);
        }

        const startTimeDate = new Date(baseDate);
        startTimeDate.setHours(startHours, startMinutes, 0, 0);

        if (endTimeDate && endTimeDate <= startTimeDate) {
            return res.status(400).json({ message: 'endTime must be after startTime' });
        }
        console.log(startTimeDate, endTimeDate);
        const newCustomBreak = await EmployeeBreak.create({
            employeeId,
            startTime: startTimeDate,
            endTime: endTimeDate,
            isCustomBreak: true,
            customBreakName,
            status: 'Pending',
        });

        //broadcast('new-request-leaves', { requestId: newCustomBreak, message: 'Urgent request received' });

        res.status(201).json({ message: 'Custom break request submitted successfully', data: newCustomBreak });
    } catch (error) {
        res.status(400).json({ message: 'Error submitting custom break request', error: error.message });
    }
};

// Update employee break duration taken
exports.updateEmployeeBreakDurationTaken = async (req, res) => {
    try {
        const { durationTaken, endtime } = req.body;
        const [updated] = await EmployeeBreak.update(
            { durationTaken, endTime: endtime },
            { where: { id: req.params.id } }
        );
        if (!updated) {
            return res.status(404).json({ message: 'Employee break not found' });
        }
        const employeeBreak = await EmployeeBreak.findByPk(req.params.id);
        res.status(200).json({ message: 'Employee break updated successfully', data: employeeBreak });
    } catch (error) {
        res.status(400).json({ message: 'Error updating employee break', error: error.message });
    }
};

// Polling status
exports.getBreakStatus = async (req, res) => {
    try {
        const { breakId } = req.params;
        const updatedRequest = await EmployeeBreak.findByPk(breakId);
        if (!updatedRequest) {
            return res.status(404).json({ message: 'Break request not found' });
        }
        // Notify user logic would go here (e.g., WebSocket or FCM)
        res.status(200).json({ status: updatedRequest.status });
    } catch (error) {
        res.status(400).json({ message: 'Error fetching break status', error: error.message });
    }
};

// Get all custom break requests
exports.getCustomBreaksRequests = async (req, res) => {
    try {
        const { customBreak } = req.query;
        const customBreaks = await EmployeeBreak.findAll({
            where: { isCustomBreak: customBreak === 'true' },
            include: [{ model: User, as: 'user', attributes: ['id', 'name'] }],
        });

        const breaksWithEmployeeDetails = customBreaks.map(breakRecord => ({
            breakDetails: {
                id: breakRecord.id,
                employeeId: breakRecord.employeeId,
                startTime: breakRecord.startTime,
                endTime: breakRecord.endTime,
                duration: breakRecord.duration,
                status: breakRecord.status,
            },
            employeeDetails: {
                employeeId: breakRecord.employeeId,
                name: breakRecord.employee?.name || 'Unknown',
            },
        }));

        res.status(200).json({ message: 'Custom breaks fetched successfully', data: breaksWithEmployeeDetails });
    } catch (error) {
        res.status(400).json({ message: 'Error fetching employee break', error: error.message });
    }
};

// Get all custom breaks for a specific employee
exports.getCustomBreaksByEmployeeId = async (req, res) => {
    try {
        const { employeeId } = req.params;
        const customBreaks = await EmployeeBreak.findAll({
            where: { employeeId, isCustomBreak: true },
            include: [
                { model: User, as: 'user', attributes: ['id', 'name'] },
                { model: BreakType, as: 'breakType' },
            ],
        });

        res.status(200).json({ message: 'Custom breaks fetched successfully', data: customBreaks });
    } catch (error) {
        res.status(400).json({ message: 'Error fetching custom breaks', error: error.message });
    }
};

// Get specific custom breaks for a specific employee
exports.getSpecificCustomBreaksByEmployeeId = async (req, res) => {
    try {
        const { employeeId } = req.params;
        const { customBreakName, startDate, endDate } = req.query;

        const query = { employeeId, isCustomBreak: true };
        if (customBreakName) query.customBreakName = customBreakName;
        if (startDate && endDate) {
            query.startTime = { [Op.gte]: new Date(startDate), [Op.lte]: new Date(endDate) };
        }

        const customBreaks = await EmployeeBreak.findAll({
            where: query,
            include: [
                { model: User, as: 'user', attributes: ['id', 'name'] },
                { model: BreakType, as: 'breakType' },
            ],
        });

        res.status(200).json({ message: 'Custom breaks fetched successfully', data: customBreaks });
    } catch (error) {
        res.status(400).json({ message: 'Error fetching custom breaks', error: error.message });
    }
};

// Approve or reject a custom break
exports.updateBreakStatus = async (req, res) => {
    try {
        const { breakId } = req.params;
        const { status } = req.body;

        if (!['Approved', 'Rejected'].includes(status)) {
            return res.status(400).json({ message: 'Invalid status. Must be "Approved" or "Rejected".' });
        }

        const [updated] = await EmployeeBreak.update(
            { status },
            { where: { id: breakId } }
        );
        if (!updated) {
            return res.status(404).json({ message: 'Break not found' });
        }

        const employeeBreak = await EmployeeBreak.findByPk(breakId);
        const io = getIo();
        io.emit('join', employeeBreak.employeeId.toString());
        io.to(employeeBreak.employeeId.toString()).emit("hourlyLeaveUpdated", {
            _id: employeeBreak.id,
            status: employeeBreak.status,
            type: "hourlyLeaves",
        });

        res.status(200).json({ message: `Break ${status.toLowerCase()} successfully`, status: employeeBreak.status });
    } catch (error) {
        res.status(400).json({ message: 'Error updating break status', error: error.message });
    }
};

// Track break time
exports.trackBreakTime = async (req, res) => {
    try {
        const { breakId } = req.params;
        const { endTime } = req.body;

        const [updated] = await EmployeeBreak.update(
            { endTime },
            { where: { id: breakId } }
        );
        if (!updated) {
            return res.status(404).json({ message: 'Break not found' });
        }

        const employeeBreak = await EmployeeBreak.findByPk(breakId);
        res.status(200).json({ message: 'Break time tracked successfully', data: employeeBreak });
    } catch (error) {
        res.status(400).json({ message: 'Error tracking break time', error: error.message });
    }
};

// Delete an employee break
exports.deleteEmployeeBreak = async (req, res) => {
    try {
        const employeeBreak = await EmployeeBreak.findByPk(req.params.id);
        if (!employeeBreak) {
            return res.status(404).json({ message: 'Employee break not found' });
        }
        await employeeBreak.destroy();
        res.status(200).json({ message: 'Employee break deleted successfully', data: employeeBreak });
    } catch (error) {
        res.status(400).json({ message: 'Error deleting employee break', error: error.message });
    }
};

// Check break usage in range
const getBreakUsageInRange = async (userId, breakTypeId, startDate, endDate) => {
    const breakTypeMax = await BreakType.findByPk(breakTypeId);
    if (!breakTypeMax) {
        throw new Error("Invalid break type");
    }
    console.log(breakTypeMax);

    const usageCount = await EmployeeBreak.count({
        where: {
            employeeId: userId,
            breakTypeId,
            startTime: { [Op.gte]: startDate, [Op.lte]: endDate },
        },
    });

    console.log(usageCount);
    console.log(breakTypeMax.maxUsagePerDay);
    console.log(breakTypeMax.name);

    return usageCount < breakTypeMax.maxUsagePerDay;
};

// Check if employee can take a break
exports.canTakeBreak = async (req, res) => {
    console.log(req.body);
    const { userId, breakTypeId, startDate } = req.body;

    try {
        console.log(startDate);
        const start = new Date(startDate);
        start.setUTCHours(0, 0, 0, 0);
        const end = new Date(startDate);
        end.setUTCHours(23, 59, 59, 999);
        console.log(start);
        console.log(end);

        const canTakeBreak = await getBreakUsageInRange(userId, breakTypeId, start, end);
        res.status(200).json({ canTakeBreak });
    } catch (error) {
        console.error('Error checking break usage:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

module.exports = {
    createEmployeeBreak: exports.createEmployeeBreak,
    getAllEmployeeBreaks: exports.getAllEmployeeBreaks,
    getAllEmployeeBreaksByUserId: exports.getAllEmployeeBreaksByUserId,
    getEmployeeBreakById: exports.getEmployeeBreakById,
    updateEmployeeBreak: exports.updateEmployeeBreak,
    requestCustomBreak: exports.requestCustomBreak,
    updateEmployeeBreakDurationTaken: exports.updateEmployeeBreakDurationTaken,
    getBreakStatus: exports.getBreakStatus,
    getCustomBreaksRequests: exports.getCustomBreaksRequests,
    getCustomBreaksByEmployeeId: exports.getCustomBreaksByEmployeeId,
    getSpecificCustomBreaksByEmployeeId: exports.getSpecificCustomBreaksByEmployeeId,
    updateBreakStatus: exports.updateBreakStatus,
    trackBreakTime: exports.trackBreakTime,
    deleteEmployeeBreak: exports.deleteEmployeeBreak,
    canTakeBreak: exports.canTakeBreak,
};