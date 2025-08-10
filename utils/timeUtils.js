const moment = require('moment-timezone');

const normalizeTimeTo24Hour = (time) => {
  const regex12Hour = /^(0?[1-9]|1[0-2]):([0-5][0-9])(?::([0-5][0-9]))? ?([AP]M)$/i;
  const regex24Hour = /^(2[0-3]|[01]?[0-9]):([0-5][0-9])(?::([0-5][0-9]))?$/;

  if (regex12Hour.test(time)) {
    // Parse 12-hour format (e.g., "9:07 AM" or "9:07:00 AM")
    const parsed = moment(time, ['h:mm A', 'h:mm:ss A']);
    if (!parsed.isValid()) {
      throw new Error('Invalid 12-hour time format');
    }
    return parsed.format('HH:mm:ss');
  } else if (regex24Hour.test(time)) {
    // Normalize 24-hour format (e.g., "09:07" or "09:07:00")
    const parsed = moment(time, ['HH:mm', 'HH:mm:ss']);
    if (!parsed.isValid()) {
      throw new Error('Invalid 24-hour time format');
    }
    return parsed.format('HH:mm:ss');
  } else {
    throw new Error('Invalid time format: use HH:mm:ss (24-hour) or h:mm AM/PM (12-hour)');
  }
};
// Convert 12-hour format (e.g., "1:30 PM") to 24-hour format (e.g., "13:30")
const convertTo24HourFormat = (time) => {
  const [timeString, modifier] = time.split(' ');
  let [hours, minutes] = timeString.split(':').map(Number);

  if (modifier === 'PM' && hours !== 12) {
    hours += 12;
  } else if (modifier === 'AM' && hours === 12) {
    hours = 0;
  }

  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
};

// Convert 24-hour format (e.g., "13:30") to 12-hour format (e.g., "1:30 PM")
const convertTo12Hour = (time24) => {
  let [hours, minutes] = time24.split(':');
  hours = parseInt(hours);

  const period = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12; // Convert to 12-hour format and handle 00 as 12

  return `${hours}:${minutes} ${period}`;
};

// Validate and normalize time input
const checkTimeFormat12 = (time) => {
  const regex12Hour = /^(0?[1-9]|1[0-2]):[0-5][0-9] ?([AP]M)$/i;
  const regex24Hour = /^(2[0-3]|[01]?[0-9]):[0-5][0-9]$/;

  if (regex12Hour.test(time)) {
    return time;
  } else if (regex24Hour.test(time)) {
    return convertTo12Hour(time);
  } else {
    throw new Error('Invalid time format');
  }
};

// Calculate daily hours between check-in and check-out
const calculateDailyHours = (checkIn, checkOut) => {
  if (!checkOut) return null;
  const checkInTime = moment(convertTo24HourFormat(checkIn), 'HH:mm');
  const checkOutTime = moment(convertTo24HourFormat(checkOut), 'HH:mm');
  const totalMinutes = Math.abs(checkOutTime.diff(checkInTime, 'minutes'));
  return (totalMinutes / 60).toFixed(2);
};

module.exports = {
  convertTo24HourFormat,
  convertTo12Hour,
  checkTimeFormat12,
  calculateDailyHours,
  normalizeTimeTo24Hour,
};