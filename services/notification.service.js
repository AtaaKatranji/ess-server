const { Notification, User } = require('../models');
const { getIo } = require('../websocket');
const { sendPushNotification } = require('../utils/fcmService');
import { NotificationTypes } from '../constants/notifications';
async function logAndSaveNotification({ userId, role, title, body, type, data }) {
  return Notification.create({
    userId,
    title,
    body,
    type,
    role,
    data,
    seen: false
  });
}

// إشعار FCM للموظف
async function notifyEmployeeFCM(userId, title, body, type, data = {}) {
  const user = await User.findByPk(userId);
  if (!user || !user.fcmToken) return;

  await sendPushNotification(user.fcmToken, title, body, data);
  await logAndSaveNotification({ userId, role: 'employee', title, body, type, data });
}

// إشعار للمشرفين عبر WebSocket
async function notifyAdminsSocket(title, body, type, data = {}) {
  const io = getIo();
  io.to('admins').emit('notify_admin', { title, body, type, data, timestamp: Date.now() });

  // يمكن لاحقًا حفظ نسخة لكل مدير في جدول Notification إذا حبيت
}

// إشعار SSE لمشرف معيّن (حسب userId)
const { notifyUser } = require('../sse');

async function notifyAdminSSE(userId, title, body, type, data = {}) {
  notifyUser(userId, { title, body, type, data });
  await logAndSaveNotification({ userId, role: 'admin', title, body, type, data });
}
export async function notifyShiftEmployeesFCM(
  shiftId,
  title,
  body,
  type,
  data = {},
) {
  // جلب الموظفين في هذا الشفت مع FCM
  const employees = await User.findAll({
    where: {
      shiftId,
      fcmToken: { [Op.ne]: null },
    },
    attributes: ['id', 'fcmToken'],
  });

  if (employees.length === 0) {
    console.log("No employees with FCM tokens found for this shift.");
    return 0;
  }

  // إرسال إشعارات
  for (const emp of employees) {
    if (emp.fcmToken) {
      await notifyEmployeeFCM(emp.id, title, body, type, data);
    }
  }

  return employees.length;
}

module.exports = {
  notifyEmployeeFCM,
  notifyAdminsSocket,
  notifyAdminSSE,
  notifyShiftEmployeesFCM,
};
