const { CheckInOut, Shift, Leave, ExtraHoursAdjustment, User, PublicHoliday,Institution } = require('../models');
const { sequelize} = require('../config/db');
const { Op } = require('sequelize');
const moment = require('moment-timezone');
const { convertTo24HourFormat, calculateDailyHours } = require('../utils/timeUtils');
const { getEmployeeShifts } = require('../controllers/shift.controller');
const { fetchEmployeeLeavesForMonth } = require('../controllers/leaves.controller');

// Calculate total hours for a user in a month
const calculateTotalHours = async (userId, dateString) => {
  try {
    // Validate inputs
    if (!userId || !Number.isInteger(Number(userId)) || userId <= 0) {
      throw new Error('Invalid userId: must be a positive integer');
    }
    // Parse dateString
    let parsedDate;
    if (moment(dateString, 'MMMM', true).isValid()) {
      // Handle month name (e.g., "April"), assume current or provided year
      parsedDate = moment().month(dateString).year(2025); // Adjust year as needed
    } else {
      parsedDate = moment(dateString, ['YYYY-MM-DD', 'YYYY-MM', moment.ISO_8601], true);
    }

    // if (!parsedDate.isValid()) {
    //   throw new Error('Invalid dateString: use YYYY-MM-DD, YYYY-MM, or ISO 8601 format');
    // }

    // Calculate month range (YYYY-MM-DD for DATEONLY)
    const startDate = parsedDate.startOf('month').format('YYYY-MM-DD');
    const endDate = parsedDate.endOf('month').format('YYYY-MM-DD');

    // Query records
    const sessions = await CheckInOut.findAll({
      where: {
        userId,
        checkDate: { [Op.between]: [startDate, endDate] },
        checkOutTime: { [Op.ne]: null },
      },
    });

    // Log for debugging
    console.log(`Found ${sessions.length} records for userId: ${userId}, month: ${startDate}`);

    let totalMinutes = 0;
    sessions.forEach((entry, index) => {
      try {
        // Parse times (HH:mm:ss format from TIME field)
        const checkInTime = moment(entry.checkInTime, 'HH:mm:ss');
        const checkOutTime = moment(entry.checkOutTime, 'HH:mm:ss');

        if (!checkInTime.isValid() || !checkOutTime.isValid()) {
          console.warn(`Invalid time format in record ${index + 1}: checkInTime=${entry.checkInTime}, checkOutTime=${entry.checkOutTime}`);
          return;
        }

        // Calculate difference in minutes
        const minutes = checkOutTime.diff(checkInTime, 'minutes');
        if (minutes < 0) {
          console.warn(`Negative duration in record ${index + 1}: checkInTime=${entry.checkInTime}, checkOutTime=${entry.checkOutTime}`);
          return;
        }

        totalMinutes += minutes;
      } catch (error) {
        console.warn(`Error processing record ${index + 1}:`, error.message);
      }
    });

    const totalHours = (totalMinutes / 60).toFixed(2);
    
    return { totalHours: Number(totalHours), totalMinutes };
  } catch (err) {
    console.error('Error calculating total hours:', err);
    throw new Error('Failed to calculate total hours');
  }
};
// Calculate time shift metrics
function getShiftTimesForDate(shift, dateObj) {
  const daysOfWeek = [
    "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"
  ];
  const dayName = daysOfWeek[dateObj.getDay()];
  // --- Fix: Ensure overrides is parsed object, and normalize keys ---
  let overrides = shift.overrides;
  if (typeof overrides === "string") {
    try {
      overrides = JSON.parse(overrides);
    } catch (e) {
      overrides = {};
    }
  }
  // Normalize override keys
  const normalizedOverrides = {};
  if (overrides) {
    Object.keys(overrides).forEach(key => {
      normalizedOverrides[key.trim().toLowerCase()] = overrides[key];
    });
  }
  const normalizedDayName = dayName.trim().toLowerCase();

  if (
    shift.mode === 'advanced' &&
    normalizedOverrides[normalizedDayName]
  ) {
    const dayOverride = normalizedOverrides[normalizedDayName];
    return {
      startTime: dayOverride.start,
      endTime: dayOverride.end
    };
  }
  // fallback to standard
  return {
    startTime: shift.startTime,
    endTime: shift.endTime
  };
}
const calculateTimeShift = async (userId, month, year) => {
  // 1. Fetch user and their shift info
    const user = await User.findByPk(userId, { include: [{ model: Shift, as: 'shift' }] });
    const shift = user.shift;
    if (!shift) throw new Error('No shift assigned to user');
    
    const startDate = new Date(year, month - 1, 1);
    const now = new Date();
    const endDate = now.getFullYear() === year && now.getMonth() === month - 1
      ? new Date(year, month - 1, now.getDate())
      : new Date(year, month, 1);
  // 2. Fetch attendance for the period
    try {
      const sessions = await CheckInOut.findAll({
        where: {
          userId,
          checkDate: { [Op.gte]: startDate, [Op.lt]: endDate },
          checkOutTime: { [Op.ne]: null },
        },
      });
  // 3. Fetch extra adjustments
  const monthStart = new Date(year, month - 1, 1);
  const monthEnd = new Date(year, month, 1); // exclusive

  const extraAdjustments = await ExtraHoursAdjustment.findAll({
    where: {
      userId,
      yearMonth: { [Op.gte]: monthStart, [Op.lt]: monthEnd }
    }
  });
  const addedHours = extraAdjustments.reduce((sum, entry) => sum + Number(entry.addedHours || 0), 0);
// 4. Calculate metrics
      let  totalHours = 0, lateMinutes = 0, earlyLeaveMinutes = 0, earlyArrivalMinutes = 0, extraAttendanceMinutes = 0;
      
      sessions.forEach((entry) => {
        const dateObj = new Date(entry.checkDate);
        const { startTime, endTime } = getShiftTimesForDate(shift, dateObj);
        
        const checkInTime = moment(convertTo24HourFormat(entry.checkInTime), 'HH:mm');
        const checkOutTime = moment(convertTo24HourFormat(entry.checkOutTime), 'HH:mm');
        const shiftStartTime = moment(startTime, 'HH:mm');
        const shiftEndTime = moment(endTime, 'HH:mm');
        // Calculate daily hours (difference between checkOut and checkIn in hours)
        const dailyHours = checkOutTime.diff(checkInTime, 'hours', true);
        totalHours += dailyHours;

        if (checkInTime.isAfter(shiftStartTime)) {
          lateMinutes += checkInTime.diff(shiftStartTime, 'minutes');
        } else {
          earlyArrivalMinutes += shiftStartTime.diff(checkInTime, 'minutes');
        }
  
        if (checkOutTime.isBefore(shiftEndTime)) {
          earlyLeaveMinutes += shiftEndTime.diff(checkOutTime, 'minutes');
        } else {
          extraAttendanceMinutes += checkOutTime.diff(shiftEndTime, 'minutes');
        }
      });
  
      return {
        totalHours: totalHours.toFixed(2),
        lateHours: (lateMinutes / 60).toFixed(2),
        earlyLeaveHours: (earlyLeaveMinutes / 60).toFixed(2),
        earlyArrivalHours: (earlyArrivalMinutes / 60).toFixed(2),
        extraAttendanceHours: (extraAttendanceMinutes / 60).toFixed(2),
        extraAdjustmentHours: addedHours,
      };
    } catch (err) {
      console.error('Error calculating time shift:', err);
      throw err;
    }
  };
// Fetch monthly history with pagination
const fetchAdminMonthlyHistory = async (userId, month, page = 1, limit = 50) => {
    const date = new Date(month);
    const startDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
    const endDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
  
    try {
      const historyData = await CheckInOut.findAll({
        where: {
          userId,
          checkDate: { [Op.gte]: startDate, [Op.lte]: endDate },
        },
        order: [['checkDate', 'DESC']],
        offset: (page - 1) * limit,
        limit,
      });
  
      return { success: true, data: historyData, page, limit, total: historyData.length };
    } catch (error) {
      console.error('Error fetching monthly history:', error);
      return { success: false, error: `Failed to fetch monthly history: ${error.message}` };
    }
  };

  const fetchUserMonthlyHistory = async (userId) => {
    const month = new Date().getMonth()+1;
    const date = new Date(month);
    const startDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
    const endDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
  
    try {
      const historyData = await CheckInOut.findAll({
        where: {
          userId,
          checkDate: { [Op.gte]: startDate, [Op.lte]: endDate },
        },
        order: [['checkDate', 'DESC']],
      });
  
      return { success: true, data: historyData, total: historyData.length };
    } catch (error) {
      console.error('Error fetching user monthly history:', error);
      return { success: false, error: `Failed to fetch monthly history: ${error.message}` };
    }
  };
const getMonthlyHistoryMonth = async (req, res) => {
    const { employeeId, month } = req.body;

    try {
        if (!employeeId) {
        return res.status(400).json({ error: 'Employee ID and month are required' });
        }
        if(!month){
          month = new Date().getMonth()+1;
        }

        const historyResponse = await fetchAdminMonthlyHistory(employeeId, month);

        if (historyResponse.success) {
        res.status(200).json({ message: 'Successfully retrieved monthly history', data: historyResponse.data });
        } else {
        res.status(500).json({ error: historyResponse.error });
        }
    } catch (err) {
        console.error('Error in getMonthlyHistoryMonth:', err);
        res.status(500).json({ error: 'Failed to fetch monthly history' });
    }
};
const getLastMonthlyHistory = async (req, res) => {
  const { CheckInOut } = require('../models');
  const { userId } = req.body;
  
  try {
      if (!userId) {
      return res.status(400).json({ error: 'Employee ID is required' });
      }
      // if (!timeZone) {
      // return res.status(400).json({ error: 'Time zone is required' });
      // }
  
       const month = new Date().getMonth();
       const date = new Date(month);
      const startOfLastMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
      const endOfLastMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
      const data = await CheckInOut.findAll({
      where: {
          userId,
          checkDate: { [Op.gte]: startOfLastMonth, [Op.lte]: endOfLastMonth },
      },
      order: [['checkDate', 'ASC']],
      });
  
      res.status(200).json({ message: 'Successfully retrieved last month history', data });
  } catch (err) {
      console.error('Error fetching last month history:', err);
      res.status(500).json({ error: 'Failed to fetch last month history' });
  }
  };
 
// fetch data for monthly summary
const summary = async (req, res) => {
  const { employeeId, date, dateString } = req.body;
    console.log("symmary----------")
  try {
    // Parse the date and ensure consistent timezone handling
    let parsedDate;
    if (moment(date, 'MMMM', true).isValid()) {
      // Handle month name (e.g., "April"), assume current or provided year
      parsedDate = moment().month(date).year(2025); // Adjust year as needed
    } else {
      parsedDate = moment(date, ['YYYY-MM-DD', 'YYYY-MM', moment.ISO_8601], true);
    }
    const startOfMonth = parsedDate.startOf('month').format('YYYY-MM-DD');
    const endOfMonth = parsedDate.endOf('month').format('YYYY-MM-DD');
    const today = moment(date).format('YYYY-MM-DD');
    const monthName = parsedDate.format('MMMM')
    // Fetch employee data with associated shift
    const employee = await User.findByPk(employeeId, {
      include: [{ model: Shift, as: 'shift' }],
    });

    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    // Check if employee has a shift
    const shift = employee.shift;
    if (!shift) {
      return res.status(404).json({ message: 'No shift assigned to the employee' });
    }
    const { startTime: shiftStart, endTime: shiftEnd, days: shiftDays } = shift;

    // Fetch attendance and leave data in parallel
    const [attendanceRecords, leaveRecords, holidaysRecords] = await Promise.all([
      CheckInOut.findAll({
        where: {
          userId: employeeId,
          checkDate: { [Op.between]: [startOfMonth, endOfMonth] },
        },
        order: [['checkDate', 'ASC']],
      }),
      Leave.findAll({
        where: {
          userId: employeeId,
          startDate: { [Op.between]: [startOfMonth, endOfMonth] },
        },
      }),
      PublicHoliday.findAll({
        where: {
          institutionId: employee.institutionId,
          // Overlap any part of the month
          [Op.or]: [
            {
              startDate: { [Op.between]: [startOfMonth, endOfMonth] }
            },
            {
              endDate: { [Op.between]: [startOfMonth, endOfMonth] }
            },
            {
              startDate: { [Op.lte]: startOfMonth },
              endDate: { [Op.gte]: endOfMonth }
            }
          ]
        }
      })
    ]);
    console.log("holidaysRecords",holidaysRecords);
    // Calculate attendance metrics
    const attendanceData = await calculateTimeShift(
      employeeId,
      month= parsedDate.month() + 1,
      year= parsedDate.year(),
      shiftStart,
      shiftEnd
    );
    //Set of All Holiday Dates for Fast Lookup
    const holidayDates = new Set();
    holidaysRecords.forEach(holiday => {
        let current = moment(holidaysRecords.startDate);
        const end = moment(holidaysRecords.endDate);
        while (current.isSameOrBefore(end)) {
          holidayDates.add(current.format('YYYY-MM-DD'));
          current.add(1, 'days');
        }
      });
      const holidayDetailsMap = new Map();
        holidaysRecords.forEach(holiday => {
          let current = moment(holiday.startDate);
          const end = moment(holiday.endDate);
          while (current.isSameOrBefore(end)) {
            // Check if this date is a shift day
            const dayOfWeek = current.format('dddd'); // 'Sunday', 'Monday', etc.
            if (shiftDays.includes(dayOfWeek)) {
              holidayDetailsMap.set(current.format('YYYY-MM-DD'), {
                name: holiday.name,
                description: holiday.description,
              });
            }
            current.add(1, 'days');
          }
        });
        // Generate all days in month
    const allDaysInMonth = [];
    const endDate = moment(endOfMonth).isAfter(today) ? new Date(today) : new Date(endOfMonth);
    let startDate = new Date(startOfMonth);
    console.log("endDate: ",endDate," endofMonth: ",endOfMonth," today: ",today);
    console.log("startDate: ",startDate);

    while (startDate <= endDate) {
      allDaysInMonth.push({
        date: new Date(startDate), // Clone the date
        checkIn: null,
        checkOut: null,
        type: 'Absent',
      });
      startDate.setDate(startDate.getDate() + 1);
    }
    // Map attendance records
    attendanceRecords.forEach((record) => {
      const dateStr = moment(record.checkDate).format('YYYY-MM-DD');
      console.log("Inside attendanceRecords :  ", dateStr);
      const dayIndex = allDaysInMonth.findIndex((day) =>
        moment(day.date).format('YYYY-MM-DD') === dateStr
      );
      if (dayIndex !== -1) {
        allDaysInMonth[dayIndex] = {
          ...allDaysInMonth[dayIndex],
          checkIn: record.checkInTime,
          checkOut: record.checkOutTime,
          type: 'Attendance',
        };
      }
    });

    // Map leave records
    leaveRecords.forEach((leave) => {
      const dateStr = moment(leave.startDate).format('YYYY-MM-DD');
      const dayIndex = allDaysInMonth.findIndex((day) => day.date === dateStr);
      if (dayIndex !== -1) {
        allDaysInMonth[dayIndex].type = 'Leave';
      }
    });
    const totalAbsents = allDaysInMonth.filter(day => {
      const dateObj = new Date(day.date);
      const dayOfWeek = dateObj.toLocaleDateString('en-US', { weekday: 'long' });
      const formattedDate = moment(day.date).format('YYYY-MM-DD');
      const isHoliday = holidayDetailsMap.has(formattedDate);
      // Only count as absent if it's a shift day, not a holiday, not a weekend, and marked as Absent
      return (
        shiftDays.includes(dayOfWeek) &&
        day.type === 'Absent' &&
        !isHoliday
      );
    }).length;
    
    // Prepare response data
    const combinedData = {
      summary: {
        ...attendanceData,
        totalDays: attendanceRecords.length,
        totalLeaves: leaveRecords.length,
        totalHolidays: holidayDates.size,
        totalAbsents,
        employeeName: employee.name,
        monthName,
      },
      details: allDaysInMonth.map((day) => {
        const dateObj = new Date(day.date);
        const dayOfWeek = dateObj.toLocaleDateString('en-US', { weekday: 'long' });
        const dayMapping = {
          Sunday: 'Sun',
          Monday: 'Mon',
          Tuesday: 'Tue',
          Wednesday: 'Wed',
          Thursday: 'Thu',
          Friday: 'Fri',
          Saturday: 'Sat',
        };
        const shortDay = dayMapping[dayOfWeek];
        const formattedDate = moment(day.date).format('YYYY-MM-DD');
        console.log("holidayDetailsMap",holidayDetailsMap);
        if (holidayDetailsMap.has(formattedDate) && shiftDays.includes(dayOfWeek)) {
          const holidayDetail = holidayDetailsMap.get(formattedDate);
          return { 
            date: day.date,
            dayOfWeek: shortDay,
            type: 'Offical Holiday',
            holidayName: holidayDetail.name,
            holidayDescription: holidayDetail.description
          };
        }
        if (shiftDays.includes(dayOfWeek) && day.type === 'Attendance') {
          const dailyHours = calculateDailyHours(day.checkIn, day.checkOut);
          return {
            date: day.date,
            dayOfWeek: shortDay,
            checkIn: day.checkIn || 'N/A',
            checkOut: day.checkOut || 'N/A',
            dailyHours: dailyHours,
            type: 'Attendance',
          };
        } else if (day.type === 'Leave') {
          return { date: day.date, dayOfWeek: shortDay, type: 'Leave' };
        } else if (!shiftDays.includes(dayOfWeek)) {
          return { date: day.date, dayOfWeek: shortDay, type: 'Weekend' };
        }
        return { date: day.date, dayOfWeek: shortDay, type: 'Absent' };
      }),
    };

    return res.json(combinedData);
  } catch (error) {
    console.error('Error in summary:', error);
    return res.status(500).json({
      message: 'Error fetching monthly summary data',
      error: error.message,
    });
  }
};
const getAbsentDays = async (req, res) => {
    
  
    try {
      const { employeeId, month } = req.query;
  
      // Validate inputs
      if (!employeeId) return res.status(400).json({ error: 'Employee ID is required' });
      if (!month) return res.status(400).json({ error: 'Month is required' });
  
      const parsedDate = new Date(decodeURIComponent(month));
      if (isNaN(parsedDate.getTime())) {
        return res.status(400).json({ error: 'Invalid month format' });
      }
  
      const year = parsedDate.getFullYear();
      const monthIndex = parsedDate.getMonth();
      const startOfMonth = moment.utc([year, monthIndex, 1]).toDate();
      const today = new Date();
      const isCurrentMonth = year === today.getFullYear() && monthIndex === today.getMonth();
      const endOfMonth = isCurrentMonth
        ? today
        : moment.utc(startOfMonth).endOf('month').toDate();
  
      console.log("startOfMonth: ",startOfMonth," endOfMonth: ",endOfMonth);
          // 1) Fetch user + shift + attendance + leave in one go
    const user = await User.findByPk(employeeId, {
      include: [
        { model: Shift, as: 'shift' },
        {
          model: CheckInOut,
          as: 'checkInOuts',
          where: { checkDate: { [Op.between]: [startOfMonth, endOfMonth] } },
          required: false
        },
        {
          model: Leave,
          as: 'leaves',
          where: {
            [Op.or]: [
              { startDate: { [Op.between]: [startOfMonth, endOfMonth] } },
              { endDate:   { [Op.between]: [startOfMonth, endOfMonth] } }
            ]
          },
          required: false
        }
      ]
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const shift = user.shift;
    if (!shift?.days?.length) {
      return res.status(200).json({
        absentDates: [],
        message: 'No working days defined in shift for this user'
      });
    }
    console.log("Shift data", data)
    // 2) Build the set of workdays for that shift
    const workdays = new Set(shift.days);  // e.g. ['Monday','Wednesday',...]

    // 3) Generate all calendar-dates in [startOfMonth..endOfMonth] that fall on a shift day
    const workDates = [];
let m = moment.utc(startOfMonth);

// loop until m > endOfMonth
while (m.isSameOrBefore(endOfMonth, 'day')) {
  const dayName = m.format('dddd');  // e.g. "Monday"
  console.log('[DEBUG] checking', m.format(), '→', dayName);
  console.log(workdays.has(dayName));
  if (workdays.has(dayName)) {
    
    workDates.push(m.format('YYYY-MM-DD'));
    console.log('[DEBUG] Work date →', workDates);
  }
  m = m.add(1, 'day');
}
console.log('[DEBUG] Work dates →', workDates);
// 3.2. Exclude holidays from workDates
const holidays = await PublicHoliday.findAll({
  where: {
    institutionId: shift.institutionId,
    startDate: { [Op.between]: [startOfMonth, endOfMonth] }
  }
}); 
const holidayDates = new Set();

for (const h of holidays) {
  const from = moment.max(moment.utc(startOfMonth), moment.utc(h.startDate));
  const to   = moment.min(moment.utc(endOfMonth),   moment.utc(h.endDate));
  for (
    let d = from.clone();
    d.isSameOrBefore(to, 'day');
    d.add(1, 'day')
  ) {
    holidayDates.add(d.format('YYYY-MM-DD'));
  }
}

// Now filter workDates
const workDatesWithoutHolidays = workDates.filter(
  d => !holidayDates.has(d)
);
    // 4) Pull your two loaded associations off `user`
    const attendanceRecords = user.checkInOuts;  // all checks in the period
    const leaveRecords      = user.leaves;       // all leaves overlapping the period

    // 5) Flatten them into a single Set of YYYY-MM-DD strings
    const attendedOrLeaveDates = new Set([
      // check-in dates
      ...attendanceRecords.map(r => moment(r.checkDate).format('YYYY-MM-DD')),

      // every calendar day of each leave span
      ...leaveRecords.flatMap(r => {
        const dates = [];
        const from = new Date(Math.max(startOfMonth, new Date(r.startDate)));
        const to   = new Date(Math.min(endOfMonth, new Date(r.endDate)));
        for (let d = new Date(from); d <= to; d.setUTCDate(d.getUTCDate() + 1)) {
          dates.push(moment(d).format('YYYY-MM-DD'));
        }
        return dates;
      })
    ]);

    // 6) Absent = those workDates *not* in attendedOrLeaveDates
    //const absentDates = workDates.filter(d => !attendedOrLeaveDates.has(d));
    const absentDates = workDatesWithoutHolidays.filter(d => !attendedOrLeaveDates.has(d));
    return res.status(200).json({ absentDates });
  } catch (error) {
    console.error('Error fetching absent days:', error);
    return res.status(500).json({ error: 'Failed to fetch absent days' });
  }
};  
const getCheckInOutData = async (req, res) => {
    const date = moment().startOf('day');
    const formattedDate = date.format('YYYY-MM-DD');
  
    try {
        const { shiftId } = req.query;
        if (!shiftId) return res.status(400).json({ error: 'Shift ID is required' });

        // Fetch shift data
        const shiftData = await Shift.findByPk(shiftId);
        if (!shiftData) {
            return res.status(404).json({ error: 'Shift not found' });
        }

        // Check if employees array exists and has data
        if (!Array.isArray(shiftData.employees) || shiftData.employees.length === 0) {
            return res.status(200).json({ 
                message: 'No employees assigned yet',
                data: []
            });
        }

        const employeeIds = shiftData.employees;
        console.log('Employee IDs:', employeeIds);

        // Fetch check-in/out and leave data in parallel
        const [checkInOutData, leaveData] = await Promise.all([
            CheckInOut.findAll({
                where: {
                    checkDate: formattedDate,
                    employeeId: { [Op.in]: employeeIds }
                },
                include: [{
                    model: User,
                    attributes: ['name']
                }]
            }),
            Leave.findAll({
                where: {
                    employeeId: { [Op.in]: employeeIds },
                    leaveDate: formattedDate
                }
            })
        ]);

        // Map check-in/out data
        const checkInOutMap = new Map(
            checkInOutData.map(item => [
                item.employeeId.toString(),
                {
                    checkIn: item.checkInTime,
                    checkOut: item.checkOutTime,
                    totalHours: item.checkOutTime
                        ? moment(item.checkOutTime, 'HH:mm').diff(moment(item.checkInTime, 'HH:mm'), 'hours', true)
                        : 0
                }
            ])
        );

        // Map leave data
        const leaveMap = new Set(leaveData.map(item => item.employeeId.toString()));

        // Build result array
        const result = await Promise.all(
            employeeIds.map(async (employeeId) => {
                const employee = await User.findByPk(employeeId, { attributes: ['id', 'name'] });
                const checkInOut = checkInOutMap.get(employeeId.toString());
                const isOnLeave = leaveMap.has(employeeId.toString());

                return {
                    id: employee?.id || employeeId,
                    name: employee?.name || 'Unknown Employee',
                    loggedIn: !!checkInOut,
                    onLeave: isOnLeave,
                    checkIn: checkInOut?.checkIn || 'Not checked in',
                    checkOut: checkInOut?.checkOut || 'Not checked out',
                    totalHours: checkInOut ? checkInOut.totalHours.toFixed(2) : '0.00'
                };
            })
        );

        // Check if no one has checked in yet
        const hasAnyCheckIns = result.some(employee => employee.loggedIn);
        const message = !hasAnyCheckIns ? 'Employees assigned but no check-ins yet' : undefined;

        res.status(200).json({
            message,
            data: result
        });

    } catch (err) {
        console.error('Error fetching check-in/out data:', err);
        res.status(500).json({ error: 'Failed to fetch check-in/out data' });
    }
};
const summaryLastTwoMonth = async (req, res) => {
  console.log("---------summaryLastTwoMonth----------");
  try {
    const { employeeId } = req.params;

    if (!employeeId) {
      return res.status(400).json({ message: 'Employee ID is required' });
    }

    // Calculate date ranges for the two months before the current month
    const now = moment().utc();
    const lastMonthStart = now.clone().subtract(1, 'months').startOf('month').toDate();
    const lastMonthEnd = now.clone().subtract(1, 'months').endOf('month').toDate();
    const twoMonthsAgoStart = now.clone().subtract(2, 'months').startOf('month').toDate();
    const twoMonthsAgoEnd = now.clone().subtract(2, 'months').endOf('month').toDate();

    console.log("2 month summary", twoMonthsAgoStart, "//", lastMonthEnd);

    const monthNames = [
      moment(twoMonthsAgoStart).format('MMMM YYYY'),
      moment(lastMonthStart).format('MMMM YYYY'),
    ];

    // Fetch the user to get their shiftId
    const user = await User.findByPk(employeeId, {
      include: [{ model: Shift, as: 'shift' }],
    });

    if (!user || !user.shift) {
      return res.status(404).json({ message: 'No shift found for employee' });
    }
    console.log("in get check in out data",user.shift);
    user.shift.days = Array.isArray(user.shift.days)
  ? user.shift.days
  : JSON.parse(user.shift.days);
    const shifts = [user.shift]; // Since User belongs to one Shift
    
    // Fetch check-in records for the employee
    const checkInRecords = await CheckInOut.findAll({
      where: {
        userId: employeeId, // Use employeeId instead of userId
        checkDate: { [Op.between]: [twoMonthsAgoStart, lastMonthEnd] },
      },
    });
    console.log("checkInRecords",checkInRecords);
    // Precompute shift days for each month
    const monthlyShiftDays = {};
    monthNames.forEach((month, index) => {
      const start = index === 0 ? twoMonthsAgoStart : lastMonthStart;
      const end = index === 0 ? twoMonthsAgoEnd : lastMonthEnd;
      if (user && user.shift && typeof user.shift.days === "string") {
        try {
          user.shift.days = JSON.parse(user.shift.days);
        } catch {
          user.shift.days = [];
        }
      }
      monthlyShiftDays[month] = calculateShiftDaysInRange(start, end, shifts);
    });
    console.log("monthlyShiftDays",monthlyShiftDays);
    // Build check-in map for quick lookup
    const checkInMap = new Map(
      checkInRecords.map(record => [
        moment(record.checkDate).format('YYYY-MM-DD'),
        record.checkInTime,
      ])
    );
    console.log("checkInMap",checkInMap);
    // Calculate summaries
    const monthlyAttendance = {};
    monthNames.forEach(month => {
      monthlyAttendance[month] = {
        totalAttendance: 0,
        absences: 0,
        tardies: 0,
      };
      console.log("monthlyAttendance",monthlyAttendance);
      const shiftDays = monthlyShiftDays[month];
      console.log("shift days",shiftDays);
      const earliestShiftStart = shifts.reduce((min, shift) => {
        const shiftTime = parseTimeToMinutes(shift.startTime);
        return shiftTime < min ? shiftTime : min;
      }, Infinity);

      shiftDays.forEach(day => {
        const checkInTime = checkInMap.get(day);
        if (checkInTime) {
          const checkInMinutes = parseTimeToMinutes(checkInTime);
          if (checkInMinutes - earliestShiftStart > 5) {
            monthlyAttendance[month].tardies++;
          } else {
            monthlyAttendance[month].totalAttendance++;
          }
        } else {
          monthlyAttendance[month].absences++;
        }
      });
    });
    console.log("monthly attendance",monthlyAttendance);
    res.json({ employeeId, monthlyAttendance });
  } catch (error) {
    console.error('Error fetching monthly attendance data:', error.message, error.stack);
    res.status(500).json({ message: 'Error fetching monthly attendance data' });
  }
};
// Helper function to calculate shift days in a date range
function calculateShiftDaysInRange(start, end, shifts) {
const shiftDays = new Set(shifts.flatMap(shift => shift.days || []));
const daysInRange = [];
let currentDate = moment(start);

while (currentDate.isSameOrBefore(end)) {
    const dayName = currentDate.toDate().toLocaleDateString('en-US', { weekday: 'long' });
    if (shiftDays.has(dayName)) {
    daysInRange.push(currentDate.format('YYYY-MM-DD'));
    }
    currentDate.add(1, 'day');
}
return daysInRange;
}
// Helper function to convert time string (e.g., "09:00 AM") to minutes since midnight
function parseTimeToMinutes(timeStr) {
const [time, period] = timeStr.split(' ');
let [hours, minutes] = time.split(':').map(Number);

if (period === 'PM' && hours !== 12) hours += 12;
if (period === 'AM' && hours === 12) hours = 0;

return hours * 60 + minutes;
}  
const currentCheck = async (req, res) => {
    const { CheckInOut } = require('../models');
    const { userId, date } = req.body;
  
    try {
      // Validate inputs
      if (!userId) {
        return res.status(400).json({ error: 'User ID is required' });
      }
      if (!date) {
        return res.status(400).json({ error: 'Date is required' });
      }
  
      const utccheckDate = moment.utc(date, 'YYYY-MM-DD', true);
      if (!utccheckDate.isValid()) {
        return res.status(400).json({ error: 'Invalid date format' });
      }
  
      // Fetch the record using Sequelize
      const check = await CheckInOut.findOne({
        where: {
          userId, // Changed from userId to employeeId to match your schema
          checkDate: utccheckDate.toDate(),
        },
      });
  
      // Prepare response data
      const checkTime = {
        checkIn: check ? check.checkInTime : null,
        checkOut: check ? check.checkOutTime : null,
      };
  
      res.status(200).json({ message: 'Successfully retrieved current check', checkTime });
    } catch (error) {
      console.error('Error fetching current check:', error);
      res.status(500).json({ error: 'Failed to fetch current check' });
    }
  };

  
async function shiftMonthlySummary({ shiftId, month, institutionKey }) {
  // Fetch shift info
  const institution = await Institution.findOne({
    where: { uniqueKey: institutionKey }
  });
  const institutionId = institution ? institution.id : null;
  const shift = await Shift.findByPk(shiftId);
  if (!shift) throw new Error('Shift not found');
  const monthMoment = moment(month, ['YYYY-MM', 'MMMM']);
  const monthName = monthMoment.format('MMMM YYYY');
  const startOfMonth = monthMoment.clone().startOf('month').format('YYYY-MM-DD');
  const endOfMonth = monthMoment.clone().endOf('month').format('YYYY-MM-DD');
  let shiftDays = shift.days || [];
  if (typeof shiftDays === 'string') {
    try {
      shiftDays = JSON.parse(shiftDays);
    } catch {
      shiftDays = [];
    }
  }
  let shiftTimes = {};
  if (shift.mode === 'standard') {
    // All scheduled days have the same start/end
    (Array.isArray(shiftDays) ? shiftDays : []).forEach(day => {
      shiftTimes[day] = { start: shift.startTime, end: shift.endTime };
    });
  } else if (shift.mode === 'advanced') {
    // Each day can have an override or fall back to the main time
    (Array.isArray(shiftDays) ? shiftDays : []).forEach(day => {
      if (shift.overrides && shift.overrides[day]) {
        shiftTimes[day] = {
          start: shift.overrides[day].start,
          end: shift.overrides[day].end,
        };
      } else {
        shiftTimes[day] = { start: shift.startTime, end: shift.endTime };
      }
    });
  }
  // Fetch all assigned employees
  const employees = await User.findAll({
    where: { shiftId, institutionKey },
    attributes: ['id', 'name', 'role'],
  });

  // Fetch public holidays for the institution, intersecting with the month
  const holidays = await PublicHoliday.findAll({
    where: {
      institutionId,
      [Op.or]: [
        { startDate: { [Op.between]: [startOfMonth, endOfMonth] } },
        { endDate: { [Op.between]: [startOfMonth, endOfMonth] } },
        {
          startDate: { [Op.lte]: startOfMonth },
          endDate: { [Op.gte]: endOfMonth }
        }
      ]
    }
  });
  console.log("holidays",holidays);
  const holidayNames = holidays.map(h => h.name);

  // Generate all days in the month for the shift days
  const allDaysInMonth = [];
  let date = moment(startOfMonth);
  while (date.isSameOrBefore(endOfMonth)) {
    const dayName = date.format('dddd');
    if (shiftDays.includes(dayName)) {
      allDaysInMonth.push(date.clone().format('YYYY-MM-DD'));
    }
    date.add(1, 'day');
  }
  const totalDaysScheduled = allDaysInMonth.length;
  const totalEmployeesAssigned = employees.length;
  const totalHoursScheduled = totalDaysScheduled * totalEmployeesAssigned *
    (moment(shift.endTime, 'HH:mm').diff(moment(shift.startTime, 'HH:mm'), 'hours', true));

  // Per-employee stats
  const employeesStats = [];

  for (const emp of employees) {
    // Fetch attendance for this employee
    const attendanceRecords = await CheckInOut.findAll({
      where: {
        userId: emp.id,
        checkDate: { [Op.between]: [startOfMonth, endOfMonth] }
      }
    });
    // Fetch leaves for this employee
    const leaveRecords = await Leave.findAll({
      where: {
        userId: emp.id,
        startDate: { [Op.between]: [startOfMonth, endOfMonth] },
        status: "approved"
      }
    });

    let daysAttended = attendanceRecords.length;
    let holidaysCount = 0;
    let totalHours = 0;
    let lateHours = 0, earlyLeaveHours = 0, overTimeHours = 0;

    for (const record of attendanceRecords) {
      // Get the record date (assuming record.date exists)
      const recordDate = moment(record.date, 'YYYY-MM-DD');
      const lastDayOfMonth = moment(recordDate).endOf('month');
    
      // Check if this is the last day and checkOutTime is missing
      let checkOutTime = record.checkOutTime;
      console.log('DEBUG:', {
        date: record.date,
        isLastDay: recordDate.isSame(lastDayOfMonth, 'day'),
        checkOutTime: record.checkOutTime
      });
      if (
        recordDate.isSame(lastDayOfMonth, 'day') &&
        (!checkOutTime || checkOutTime === '' || checkOutTime === 'Not yet checked out')
      ) {
        // Assume check-out at scheduled end of shift
        checkOutTime = shift.endTime;
        console.log("fuck you");
      }
    
      // Calculate hours as usual
      const dailyHours = moment(checkOutTime, 'HH:mm').diff(
        moment(record.checkInTime, 'HH:mm'),
        'hours',
        true
      );
      totalHours += dailyHours;
    
      const scheduledStart = moment(shift.startTime, 'HH:mm');
      const scheduledEnd = moment(shift.endTime, 'HH:mm');
      const actualStart = moment(record.checkInTime, 'HH:mm');
      const actualEnd = moment(checkOutTime, 'HH:mm');
    
      if (actualStart.isAfter(scheduledStart)) {
        lateHours += actualStart.diff(scheduledStart, 'hours', true);
      }
      if (actualEnd.isBefore(scheduledEnd)) {
        earlyLeaveHours += scheduledEnd.diff(actualEnd, 'hours', true);
      }
      if (actualEnd.isAfter(scheduledEnd)) {
        overTimeHours += actualEnd.diff(scheduledEnd, 'hours', true);
      }
      if (actualStart.isBefore(scheduledStart)) {
        overTimeHours += scheduledStart.diff(actualStart, 'hours', true);
      }
    }

    // Count holidays for this employee in shift days
    const holidaysCountForEmp = holidays.reduce((acc, h) => {
      let current = moment(h.startDate);
      const end = moment(h.endDate);
      while (current.isSameOrBefore(end)) {
        if (shiftDays.includes(current.format('dddd'))) {
          acc++;
        }
        current.add(1, 'day');
      }
      return acc;
    }, 0);

    // Days absent = scheduled - attended - holidays - leaves
    const daysOnLeave = leaveRecords.length;
    console.log("daysOnLeave",daysOnLeave);
    const daysAbsent = totalDaysScheduled - daysAttended - holidaysCountForEmp - daysOnLeave;

    employeesStats.push({
      id: emp.id,
      name: emp.name,
      role: emp.role,
      daysScheduled: totalDaysScheduled,
      daysAttended,
      daysAbsent,
      overTimeHours,
      holidays: holidaysCountForEmp,
      totalHours: totalHours.toFixed(2),
      lateHours: lateHours.toFixed(2),
      earlyLeaveHours: earlyLeaveHours.toFixed(2),
      leaves: daysOnLeave,
    });
  }
  const totalDaysAttended = employeesStats.reduce((sum, emp) => sum + emp.daysAttended, 0);
  const averageDailyAttendance = (totalDaysAttended / totalDaysScheduled).toFixed(2);
  const totalHoursWorked = Number(employeesStats.reduce((sum, emp) => sum + emp.totalHours, 0)) ;
  const attendanceRate = (
    (totalDaysAttended / (totalDaysScheduled * totalEmployeesAssigned)) * 100
  ).toFixed(2) + '%';
  // Final return object
    return {
      monthName,
      shiftName: shift.name,
      shiftType: shift.mode,
      scheduleDescription: `${Array.isArray(shiftDays) ? shiftDays.join(', ') : ''}, ${shift.startTime}–${shift.endTime}`,
      shiftTimes,
      summaryMetrics: [
        { label: "Total Days Scheduled", value: totalDaysScheduled },
        { label: "Total Employees Assigned", value: totalEmployeesAssigned },
        { label: "Total Hours Scheduled", value: totalHoursScheduled.toFixed(2) },
        { label: "Total Hours Worked", value: totalHoursWorked.toFixed(2) },
        { label: "Holiday Names", value: holidayNames.join(', ') },
        { label: "Average Daily Attendance", value: averageDailyAttendance },
        { label: "Average Attendance Rate", value: attendanceRate }

      ],
      employees: employeesStats,
    };
  }
  
  

module.exports = {
calculateTotalHours,
calculateTimeShift,
fetchUserMonthlyHistory,
fetchAdminMonthlyHistory,
//getMonthlySummary,
summary,
shiftMonthlySummary,
getAbsentDays,
getCheckInOutData,
summaryLastTwoMonth,
getMonthlyHistoryMonth, // Add new function
getLastMonthlyHistory,
currentCheck,
};