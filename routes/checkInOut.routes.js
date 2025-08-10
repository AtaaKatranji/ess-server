const express = require('express');
const router = express.Router();
const checkInOutController = require('../controllers/checkInOut.controller');
const attendanceService = require('../services/attendance.service'); 
const holidayService = require('../services/holidayHours.service'); 

// CheckInOut Controller Routes
router.post('/add', checkInOutController.add);
router.post('/startWork', checkInOutController.checkIn);
router.post('/stopWork', checkInOutController.checkOut);
router.put('/update', checkInOutController.update);
router.get('/checks', checkInOutController.checkDate);
router.post('/getAllHistory', checkInOutController.getAllHistory);

// Attendance Service Routes (Business logic)
router.post('/calculate-hours', async (req, res) => {
try {
    const { userId, date } = req.body;
    const attendHours = await attendanceService.calculateTotalHours(userId, date);
    const holidayHours = await holidayService.calculateHolidayHours(userId, date);
    console.log("look at this ", holidayHours);
    const result = {
        totalHours: attendHours.totalHours + holidayHours.totalHolidayHours,
        totalMinutes: attendHours.totalMinutes + holidayHours.totalHolidayHours*60
    }
    res.status(200).json(result); 
} catch (err) {
    res.status(500).json({ error: `Error calculating total hours ${err}` });
}
}); // Calculate total hours for a month 
  // Calculate late hours (part of time shift metrics)
router.post('/monthlyHistory', async (req, res) => {
try {
    const { userId } = req.body;
    //const month = new Date().getMonth()+1;
    const result = await attendanceService.fetchUserMonthlyHistory(userId);
    res.status(200).json(result);
} catch (err) {
    res.status(500).json({ error: 'Error fetching monthly history' });
}
}); // Fetch monthly history with pagination
router.post('/timeShift', async (req, res) => {
try {
    const { userId, month, year, shiftStart, shiftEnd } = req.body;
    const data = await attendanceService.calculateTimeShift(userId, month, year, shiftStart, shiftEnd);
    res.status(200).json(data);
} catch (err) {
    res.status(500).json({ error: `Error calculating time shift ` });
}
}); // Calculate time shift metrics
router.post('/summary', attendanceService.summary);
router.get('/summaryLastTwoMonth/:employeeId', attendanceService.summaryLastTwoMonth);
router.get('/checkinout', attendanceService.getCheckInOutData);
router.get('/absences', attendanceService.getAbsentDays);
router.post('/monthlyHistoryFront', attendanceService.getMonthlyHistoryMonth); // Maps to new function
router.post('/lastmonthlyHistory', attendanceService.getLastMonthlyHistory);
router.post('/checkcurrentoday', attendanceService.currentCheck);




module.exports = router;
