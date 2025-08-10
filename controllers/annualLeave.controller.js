const { User, AnnualLeave } = require('../models');
const { getIo } = require("../config/websocket");

exports.annualLeave = async (req, res) => {
    try {
        const { userId } = req.body; // Could also use req.query or req.params

        // Validate input
        if (!userId) {
            return res.status(400).json({ error: 'userId is required' });
        }
        console.log("userId", userId);

        // Check if user exists
        const user = await User.findByPk(userId);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Fetch all leave updates for this user
        const leaveUpdates = await AnnualLeave.findAll({
            where: { userId },
            order: [['createdAt', 'DESC']],// Sort by timestamp, newest first
        });

        const result = leaveUpdates.length > 0 ? leaveUpdates : 0;
        const bol = leaveUpdates.length > 0 ? true : false;
        console.log("leaveUpdates", leaveUpdates);

        res.status(200).json({
            t: bol,
            annualLeave: result,
        });
    } catch (error) {
        res.status(500).json({
            error: 'Error fetching annual leave',
            details: error.message,
        });
    }
};

exports.updateAnnualLeave = async (req, res) => {
    try {
        const { userId, annualLeave, reason } = req.body;

        // Validate input
        if (!userId || annualLeave === undefined) {
            return res.status(400).json({ error: 'userId and annualLeave are required' });
        }

        // Check if user exists
        const user = await User.findByPk(userId);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Create new leave update
        const leaveUpdate = await AnnualLeave.create({
            userId,
            value: annualLeave,
            reason,
            timestamp: new Date(),
        });

        // Update user's updatedAt timestamp
        await User.update(
            { updatedAt: new Date() },
            { where: { id: userId } }
        );

        const io = getIo();
        io.emit('join', userId.toString()); // Get WebSocket instance
        io.to(userId.toString()).emit("annual leave updated", { _id:userId, value:leaveUpdate.value, reason:leaveUpdate.reason  });

        res.status(200).json({
            message: 'Annual leave updated successfully',
            latestUpdate: leaveUpdate,
        });
    } catch (error) {
        res.status(500).json({
            error: 'Error updating annual leave',
            details: error.message,
        });
    }
};