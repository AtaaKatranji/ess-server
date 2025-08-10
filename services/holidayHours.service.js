const moment = require('moment');
const { Op } = require('sequelize');
const { PublicHoliday, Shift, User } = require('../models'); // adjust path as needed

async function calculateHolidayHours({
  employeeId,
  month
}) {
  const dayNamesFull =s ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  let totalHolidayDays = 0;
  const employee = await User.findByPk(employeeId, {
    include: [
      {
        model: Shift,
        as: 'shift', // Only if you set up an association as 'shift'
        attributes: ['days', 'startTime', 'endTime']
      }
    ]
  });
  const workDays = employee.shift.days;         // e.g. ["Monday", "Tuesday", ...]
  const shiftStart = employee.shift.startTime;  // e.g. "09:00:00"
  const shiftEnd = employee.shift.endTime;
  const shiftHours = parseInt(shiftEnd.split(':')[0]) - parseInt(shiftStart.split(':')[0]);

  let parsedDate = moment(month, ['YYYY-MM', 'MMMM', 'YYYY-MM-DD', moment.ISO_8601], true);
  if (!parsedDate.isValid()) parsedDate = moment(); // fallback to current month
  const startDate = parsedDate.startOf('month').format('YYYY-MM-DD');
  const endDate = parsedDate.endOf('month').format('YYYY-MM-DD');

  const holidays = await PublicHoliday.findAll({
    where: {
      institutionId,
      startDate: { [Op.lte]: endDate },
      endDate: { [Op.gte]: startDate }
    }
  });

  for (const holiday of holidays) {
    let current = moment.max(moment(holiday.startDate), moment(startDate));
    const holidayEnd = moment.min(moment(holiday.endDate), moment(endDate));
    while (current.isSameOrBefore(holidayEnd)) {
      const dayName = dayNamesFull[current.day()];
      if (workDays.includes(dayName)) totalHolidayDays++;
      current.add(1, 'days');
    }
  }
  const totalHolidayHours = totalHolidayDays * shiftHours;
  return { totalHolidayHours };
}

module.exports = { calculateHolidayHours };
