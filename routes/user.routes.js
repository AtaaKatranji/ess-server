const router = require("express").Router();
const { 
    getAllUsersOfInstitution,
    register,
    login,
    show,
    test,
    getPersonalData,
    saveFcmToken,
} = require('../controllers/user.controller');
const { annualLeave, updateAnnualLeave } = require('../controllers/annualLeave.controller');
const { sendPushNotification, sendPushNotificationShift } = require("../utils/fcmService");
const { shift } = require("../validators/validateInstitution");
// User registration (POST with body data)
router.post("/register", register);

// User login (POST with phoneNumber and password in body)
router.post("/login", login);

// Show user by phoneNumber (adjusted to POST since it uses req.body.id)
router.post("/show", show); // Or use GET with query: router.get("/show", show);

// Test endpoint (GET)
router.get("/test", test); // Changed from "/api" for clarity

// List all users of an institution (POST with institutionKey in body)
router.post("/users", getAllUsersOfInstitution); // More RESTful name

// Get personal data by employeeId (GET with query parameter)
router.get("/users/personal", getPersonalData); // More specific path

// Annual leave routes
router.post("/annual-leave", annualLeave); // Adjusted to kebab-case for consistency
router.put("/annual-leave/update", updateAnnualLeave);
router.put('/save-fcm-token', saveFcmToken);
router.post('/send-push', async (req, res) => {
    console.log("send-push");
    const { deviceToken, title, body, data } = req.body;
    try {
        const response = await sendPushNotification(deviceToken, title, body, data || {});
        res.status(200).json({ success: true, response });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});
router.post('/send-push-shift', async (req, res) => {
    console.log("send-push-shift");
    const { shiftId, title, message, data } = req.body;
  
    try {
      const count = await notifyShiftEmployeesFCM(
        shiftId,
        title,
        message,
        NotificationTypes.SHIFT_NOTIFICATION,
        data || {}
      );
  
      if (count === 0) {
        return res.status(200).json({ success: false, message: 'No employees with FCM tokens' });
      }
  
      res.status(200).json({ success: true, message: `Notification sent to ${count} employees.` });
    } catch (error) {
      console.error("Failed to send shift notification:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  });
module.exports = router;