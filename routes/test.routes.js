const express = require('express');
const router = express.Router();
const { sendNotificationForMissedCheckinsAndCheckouts1 } = require('../services/missedCheckin.service'); // adjust path

// Endpoint to trigger notification check manually
router.get('/test-notification-check', async (req, res) => {
    try {
        await sendNotificationForMissedCheckinsAndCheckouts1();
        res.status(200).json({ message: 'Notification check triggered successfully.' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Something went wrong.' });
    }
});
router.get('/test-notification-check1', async (req, res) => {
    const { userId } = req.query;
    try {
        await sendNotificationForMissedCheckinsAndCheckouts1(userId);
        res.status(200).json({ message: 'Notification check triggered successfully.' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Something went wrong.' });
    }
});
module.exports = router;
