const { PublicHoliday,Institution } = require("../models");
// const { Op } = require('sequelize');
// 🟢 Create a new public holiday
exports.createHoliday = async (req, res) => {
  const { name, startDate, endDate, description, institutionId } = req.body;

  if (!name || !startDate || !endDate || !institutionId) {
    return res.status(400).json({ message: "Missing required fields." });
  }

  try {
      const institution = await Institution.findOne({
          where: { uniqueKey: institutionId },
        });
        if (!institution) {
          return res.status(404).json({ message: "Institution not found." });
        }
    const newHoliday = await PublicHoliday.create({
      name,
      startDate,
      endDate,
      description,
      institutionId: institution.id,
    });

    return res.status(201).json(newHoliday);
  } catch (error) {
    console.error("Create Holiday Error:", error);
    return res.status(500).json({ message: "Server error while creating holiday." });
  }
};

// 📄 Get all holidays for an institution
exports.getHolidaysByInstitution = async (req, res) => {
  const { uniqueKey } = req.params;
  const { year, month } = req.query;
  try {
        // Step 1: Get the institution by unique key
        const institution = await Institution.findOne({
          where: { uniqueKey },
        });
    
        if (!institution) {
          return res.status(404).json({ message: "Institution not found." });
        }
    
        // Step 2: Use the institution's id to fetch holidays
           // If year and month are provided, filter holidays
    let where = { institutionId: institution.id };
    if (year && month) {
      // JS months are 0-based, so subtract 1 from month for Date
      const startDate = new Date(Number(year), Number(month) - 1, 1);
      const endDate = new Date(Number(year), Number(month), 0, 23, 59, 59, 999); // Last day of month

      // Filter where the holiday occurs in the selected month (startDate or endDate in range)
      where = {
        ...where,
        [Op.or]: [
          {
            startDate: {
              [Op.between]: [startDate, endDate],
            },
          },
          {
            endDate: {
              [Op.between]: [startDate, endDate],
            },
          },
          {
            startDate: {
              [Op.lte]: startDate,
            },
            endDate: {
              [Op.gte]: endDate,
            }
          }
        ]
      };
    }

    const holidays = await PublicHoliday.findAll({
      where,
      order: [['startDate', 'ASC']],
    });

    return res.status(200).json(holidays);
  } catch (error) {
    console.error("Fetch Holidays Error:", error);
    return res.status(500).json({ message: "Server error while fetching holidays." });
  }
};

// 📝 Update a holiday
exports.updateHoliday = async (req, res) => {
  const { id } = req.params;
  const { name, startDate, endDate, description } = req.body;

  try {
    const holiday = await PublicHoliday.findByPk(id);
    if (!holiday) return res.status(404).json({ message: "Holiday not found." });

    await holiday.update({ name, startDate, endDate, description });

    return res.status(200).json(holiday);
  } catch (error) {
    console.error("Update Holiday Error:", error);
    return res.status(500).json({ message: "Server error while updating holiday." });
  }
};

// ❌ Delete a holiday
exports.deleteHoliday = async (req, res) => {
  const { id } = req.params;

  try {
    const deleted = await PublicHoliday.destroy({ where: { id } });
    if (!deleted) return res.status(404).json({ message: "Holiday not found." });

    return res.status(200).json({ message: "Holiday deleted successfully." });
  } catch (error) {
    console.error("Delete Holiday Error:", error);
    return res.status(500).json({ message: "Server error while deleting holiday." });
  }
};

// //calculates hours gor a given date
// exports.calculateTotalHours = async (req, res) => {
//   const { employeeId } = req.params;
//   const { month } = req.query;
//   const employee = await User.findByPk(employeeId, {
//     include: [
//       {
//         model: Shift,
//         as: 'shift', // Only if you set up an association as 'shift'
//         attributes: ['days', 'startTime', 'endTime']
//       }
//     ]
//   });
//   const workDays = employee.shift.days;         // e.g. ["Monday", "Tuesday", ...]
//   const shiftStart = employee.shift.startTime;  // e.g. "09:00:00"
//   const shiftEnd = employee.shift.endTime;
//   const shiftHours =  parseInt(shiftEnd.split(':')[0]) - parseInt(shiftStart.split(':')[0]);   // e.g. "17:00:00"
//   const dayNamesFull = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
//   console.log(workDays);
//   console.log(shiftHours);
//   console.log(employee);
//   let totalHolidayDays = 0;
//   // 3. Calculate holiday hours for this employee in this month
//     // Determine month range
//     const moment = require('moment');
//     let parsedDate = moment(month, ['YYYY-MM', 'MMMM', 'YYYY-MM-DD', moment.ISO_8601], true);
//     if (!parsedDate.isValid()) parsedDate = moment(); // fallback to current month
//     const startDate = parsedDate.startOf('month').format('YYYY-MM-DD');
//     const endDate = parsedDate.endOf('month').format('YYYY-MM-DD');
//     const holidays = await PublicHoliday.findAll({
//       where: {
//         institutionId: employee.institutionId,
//         startDate: { [Op.lte]: endDate },
//         endDate: { [Op.gte]: startDate }
//       }
//     });
//   console.log(holidays);
//   for (const holiday of holidays) {
//     let current = moment.max(moment(holiday.startDate), moment(startDate));
//     const holidayEnd = moment.min(moment(holiday.endDate), moment(endDate));
//     while (current.isSameOrBefore(holidayEnd)) {
//       const dayName = dayNamesFull[current.day()];
//       if (workDays.includes(dayName)) totalHolidayDays++;
//       current.add(1, 'days');
//     }
//   }
//   console.log(totalHolidayDays);
//   // 4. Total hours
//   const totalHolidayHours = totalHolidayDays * shiftHours;
//   console.log(totalHolidayHours);
//   return res.status(200).json({ totalHolidayDays, totalHolidayHours });
// }

