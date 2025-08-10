const express = require("express");
const router = express.Router();
const holidayController = require("../controllers/publicHoliday.controller");

// 📌 Create new holiday
router.post("/", holidayController.createHoliday);

// 📄 Get all holidays by institution ID
router.get("/institution/:uniqueKey", holidayController.getHolidaysByInstitution);
// router.get("/calculate-hours/:employeeId", holidayController.calculateTotalHours);
// ✏️ Update holiday by ID
router.put("/:id", holidayController.updateHoliday);

// 🗑️ Delete holiday by ID
router.delete("/:id", holidayController.deleteHoliday);

module.exports = router;
