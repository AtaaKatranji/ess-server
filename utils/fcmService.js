const admin = require('firebase-admin');
const serviceAccount = require('../serviceAccountKey.json'); 
const { User } = require('../models');
const { Op } = require('sequelize');
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

export function sendPushNotification(deviceToken, title, body, data = {}) {
    const message = {
        token: deviceToken,
        notification: {
            title: title,
            body: body,
        },
        data: data, // أي بيانات إضافية تريد ترسلها مع الإشعار
        android: {
          priority: 'high',
          notification: {
              sound: 'default', // تشغيل صوت الإشعار
              channelId: 'ess_channel', // يجب يكون نفس الـ channel في التطبيق
          },
          },
          apns: {
            payload: {
                aps: {
                    sound: 'default',
                    contentAvailable: true,
                },
            },
        },
    };
    admin.messaging().send(message)
        .then((response) => {
            console.log('Successfully sent message:', response);
        })
        .catch((error) => {
            console.error('Error sending message:', error);
        });
}
export async function sendPushNotificationShift(shiftId, title, body, data = {}) {
    try {
      // 1. Get employees with FCM tokens in the shift
      const employees = await User.findAll({
        where: {
          shiftId,
          fcmToken: {
            [Op.ne]: null // Sequelize way to say "not null"
          }
        },
        attributes: ['id', 'name', 'fcmToken']
      });

  if (employees.length === 0) {
    console.log("No employees with FCM tokens found for this shift.");
    return;
  }

  // 2. Send notification to each
  for (const emp of employees) {
    if (emp.fcmToken) {
      sendPushNotification(emp.fcmToken, title, body, data);
    }
  }

  console.log(`Notification sent to ${employees.length} employee(s) in shift ${shiftId}`);
} catch (err) {
  console.error("Failed to send shift notification:", err);
}
}
