const { CheckInOut, Shift, User, Leave, ExtraHoursAdjustment } = require('../models');
const moment = require('moment-timezone'); 
const  {getEmployeeShifts}  = require('./shift.controller');
const { fetchEmployeeLeavesForMonth } = require('./leaves.controller');
const { checkTimeFormat12,normalizeTimeTo24Hour  } = require('../utils/timeUtils');
const { getIo } = require("../config/websocket");
const { sendPushNotification } = require("../utils/fcmTokenUtil");
// Calculate Total Hours
const calculateTotalHours = async (userId, dateString) => {
  const date = moment(new Date(dateString));
  const startDate = date.startOf('month').toDate();
  const endDate = date.clone().add(1, 'month').startOf('month').toDate();
  try {
    const sessions = await CheckInOut.findAll({
      where: {
        userId,
        checkDate: { [sequelize.Op.gte]: startDate, [sequelize.Op.lt]: endDate },
        checkOutTime: { [sequelize.Op.ne]: null } // Only include records with check-out
      }
    });

    let totalMinutes = 0;
    sessions.forEach(entry => {
      const checkInTime = moment(convertTo24HourFormat(entry.checkInTime), 'HH:mm');
      const checkOutTime = moment(convertTo24HourFormat(entry.checkOutTime), 'HH:mm');
      totalMinutes += Math.abs(checkOutTime.diff(checkInTime, 'minutes'));
    });

    const totalHours = (totalMinutes / 60).toFixed(2);
    return { totalHours, totalMinutes };
  } catch (err) {
    console.error('Error calculating total hours:', err);
    throw err;
  }
};
  
const calculateTotalLateHours = async (employeeId, month, year) => {
  let startDate = new Date(year, month - 1);
  let endDate;
  const now = new Date();
  if (now.getFullYear() === year && now.getMonth() === month - 1) {
      // If the current date is in the specified month and year
      endDate = new Date(year, month - 1, now.getDate()); // Start of today
  } else {
      // Otherwise, set endDate to the start of the next month
      endDate = new Date(year, month, 1);
  }
  try {
      const sessions = await CheckInOut.find({
          employeeId: new mongoose.Types.ObjectId(employeeId),
          checkDate: { $gte: startDate, $lt: endDate },
      });
      let lateMinutes = 0;
      let extraMInutes = 0;
      let checkOutTime;
      let checkInTime;


      sessions.forEach(entry => {
        if( entry.checkOutTime == null){
          return;
          }else{
            checkInTime = moment( convertTo24HourFormat(entry.checkInTime), 'HH:mm');
            checkOutTime = moment(convertTo24HourFormat(entry.checkOutTime), 'HH:mm');
          }
          console.log(Math.abs(checkOutTime.diff(checkInTime, 'minutes')))
          const diffInMinutes = 480 - Math.abs(checkOutTime.diff(checkInTime, 'minutes'));
          console.log(diffInMinutes)
          if(diffInMinutes<=0){
             extraMInutes += Math.abs(diffInMinutes);
          }else{
             lateMinutes += Math.abs(diffInMinutes);
          }
      });
      const totalExtraHours = (extraMInutes / 60).toFixed(2);
      const totalLateHours = (lateMinutes / 60).toFixed(2);
      console.log(`Extra And lates Hours worked by employee ${employeeId} in month:${month} ${totalExtraHours}:${totalLateHours}`);
      return [ totalExtraHours, totalLateHours ];
  } catch (err) {
      console.error('Error calculating Ex/La hours:', err);
  }
};  
//Time Shift 
const calculateTimeShift = async (employeeId, month, year, shiftStart, shiftEnd) => {
  let startDate = new Date(year, month - 1);
  let endDate;
  const indexmonth = startDate.getMonth()+1;
  console.log(indexmonth);
  const now = new Date();
  if (now.getFullYear() === year && now.getMonth() === month - 1) {
      endDate = new Date(year, month - 1, now.getDate()); 
  } else {
      endDate = new Date(year, month, 1); 
  }

  try {
      const sessions = await CheckInOut.find({
          employeeId: new mongoose.Types.ObjectId(employeeId),
          checkDate: { $gte: startDate, $lt: endDate },
      });
      const extraAdjusmentHoursRecords = await ExtraHoursAdjustment.find({
        employeeId: new mongoose.Types.ObjectId(employeeId),
          month: indexmonth
      })
      let addedHoures =0;
      extraAdjusmentHoursRecords.forEach(entry => {
        addedHoures = addedHoures + entry.addedHours
      })
      console.log(addedHoures)
      // Initialize counters
      let lateMinutes = 0;
      let earlyLeaveMinutes = 0;
      let earlyArrivalMinutes = 0;
      let extraAttendanceMinutes = 0;

      sessions.forEach(entry => {
        if (entry.checkOutTime == null) {
          return;
        } else {
          // Convert check-in/out times to moment objects
          const checkInTime = moment(convertTo24HourFormat(entry.checkInTime), 'HH:mm');
          const checkOutTime = moment(convertTo24HourFormat(entry.checkOutTime), 'HH:mm');

          // Convert shift start/end times to moment objects
          const shiftStartTime = moment(shiftStart, 'HH:mm');
          const shiftEndTime = moment(shiftEnd, 'HH:mm');

          // Calculate late arrival and early arrival
          if (checkInTime.isAfter(shiftStartTime)) {
            lateMinutes += checkInTime.diff(shiftStartTime, 'minutes');
          } else {
            earlyArrivalMinutes += shiftStartTime.diff(checkInTime, 'minutes');
          }

          // Calculate early leave and extra attendance
          if (checkOutTime.isBefore(shiftEndTime)) {
            earlyLeaveMinutes += shiftEndTime.diff(checkOutTime, 'minutes');
          } else {
            extraAttendanceMinutes += checkOutTime.diff(shiftEndTime, 'minutes');
          }
        }
      });

      // Convert total minutes to hours with two decimal points
      const totalLateHours = (lateMinutes / 60).toFixed(2);
      const totalEarlyLeaveHours = (earlyLeaveMinutes / 60).toFixed(2);
      const totalEarlyArrivalHours = (earlyArrivalMinutes / 60).toFixed(2);
      const totalExtraAttendanceHours = (extraAttendanceMinutes / 60).toFixed(2);

      console.log(`For employee ${employeeId} in month ${month}:`);
      console.log(`- Late Hours: ${totalLateHours}`);
      console.log(`- Early Leave Hours: ${totalEarlyLeaveHours}`);
      console.log(`- Early Arrival Hours: ${totalEarlyArrivalHours}`);
      console.log(`- Extra Attendance Hours: ${totalExtraAttendanceHours}`);
      console.log(`- Extra adjusment Hours: ${addedHoures}`);
      return {
        lateHours: totalLateHours,
        earlyLeaveHours: totalEarlyLeaveHours,
        earlyArrivalHours: totalEarlyArrivalHours,
        extraAttendanceHours: totalExtraAttendanceHours,
        extraAdjusmentHours: addedHoures
      };
  } catch (err) {
      console.error('Error calculating time shifts:', err);
  }
};
const calculateTimeShift1 = async (employeeId, month, year, shiftStart, shiftEnd) => {
  // 1. Get the user and their shift
  const user = await User.findByPk(employeeId, { include: [{ model: Shift, as: 'shift' }] });
  if (!user || !user.shift) throw new Error('User or shift not found');
  const shift = user.shift;
  
  // 2. Prepare dates
  let startDate = new Date(year, month - 1, 1); // Start of the month
  let endDate = new Date(year, month, 1); // Start of next month
  const now = new Date();
  if (now.getFullYear() === year && now.getMonth() === month - 1) {
    endDate = new Date(year, month - 1, now.getDate()); // Up to today
  }
  // 3. Get all check-ins/outs for that month
  const sessions = await CheckInOut.findAll({
    where: {
      userId: employeeId,
      checkDate: { [Op.gte]: startDate, [Op.lt]: endDate },
    },
  });
  // 4. Get extra hours adjustments
  const extraAdjusmentHoursRecords = await ExtraHoursAdjustment.findAll({
    where: { userId: employeeId, month },
  });
  let addedHoures = 0;
  extraAdjusmentHoursRecords.forEach(entry => {
    addedHoures += entry.addedHours || 0;
  });
  let lateMinutes = 0, earlyLeaveMinutes = 0, earlyArrivalMinutes = 0, extraAttendanceMinutes = 0;
  try {
    // 5. Iterate over each attendance
  for (const entry of sessions) {
    if (!entry.checkOutTime) continue;
    const dayName = moment(entry.checkDate).format('dddd'); // e.g., 'Monday'

    // Get shift time for this day
    let shiftStart, shiftEnd;
    if (shift.mode === 'advanced' && shift.overrides && shift.overrides[dayName]) {
      shiftStart = shift.overrides[dayName].start;
      shiftEnd = shift.overrides[dayName].end;
    } else {
      shiftStart = shift.startTime;
      shiftEnd = shift.endTime;
    }
    // Convert times to moment
    const checkInTime = moment(entry.checkInTime, 'HH:mm:ss');
    const checkOutTime = moment(entry.checkOutTime, 'HH:mm:ss');
    const shiftStartTime = moment(shiftStart, 'HH:mm:ss');
    const shiftEndTime = moment(shiftEnd, 'HH:mm:ss');

    if (!checkInTime.isValid() || !checkOutTime.isValid()) continue;
       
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
  }

  return {
    lateHours: (lateMinutes / 60).toFixed(2),
    earlyLeaveHours: (earlyLeaveMinutes / 60).toFixed(2),
    earlyArrivalHours: (earlyArrivalMinutes / 60).toFixed(2),
    extraAttendanceHours: (extraAttendanceMinutes / 60).toFixed(2),
    extraAdjusmentHours: addedHoures,
  };

  } catch (err) {
    console.error('Error:', err);
  }
};
//---------Main Functions------------
// Adding record from admin side 
exports.add = async (req, res) => {
  try {
    const { userId, checkDate, checkInTime, checkOutTime, timeZone } = req.body;

    // Validate input
    if (!userId || !checkDate || !checkInTime || !timeZone) {
      return res.status(400).json({ message: 'userId, checkDate, checkInTime, and timeZone are required' });
    }
    let normalizedCheckInTime;
    let normalizedCheckOutTime;
    try {
      normalizedCheckInTime = normalizeTimeTo24Hour(checkInTime);
      if (checkOutTime) {
        normalizedCheckOutTime = normalizeTimeTo24Hour(checkOutTime);
        // Validate checkOutTime is after checkInTime
        if (normalizedCheckOutTime <= normalizedCheckInTime) {
          return res.status(400).json({ message: 'checkOutTime must be after checkInTime' });
        }
      }
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }


    // Validate timeZone
    if (!moment.tz.zone(timeZone)) {
      return res.status(400).json({ message: 'Invalid timeZone' });
    }
    // const dateObj = new Date(checkDate);
    // if (isNaN(dateObj.getTime())) {
    //   return res.status(400).json({ message: 'Invalid date format' });
    // }

    // Check for existing record
    // Check for existing record
    const formattedDate = moment(checkDate).format('YYYY-MM-DD');
    const existingRecord = await CheckInOut.findOne({
      where: {
        userId,
        checkDate: formattedDate,
      },
    });
    if (existingRecord) {
      return res.status(409).json({ message: 'A record for this user and date already exists' });
    }

    // Create new record
    const newCheck = await CheckInOut.create({
      userId,
      checkDate: formattedDate,
      checkInTime: normalizedCheckInTime,
      checkOutTime: normalizedCheckOutTime || null,
      timeZone
    });

    res.status(201).json({ message: 'Check-day record added successfully', data: newCheck });
  } catch (error) {
    console.error('Error adding record:', error);
    res.status(500).json({ message: `Internal server error: ${error.message}` });
  }
};
// search based on check data
exports.checkDate = async (req, res) => {
  try {
    const { date, employeeId } = req.query;

    // Validate input
    if (!date) {
      return res.status(400).json({ message: 'Date query parameter is required' });
    }

    if (!employeeId) {
      return res.status(400).json({ message: 'Employee ID query parameter is required' });
    }

    // Convert date from string to Date object
    // Check for valid date
    // Parse and validate date
    const parsedDate = moment(date, ['YYYY-MM-DD', moment.ISO_8601], true);
    if (!parsedDate.isValid()) {
      return res.status(400).json({ message: 'Invalid date format: use YYYY-MM-DD or ISO 8601' });
    }

   // Format date for DATEONLY (YYYY-MM-DD)
   const formattedDate = parsedDate.format('YYYY-MM-DD');
    // Normalize date to YYYY-MM-DD for MySQL DATEONLY


    // Find records for the specified date and user ID
    const existingRecords = await CheckInOut.findAll({
      where: {
        checkDate: formattedDate,
        userId: employeeId,
      },
    });

    // Return existing records
    res.status(200).json(existingRecords);
  } catch (error) {
    console.error('Error retrieving records:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};
// Check In

exports.checkIn = async (req, res) => {
  const { userId,checkDate, checkInTime, timeZone } = req.body;
  try {
    //const checkDate = new Date().toISOString().split('T')[0]; // DATEONLY format

    const newCheck = await CheckInOut.create({
      userId,
      checkDate,
      checkInTime: normalizeTimeTo24Hour(checkInTime),
      checkOutTime: null,
      timeZone
    });
    const employeeName = await User.findByPk(userId, { attributes: ['name'], raw: true });

    console.log("employeeName", employeeName);
    const io = getIo();
    io.to('admins').emit('notify_admin', {
      message: `User ${employeeName.name} checked in!`,
      timestamp: Date.now()
    });

    return res.status(200).json({ status: true, message: 'Check-in successful', data: newCheck });
  } catch (err) {
    console.error('Error starting work:', err);
    return res.status(500).json({ error: 'Error starting work' });
  }
};
// Check Out
exports.checkOut = async (req, res) => {
  const { userId, checkOutTime, checkDate } = req.body;
  try {


    const updatedCount = await CheckInOut.update(
      { checkOutTime: normalizeTimeTo24Hour(checkOutTime) },
      {
        where: { userId, checkDate }
         // Returns the updated row (PostgreSQL-specific; use `raw: true` for MySQL if needed)
      }
    );
    console.log("updatedCount:", updatedCount);
    let updatedRows = [];
    if (updatedCount > 0) {
     updatedRows = await CheckInOut.findAll({
        where: { userId, checkDate },
        raw: true // Optional: Returns plain JSON objects instead of Sequelize instances
      });
    
    
    console.log('Updated Count:', updatedCount); // Number of rows updated
    console.log('Updated Rows:', updatedRows);
    const employeeName = await User.findByPk(userId, { raw: true });
    console.log("employeeName", employeeName);
    
    const deviceToken = employeeName.fcmToken;
    console.log("deviceToken", deviceToken);
    sendPushNotification(deviceToken, 'عنوان', 'محتوى الإشعار', { foo: 'bar' });
    
    io.to('admins').emit('notify_admin', {
      message: `User ${employeeName.name} checked out!`,
      timestamp: Date.now()
    });
      return res.status(200).json({ status: true, message: 'Check-out successful', data: updatedRows });
    } else {
      return res.status(404).json({ error: 'Check-in record not found' });
    }
  } catch (err) {
    console.error('Error ending work:', err);
    return res.status(500).json({ error: 'Error ending work' });
  }
  
};
//update
exports.update = async (req, res) => {
  try {
    const { id, checkDate, checkInTime, checkOutTime } = req.body;

    // Validate input
    if (!id) {
      return res.status(400).json({ message: 'id is required' });
    }
    if (!checkDate && !checkInTime && !checkOutTime) {
      return res.status(400).json({ message: 'At least one of checkDate, checkInTime, or checkOutTime is required' });
    }

    // Validate id
    if (!Number.isInteger(Number(id)) || id <= 0) {
      return res.status(400).json({ message: 'Invalid id: must be a positive integer' });
    }

    // Find the existing record to get userId
    const existingRecord = await CheckInOut.findByPk(id);
    if (!existingRecord) {
      return res.status(404).json({ message: 'Check-in/out record not found' });
    }

    // Validate checkDate if provided
    let formattedDate;
    if (checkDate) {
      const parsedDate = moment(checkDate, ['YYYY-MM-DD', moment.ISO_8601], true);
      if (!parsedDate.isValid()) {
        return res.status(400).json({ message: 'Invalid checkDate: use YYYY-MM-DD format' });
      }
      formattedDate = parsedDate.format('YYYY-MM-DD');

      // Check for existing record with same userId and checkDate (excluding current record)
      const dateConflict = await CheckInOut.findOne({
        where: {
          userId: existingRecord.userId,
          checkDate: formattedDate,
          id: { [Op.ne]: id }, // Exclude the record being updated
        },
      });
      if (dateConflict) {
        return res.status(409).json({
          message: 'A record for this user and date already exists',
        });
      }
    }

    // Validate and normalize times
    let normalizedCheckInTime;
    let normalizedCheckOutTime;
    try {
      if (checkInTime) {
        normalizedCheckInTime = normalizeTimeTo24Hour(checkInTime);
      }
      if (checkOutTime) {
        normalizedCheckOutTime = normalizeTimeTo24Hour(checkOutTime);
      }
      // Validate checkOutTime is after checkInTime if both are updated
      if (normalizedCheckInTime && normalizedCheckOutTime && normalizedCheckOutTime <= normalizedCheckInTime) {
        return res.status(400).json({ message: 'checkOutTime must be after checkInTime' });
      }
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }

    // Build update object dynamically
    const updateData = {};
    if (formattedDate) updateData.checkDate = formattedDate;
    if (normalizedCheckInTime) updateData.checkInTime = normalizedCheckInTime;
    if (normalizedCheckOutTime !== undefined) updateData.checkOutTime = normalizedCheckOutTime;

    // Update the record
    const [updatedCount, updatedRecords] = await CheckInOut.update(updateData, {
      where: { id },
      returning: true, // Return the updated record (MySQL/PostgreSQL only)
    });

    if (updatedCount === 0) {
      return res.status(404).json({ message: 'Check-in/out record not found' });
    }

    return res.status(200).json({
      status: true,
      message: 'Updated successfully',
      data: updatedRecords[0],
    });
  } catch (error) {
    console.error('Error updating record:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};
// Get All history
exports.getAllHistory = async(req , res)  =>  {

      const {userId} = req.body;
      const data = await CheckInOut.findAll( {where: {userId} });
      console.log(data);
    
      res.status(200).json({ message: 'successfully' , data });
};
// Monthly History
exports.getMonthlyHistory = async (req, res) => {
   // api to retern history of this month 
  const { employeeId } = req.body;
  
  console.log("Id "+ employeeId);

  try {
    let employeeObjectId = new mongoose.Types.ObjectId(employeeId);
    // Get the current date and calculate the start and end of the month
    console.log("Id obj "+ employeeObjectId);
    const now = moment.tz('Asia/Damascus'); // Current time in the employee's local time zone
    const startOfMonth = now.clone().startOf('month').toDate(); // Start of month in UTC
    const endOfMonth = now.clone().endOf('month').toDate();     // End of month in UTC
    console.log(startOfMonth);
    console.log(endOfMonth);
    // Find records for the employee within the current month (in UTC)
     tempA = await CheckInOut.find({
      employeeId: employeeObjectId,
      checkDate: { $gte: startOfMonth, $lte: endOfMonth }
    });
     // Convert the check-in and check-out times from UTC to local time zone
    // const convertedRecords = tempA.map(record => ({
    //   ...record.toObject(), // Convert the Mongoose document to a plain JS object
    //   checkInTime: moment.utc(record.checkInTime).tz(timeZone).format('YYYY-MM-DD HH:mm:ss'), // Convert to local time
    //   checkOutTime: record.checkOutTime ? moment.utc(record.checkOutTime).tz(timeZone).format('YYYY-MM-DD HH:mm:ss') : null, // Convert if exists
    // }));

    // Respond with the filtered and converted records
    res.status(200).json({ message: 'successfully',  tempA });

  } catch (err) {
    console.error('Error fetching history:', err);
    res.status(500).json({ error: 'Error fetching history' });
  }
};
// Monthly History


async function fetchMonthlyHistory(employeeId, month, page = 1, limit = 50) {
  console.log("Fetching monthly history for employee:", employeeId);

  if (!employeeId || !mongoose.Types.ObjectId.isValid(employeeId)) {
    return { success: false, error: 'Invalid or missing employeeId' };
  }
  if (!month || isNaN(new Date(month).getTime())) {
    return { success: false, error: 'Invalid or missing month' };
  }

  try {
    const date = new Date(month);
    const startDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
    const endDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));

    const employeeObjectId = new mongoose.Types.ObjectId(employeeId);

    const historyData = await CheckInOut.find({
      employeeId: employeeObjectId,
      checkDate: { $gte: startDate, $lte: endDate },
    })
      .sort({ checkDate: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    return { success: true, data: historyData, page, limit, total: historyData.length };
  } catch (error) {
    console.error('Error fetching monthly history:', error.message, error.stack);
    return { success: false, error: `Failed to fetch monthly history: ${error.message}` };
  }
}

exports.getMonthlyHistoryMonth = async (req, res) => {
  const { employeeId, month } = req.body;
  
  const historyResponse = await fetchMonthlyHistory(employeeId, month);

  if (historyResponse.success) {
    res.status(200).json({ message: 'successfully', data: historyResponse.data });
  } else {
    res.status(500).json({ error: historyResponse.error });
  }
};
// Last Month History
exports.getLastMonthlyHistory = async (req, res) => {
  const { employeeId, timeZone } = req.body;

  try {
    // Get the current date and calculate the start and end of the previous month
    const now = moment.tz(timeZone); // Current time in the employee's local time zone
    const startOfLastMonth = now.clone().subtract(1, 'month').startOf('month').toDate(); // Start of last month in UTC
    const endOfLastMonth = now.clone().subtract(1, 'month').endOf('month').toDate();     // End of last month in UTC
    // Find records for the employee within the last month (in UTC)
    const tempA = await CheckInOut.find({
      employeeId: new mongoose.Types.ObjectId(employeeId),
      checkDate: { $gte: startOfLastMonth, $lte: endOfLastMonth }
    });

    // Respond with the filtered and converted records
    res.status(200).json({ message: 'successfully',  tempA });

  } catch (err) {
    console.error('Error fetching history:', err);
    res.status(500).json({ error: 'Error fetching history' });
  }
}; 
// Total Hours
exports.getTotalHours = async (req, res) => {
    const employeeId  = req.body['userId'];
    const month = req.body['month'];
    
    total = await calculateTotalHours(employeeId,month);
    res.status(200).json({ status: true, success: "sendData", total: total });
};
exports.getTotalLateHours = async (req, res) => {
  const employeeId  = req.body['userId'];
  const month = getMonthNumber(req.body['month']);
  const year = req.body['year'];
  [totalExtraHours,totalLateHours] = await calculateTotalLateHours(employeeId,month,year);
  res.status(200).json({ status: true, success: "sendData", totalExtr: totalExtraHours,totalLate:totalLateHours });
};
//Time Shift
exports.timeShift = async (req, res) => {
  const employeeId  = req.body['userId'];
  const month = getMonthNumber(req.body['month']);
  const year = req.body['year'];
  const start = req.body['startTime'];
  const end = req.body['endTime'];
  console.log("TimeShift",employeeId,month,year,start,end);
  const data = await calculateTimeShift1(employeeId,month,year);
  res.status(200).json({ status: true, success: "sendData", data });
};

// Current Check
exports.currentCheck = async(req, res)=> {
  const {userId, date}=req.body;
  const utccheckDate = moment.utc(date).toDate();
  try {
    check = await CheckInOut.findOne({
      employeeId:userId,
      checkDate:utccheckDate
    });
    checkTime = {
      "checkIn":check['checkInTime'],
      "checkOut":check['checkOutTime'],
    }
    res.status(200).json({ message: 'successfully',  checkTime });
  } catch (error) {
    res.status(500).json({ error: 'Error fetching history' });
  }
  };

//summry data
const  calculateAttendanceMetrics = async (employeeId, dateString, shiftStart, shiftEnd) => {
  const indexDate = new Date(dateString);
  const date = moment(new Date(dateString));

  // Start and end of the month
  const startDate = date.startOf('month').format("YYYY-MM-DD");
  const endDate = date.clone().add(1, 'month').startOf('month').format("YYYY-MM-DD"); 
  const indexMonth = indexDate.getMonth()+1;
  try {
    console.log(startDate,endDate)
      const sessions = await CheckInOut.find({
          employeeId: new mongoose.Types.ObjectId(employeeId),
          checkDate: { $gte: startDate, $lt: endDate },
      });
      const leaves = await Leave.find({
        employeeId,
        status: 'Approved', // Only include approved leave requests
        startDate:{ $gte: startDate, $lt: endDate },
      })
      const extraAdjusmentHoursRecords = await ExtraHoursAdjustment.find({
        employeeId: new mongoose.Types.ObjectId(employeeId),
          month: indexMonth
      })
      let addedHoures =0;
      extraAdjusmentHoursRecords.forEach(entry => {
        addedHoures = addedHoures + entry.addedHours
      })
        // Initialize counters for paid and unpaid leave days
        let totalPaidLeaveDays = 0;
        let totalUnpaidLeaveDays = 0;

        // Calculate the count of days for each leave request and accumulate totals
        leaves.map(leave => {
            const leaveStartDate = moment(leave.startDate);
            const leaveEndDate = moment(leave.endDate);
            const durationInDays = leaveEndDate.diff(leaveStartDate, 'days') + 1; // Include both start and end dates

            // Accumulate total days based on leave type
            if (leave.type === 'Paid') {
                totalPaidLeaveDays += durationInDays;
            } else if (leave.type === 'Unpaid') {
                totalUnpaidLeaveDays += durationInDays;
            }
            
        });

      let totalMinutes = 0;
      let lateMinutes = 0;
      let earlyLeaveMinutes = 0;
      let earlyArrivalMinutes = 0;
      let extraAttendanceMinutes = 0;

      sessions.forEach(entry => {
        
          if (entry.checkOutTime == null) {
              return;
          } else {
              const checkInTime = moment(convertTo24HourFormat(entry.checkInTime), 'HH:mm');
              const checkOutTime = moment(convertTo24HourFormat(entry.checkOutTime), 'HH:mm');

              const shiftStartTime = moment(shiftStart, 'HH:mm');
              const shiftEndTime = moment(shiftEnd, 'HH:mm');

              // Calculate total minutes worked
              totalMinutes += Math.abs(checkOutTime.diff(checkInTime, 'minutes'));

              // Calculate late arrival and early arrival
              if (checkInTime.isAfter(shiftStartTime)) {
                  lateMinutes += checkInTime.diff(shiftStartTime, 'minutes');
              } else {
                  earlyArrivalMinutes += shiftStartTime.diff(checkInTime, 'minutes');
              }

              // Calculate early leave and extra attendance
              if (checkOutTime.isBefore(shiftEndTime)) {
                  earlyLeaveMinutes += shiftEndTime.diff(checkOutTime, 'minutes');
              } else {
                  extraAttendanceMinutes += checkOutTime.diff(shiftEndTime, 'minutes');
              }
          }
      });

      const totalHours = (totalMinutes / 60).toFixed(2);
      const totalLateHours = (lateMinutes / 60).toFixed(2);
      const totalEarlyLeaveHours = (earlyLeaveMinutes / 60).toFixed(2);
      const totalEarlyArrivalHours = (earlyArrivalMinutes / 60).toFixed(2);
      const totalExtraAttendanceHours = (extraAttendanceMinutes / 60).toFixed(2);

     
      return {
          totalHours,
          lateHours: totalLateHours,
          earlyLeaveHours: totalEarlyLeaveHours,
          earlyArrivalHours: totalEarlyArrivalHours,
          extraAttendanceHours: totalExtraAttendanceHours,
          totalPaidLeaveDays,
          totalUnpaidLeaveDays,
          extraAdjusmentHours: addedHoures
      };
  } catch (err) {
      console.error('Error calculating attendance metrics:', err);
  }
};

// exports.summry = async (req, res) => {
//   const { employeeId, date } = req.body;

//   try {
//     // Use getEmployeeShifts directly to get the shift data
//     const shiftResponse = await getEmployeeShifts(employeeId);

//     // Check if shifts were successfully fetched and are available
//     if (!shiftResponse || shiftResponse.length === 0) {
//       return res.status(404).json({ message: 'No shifts found for the employee' });
//     }

//     const { startTime: shiftStart, endTime: shiftEnd } = shiftResponse[0];
//     console.log("p ",shiftStart)
//     console.log("p1 ",shiftEnd)
//     // Fetch attendance data
//     const attendanceData = await calculateAttendanceMetrics(employeeId, date, shiftStart, shiftEnd);
//     console.log("a ",attendanceData)
//     // Fetch check-in and check-out history
//     const historyResponse = await fetchMonthlyHistory(employeeId, date);
//     console.log(historyResponse)
    
//     if (historyResponse === null) {
//       return res.json({ message: historyResponse.error || 'Error fetching history data' });
//     }
//     // Sort the history data by date
//     const sortedHistoryData = historyResponse.data.sort((a, b) => 
//       new Date(a.checkDate) - new Date(b.checkDate)
//     );

//     // Combine data as needed
//     const combinedData = {
//       summary: {
//         ...attendanceData,
//         totalDays: sortedHistoryData.length
//       },
//       details: sortedHistoryData.map(entry => ({
//         date: entry.checkDate,
//         checkIn: entry.checkInTime,
//         checkOut: entry.checkOutTime,
//         // You can calculate daily hours here if needed
//         dailyHours: calculateDailyHours(entry.checkInTime, entry.checkOutTime)
//       }))
//     };

//     res.json(combinedData);
//   } catch (error) {
//     console.error('Detailed error:', error);
//     res.status(500).json({ 
//       message: 'Error fetching monthly summary data', 
//       error: error.message || 'Unknown error',
//       stack: error.stack
//     });
//   }
// };

function calculateShiftDaysInMonth(month, shift) {
  const [monthName, year] = month.split(' ');
  const monthIndex = new Date(`${monthName} 1, ${year}`).getMonth();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  let shiftDays = [];

  for (let day = 1; day <= daysInMonth; day++) {
    // const date = new Date(Date.UTC(2024, 8, 1));
    const date = new Date(Date.UTC(year, monthIndex, day));
    const dayOfWeek = date.toLocaleString('en-US', { weekday: 'long' });
    if (shift.days.includes(dayOfWeek)) {

      shiftDays.push(date);
    }
  }

  return shiftDays;
}
// GET /api/attendance/monthly/:employeeId
exports.summryLastTwoMonth = async (req, res) => {
  console.log("---------summryLastTwoMonth----------")
  try {
    const { employeeId } = req.params;

    if (!employeeId) {
      return res.status(400).json({ message: 'Employee ID is required' });
    }

// Calculate date ranges for the two months before current month
const now = new Date();
const lastMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1));
const lastMonthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 0));
const twoMonthsAgoStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3, 1));
const twoMonthsAgoEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 0));

console.log("2 month summary", twoMonthsAgoStart, "//", lastMonthEnd);

const monthNames = [
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1)).toLocaleString('en-US', { month: 'long', year: 'numeric' }),
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toLocaleString('en-US', { month: 'long', year: 'numeric' }),
];
    // Fetch shifts and check-in records in parallel
    const [shifts, checkInRecords] = await Promise.all([
      Shift.find({ employees: employeeId }).lean(),
      CheckInOut.find({
        employeeId,
        checkDate: { $gte: twoMonthsAgoStart, $lte: lastMonthEnd },
      }).lean(),
    ]);

    if (!shifts.length) {
      return res.status(404).json({ message: 'No shifts found for employee' });
    }

    // Precompute shift days for each month
    const monthlyShiftDays = {};
    monthNames.forEach((month, index) => {
      const start = index === 0 ? twoMonthsAgoStart : lastMonthStart;
      const end = index === 0 ? twoMonthsAgoEnd : lastMonthEnd;
      monthlyShiftDays[month] = calculateShiftDaysInRange(start, end, shifts);
    });

    // Build check-in map for quick lookup
    const checkInMap = new Map(
      checkInRecords.map(record => [record.checkDate.toISOString().split('T')[0], record.checkInTime])
    );

    // Calculate summaries
    const monthlyAttendance = {};
    monthNames.forEach(month => {
      monthlyAttendance[month] = {
        totalAttendance: 0,
        absences: 0,
        tardies: 0,
      };

      const shiftDays = monthlyShiftDays[month];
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

    res.json({ employeeId, monthlyAttendance });
  } catch (error) {
    console.error('Error fetching monthly attendance data:', error.message, error.stack);
    res.status(500).json({ message: 'Error fetching monthly attendance data' });
  }
};

// Helper to calculate shift days in a date range for multiple shifts
function calculateShiftDaysInRange(start, end, shifts) {
  const shiftDays = new Set();
  const workdays = new Set(shifts.flatMap(shift => shift.days));
  const date = new Date(start);

  while (date <= end) {
    const dayName = date.toLocaleDateString('en-US', { weekday: 'long' });
    if (workdays.has(dayName)) {
      shiftDays.add(date.toISOString().split('T')[0]);
    }
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return Array.from(shiftDays);
}

// Helper to convert time (e.g., "08:30" or "8:30 AM") to minutes since midnight
function parseTimeToMinutes(timeStr) {
  const [hours, minutes] = timeStr.match(/\d+/g).map(Number);
  const isPM = /PM/i.test(timeStr);
  return ((hours % 12) + (isPM ? 12 : 0)) * 60 + (minutes || 0);
}

exports.summry2 = async (req, res) => {
  const { employeeId, date } = req.body;
  const dateMoment = moment(new Date(date));
  const monthName = dateMoment.format('MMMM'); 
  const employeeRecord = await UserModel.findById(employeeId);
  const employeeName = employeeRecord.name;
  try {
    // Use getEmployeeShifts directly to get the shift data
    const shiftResponse = await getEmployeeShifts(employeeId);

    // Check if shifts were successfully fetched and are available
    if (!shiftResponse || shiftResponse.length === 0) {
      return res.status(404).json({ message: 'No shifts found for the employee' });
    }

    const { startTime: shiftStart, endTime: shiftEnd } = shiftResponse[0];
    const shiftDays = shiftResponse[0].days;
    // Fetch attendance data

    const attendanceData = await calculateAttendanceMetrics(employeeId, date, shiftStart, shiftEnd);


    // Fetch check-in and check-out history
    const historyResponse = await fetchMonthlyHistory(employeeId, date);
       
    if (!historyResponse || !historyResponse.data) {
      return res.json({ message: historyResponse?.error || 'Error fetching history data' });
    }

    // Sort the history data by date
    const sortedHistoryData = historyResponse.data.sort((a, b) => 
      new Date(a.checkDate) - new Date(b.checkDate)
    );

    // Fetch leave data for the employee in the specified month
    let leaveRecords = await fetchEmployeeLeavesForMonth(employeeId, date);
    console.log("Leave Records 1: ", leaveRecords);
    // Ensure leaveRecords is an array
    if (!Array.isArray(leaveRecords.leaves)) {
      leaveRecords = []; // Default to an empty array if not valid
    }


    // Create a list of all days in the month
    const allDaysInMonth = [];

    let currentDate = new Date(dateMoment.startOf('month'));

    const dayOfday =new Date();
    const enddayOfday = moment(new Date());

    const endDayOfday = moment(new Date(enddayOfday.endOf('month')));
    const endOfMonth = moment(new Date(dateMoment.endOf('month')));

    if(endOfMonth.isSame(endDayOfday)){

      while (currentDate <= dayOfday) {
        allDaysInMonth.push({
          date: currentDate.toISOString().split('T')[0], // Format as YYYY-MM-DD
          checkIn: null,
          checkOut: null,
          type: 'Abesent' // Default type to Shift
        });
        currentDate.setDate(currentDate.getDate() + 1);
      }
    }else {

      while (currentDate <= endOfMonth) {
        allDaysInMonth.push({
          date: currentDate.toISOString().split('T')[0], // Format as YYYY-MM-DD
          checkIn: null,
          checkOut: null,
          type: 'Abesent' // Default type to Shift
        });
        currentDate.setDate(currentDate.getDate() + 1);
      }
    }

    // Combine attendance and leave records into allDaysInMonth
    sortedHistoryData.forEach(entry => {
      // Ensure checkDate is in the correct format
      const formattedDate = new Date(entry.checkDate).toISOString().split('T')[0];
      const recordIndex = allDaysInMonth.findIndex(day => day.date === formattedDate);
      if (recordIndex !== -1) {
        allDaysInMonth[recordIndex].checkIn = entry.checkInTime;
        allDaysInMonth[recordIndex].checkOut = entry.checkOutTime;
        allDaysInMonth[recordIndex].type = 'Attendance';
      }
    });
 
    leaveRecords.leaves.forEach(leave => {
      const formattedLeaveDate = new Date(leave.startDate).toISOString().split('T')[0];
      const recordIndex = allDaysInMonth.findIndex(day => day.date === formattedLeaveDate);
      if (recordIndex !== -1) {
        allDaysInMonth[recordIndex].type = 'Leave';
      }
    });

    // Combine data as needed
    const combinedData = {
      summary: {
        ...attendanceData,
        totalDays: sortedHistoryData.length,
        totalLeaves: leaveRecords.length,
        employeeName,
        monthName
      },
      details: allDaysInMonth.map(day => {
        const dateObj = new Date(day.date);
        const dayOfWeek = dateObj.toLocaleDateString('en-US', { weekday: 'long' }); // Get short day name (e.g., Sun, Mon)
        // Mapping of short day names to long day names

        const dayMapping = {
          Sun: 'Sunday',
          Mon: 'Monday',
          Tue: 'Tuesday',
          Wed: 'Wednesday',
          Thu: 'Thursday',
          Fri: 'Friday',
          Sat: 'Saturday'
        };
        const dayMapping2 = {
          'Sunday': 'Sun',
          'Monday': 'Mon',
          'Tuesday': 'Tue',
          'Wednesday': 'Wed',
          'Thursday': 'Thu',
          'Friday': 'Fri',
          'Saturday': 'Sat'
        };

        // Convert short day name to long form
        const shortDay = dayMapping2[dayOfWeek];
        // Check if the day is a shift day
        console.log(shiftDays.includes(dayOfWeek.toString()))
        console.log(day.checkIn)
        if (shiftDays.includes(dayOfWeek.toString()) && day.type === 'Attendance') {
          // Format check-in and check-out times
          const formattedCheckIn = day.checkIn ? day.checkIn  : 'N/A';
          const formattedCheckOut = day.checkOut ? day.checkOut : 'N/A';
          const dailyHours = calculateDailyHours(day.checkIn, day.checkOut); // Ensure hours are formatted to 2 decimal places
      
          return {
            date: day.date,
            dayOfWeek: shortDay,
            checkIn: formattedCheckIn,
            checkOut: formattedCheckOut,
            dailyHours: dailyHours, // Ensure hours are formatted to 2 decimal places
            type: 'Attendance'
          };
        } else if (day.type === 'Leave') {
          // If it's a leave day, return relevant information
          return {
            date: day.date,
            dayOfWeek: shortDay,
            type: 'Leave'
          };
        } else if (!shiftDays.includes(dayOfWeek)) {
          // If it's a weekend or non-shift day
          return {
            date: day.date,
            dayOfWeek: shortDay,
            type: 'Weekend'
          };
        } else {
          // If absent
          return {
            date: day.date,
            dayOfWeek: shortDay,
            type: 'Absent'
          };
        }
      })
    };

    
    res.json(combinedData);
  } catch (error) {
    console.error('Detailed error:', error);
    res.status(500).json({ 
      message: 'Error fetching monthly summary data', 
      error: error.message || 'Unknown error',
      stack: error.stack
    });
  }
};
//Optimaized
exports.getAbsentDays = async (req, res) => {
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
    const startOfMonth = new Date(Date.UTC(year, monthIndex, 1));
    const today = new Date();
    const endOfMonth = (year === today.getFullYear() && monthIndex === today.getMonth())
      ? new Date(today)
      : new Date(Date.UTC(year, monthIndex + 1, 0));

    // Fetch data in parallel
    const [shift, attendanceRecords, leaveRecords] = await Promise.all([
      Shift.findOne({ employees: employeeId }).lean(),
      CheckInOut.find({
        employeeId,
        checkDate: { $gte: startOfMonth, $lte: endOfMonth },
      }).lean(),
      Leave.find({
        employeeId,
        $or: [
          { startDate: { $gte: startOfMonth, $lte: endOfMonth } },
          { endDate: { $gte: startOfMonth, $lte: endOfMonth } },
        ],
      }).lean(),
    ]);

    if (!shift) {
      return res.status(404).json({ error: 'Shift not found for the employee' });
    }

    if (!shift.days || shift.days.length === 0) {
      return res.status(200).json({ absentDates: [], message: 'No working days defined in shift' });
    }

    // Precompute workdays set
    const workdays = new Set(shift.days);

    // Generate work dates for the month, only including shift workdays
    const workDates = [];
    const dateIterator = new Date(startOfMonth);
    while (dateIterator <= endOfMonth) {
      const dayName = dateIterator.toLocaleDateString('en-US', { weekday: 'long' });
      if (workdays.has(dayName)) {
        workDates.push(dateIterator.toISOString().split('T')[0]);
      }
      dateIterator.setUTCDate(dateIterator.getUTCDate() + 1);
    }

    // If no work dates, return early
    if (workDates.length === 0) {
      return res.status(200).json({ absentDates: [], message: 'No workdays in the specified month' });
    }

    // Combine attended and leave dates into a Set
    const attendedOrLeaveDates = new Set([
      ...attendanceRecords.map(record => record.checkDate.toISOString().split('T')[0]),
      ...leaveRecords.flatMap(record => {
        const leaveDates = [];
        const start = new Date(Math.max(startOfMonth, new Date(record.startDate)));
        const end = new Date(Math.min(endOfMonth, new Date(record.endDate)));
        for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
          leaveDates.push(d.toISOString().split('T')[0]);
        }
        return leaveDates;
      }),
    ]);

    // Calculate absent dates (only workdays without attendance or leave)
    const absentDates = workDates.filter(date => !attendedOrLeaveDates.has(date));

    return res.status(200).json({ absentDates });
  } catch (error) {
    console.error('Error fetching absent days:', error);
    return res.status(500).json({ error: 'Failed to fetch absent days' });
  }
};
exports.getCheckInOutData = async (req, res) => {
  const date = moment(new Date());
  const formattedDate = date.toISOString().split('T')[0];

  try {
    // Fetch shift data for the given shift ID
    const shiftId = req.query.shiftId; // Assuming shiftId is passed in the query parameters
    const shiftData = await Shift.findById(shiftId).lean();

    if (!shiftData) {
      return res.status(404).json({ error: 'Shift not found' });
    }

    // Extract employee IDs from the shift data
    const employeeIds = shiftData.employees;

    // Fetch check-in/out data for the employees
    const checkInOutData = await CheckInOut.find({
      checkDate: formattedDate,
      employeeId: { $in: employeeIds },
    })
      .populate('employeeId', 'name') // Fetch employee name
      .lean();

    // Fetch leave data for the employees on the given date
    const leaveData = await Leave.find({
      employeeId: { $in: employeeIds },
      leaveDate: formattedDate,
    }).lean();

    // Map check-in/out data to employee ID for easy lookup
    const checkInOutMap = new Map(
      checkInOutData.map((item) => [
        item.employeeId._id.toString(),
        {
          checkIn: item.checkInTime,
          checkOut: item.checkOutTime,
          totalHours: item.checkOutTime
            ? moment(convertTo24HourFormat(item.checkOutTime), 'HH:mm').diff(moment(convertTo24HourFormat(item.checkInTime), 'HH:mm'), 'hours', true)
            : 0,
        },
      ])
    );

    // Map leave data to employee IDs
    const leaveMap = new Set(leaveData.map((item) => item.employeeId.toString()));

    // Build result array with all employees in the shift
    const result = await Promise.all(
      employeeIds.map(async (employeeId) => {
        const employee = await UserModel.findById(employeeId).lean(); // Fetch employee details

        const checkInOut = checkInOutMap.get(employeeId.toString());
        const isOnLeave = leaveMap.has(employeeId.toString());

        return {
          id: employee._id,
          name: employee.name,
          loggedIn: !!checkInOut, // True if there's check-in/out data
          onLeave: isOnLeave, // True if the employee is on leave
          checkIn: checkInOut?.checkIn || 'N/A',
          checkOut: checkInOut?.checkOut || 'N/A',
          totalHours: checkInOut ? checkInOut.totalHours.toFixed(2) : '0.00', // Default to 0.00 hours if no data
        };
      })
    );

    res.status(200).json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch check-in/out data' });
  }}


