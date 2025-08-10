const cron = require('node-cron');
const { Op } = require('sequelize');
const { sequelize } = require('../config/db');
const { User, Shift, CheckInOut, NotificationLog } = require('../models');
const sendPushNotification = require('../utils/fcmService');

async function sendNotificationForMissedCheckinsAndCheckouts() {
    const now = new Date();
    const tenMinutesAgo = new Date(now.getTime() - 10 * 60 * 1000);
    const fiveMinutesLater = new Date(now.getTime() + 5 * 60 * 1000);
    const today = now.toISOString().slice(0, 10);
    const dayName = now.toLocaleString('en-US', { weekday: 'long' });

    // 1. جيب كل المستخدمين اللي عندهم شفت و FCM Token
    const users = await User.findAll({
        where: {
            shiftId: { [Op.ne]: null },
            fcmToken: { [Op.ne]: null }
        },
        raw: true
    });
    
    // 2. جيب كل الشفتات
    const shiftIds = [...new Set(users.map(u => u.shiftId))];
    const shifts = await Shift.findAll({
        where: { id: shiftIds },
        raw: true
    });
    const shiftMap = {};
    shifts.forEach(s => { shiftMap[s.id] = s; });

    // 3. جيب كل CheckInOuts اليوم دفعة وحدة
    const userIds = users.map(u => u.id);
    const checkins = await CheckInOut.findAll({
        where: {
            userId: userIds,
            checkDate: today
        },
        raw: true
    });
    const checkInMap = {};
    checkins.forEach(c => { checkInMap[c.userId] = c; });

    // 4. جيب كل notification logs لإشعارات الدخول والخروج اليوم
    const logs = await NotificationLog.findAll({
        where: {
            userId: userIds,
            shiftDate: today,
            notificationType: ['checkin', 'checkout']
        },
        raw: true
    });

    // سهل الوصول للسجلات
    const notifiedLogSet = new Set(logs.map(l => `${l.userId}-${l.shiftId}-${l.notificationType}`));

    for (const user of users) {
        const shift = shiftMap[user.shiftId];
        if (!shift) continue;
        let shiftDays = shift.days;
        if (typeof shiftDays === 'string') shiftDays = JSON.parse(shiftDays);
        if (!Array.isArray(shiftDays) || !shiftDays.includes(dayName)) continue;

        const shiftStart = new Date(`${today}T${shift.startTime}`);
        const shiftEnd = new Date(`${today}T${shift.endTime}`);
        const checkin = checkInMap[user.id];

        // --- إشعار عدم تسجيل الدخول
        const checkinLogKey = `${user.id}-${shift.id}-checkin`;
        if (
            shiftStart <= tenMinutesAgo &&
            shiftStart >= new Date(now.getTime() - 24 * 60 * 60 * 1000) &&
            !checkin &&
            !notifiedLogSet.has(checkinLogKey)
        ) {
            await sendPushNotification(
                user.fcmToken,
                'لم تقم بتسجيل الدخول!',
                'يرجى تسجيل بصمة الدخول، لقد مر أكثر من 10 دقائق على بداية مناوبتك.',
                { shiftId: shift.id }
            );
            await NotificationLog.create({
                userId: user.id,
                shiftDate: today,
                shiftId: shift.id,
                notificationType: 'checkin',
                sentAt: now,
            });
        }
        // --- إشعار تذكير قبل 5 دقائق من نهاية الشفت (checkout_reminder)
        const checkoutReminderLogKey = `${user.id}-${shift.id}-checkout_reminder`;
        if (
            checkin && // سجل دخول
            !checkin.checkOutTime && // لم يسجل خروج
            shiftEnd > now && // نهاية الشفت في المستقبل
            shiftEnd <= fiveMinutesLater && // نهاية الشفت خلال أقل من 5 دقائق
            !notifiedLogSet.has(checkoutReminderLogKey)
        ) {
            await sendPushNotification(
                user.fcmToken,
                'باقي 5 دقائق على انتهاء المناوبة',
                'يرجى الاستعداد لتسجيل بصمة الخروج.',
                { shiftId: shift.id }
            );
            await NotificationLog.create({
                userId: user.id,
                shiftDate: today,
                shiftId: shift.id,
                notificationType: 'checkout_reminder',
                sentAt: now,
            });
        }
        // --- إشعار عدم تسجيل الخروج
        const checkoutLogKey = `${user.id}-${shift.id}-checkout`;
        if (
            checkin && // سجل دخول
            shiftEnd <= tenMinutesAgo &&
            !checkin.checkOutTime && // لم يسجّل خروج
            !notifiedLogSet.has(checkoutLogKey)
        ) {
            await sendPushNotification(
                user.fcmToken,
                'لم تقم بتسجيل الخروج!',
                'يرجى تسجيل بصمة الخروج، لقد مر أكثر من 10 دقائق على انتهاء مناوبتك.',
                { shiftId: shift.id }
            );
            await NotificationLog.create({
                userId: user.id,
                shiftDate: today,
                shiftId: shift.id,
                notificationType: 'checkout',
                sentAt: now,
            });
        }
    }
}

function scheduleMissedCheckNotifications() {
    cron.schedule('*/5 * * * *', () => {
        sendNotificationForMissedCheckinsAndCheckouts().catch(console.error);
    });
}
async function sendNotificationForMissedCheckinsAndCheckouts1(userId = null) {
    const now = new Date();
    const tenMinutesAgo = new Date(now.getTime() - 10 * 60 * 1000);
    const fiveMinutesLater = new Date(now.getTime() + 5 * 60 * 1000);
    const today = now.toISOString().slice(0, 10);
    const dayName = now.toLocaleString('en-US', { weekday: 'long' });

    // 1. Get all users with shift and FCM token (or filter by userId if provided)
    const users = await User.findAll({
        where: {
            ...(userId ? { id: userId } : {}),
            shiftId: { [Op.ne]: null },
            fcmToken: { [Op.ne]: null }
        },
        raw: true
    });
    if (users.length === 0) return;

    // 2. Get all shifts
    const shiftIds = [...new Set(users.map(u => u.shiftId))];
    const shifts = await Shift.findAll({
        where: { id: shiftIds },
        raw: true
    });
    const shiftMap = {};
    shifts.forEach(s => { shiftMap[s.id] = s; });

    // 3. Get all today's check-in/out records
    const userIds = users.map(u => u.id);
    const checkins = await CheckInOut.findAll({
        where: {
            userId: userIds,
            checkDate: today
        },
        raw: true
    });
    const checkInMap = {};
    checkins.forEach(c => { checkInMap[c.userId] = c; });

    // 4. Get today's notification logs for checkin/checkout
    const logs = await NotificationLog.findAll({
        where: {
            userId: userIds,
            shiftDate: today,
            notificationType: ['checkin', 'checkout', 'checkout_reminder']
        },
        raw: true
    });
    const notifiedLogSet = new Set(logs.map(l => `${l.userId}-${l.shiftId}-${l.notificationType}`));

    for (const user of users) {
        const shift = shiftMap[user.shiftId];
        if (!shift) continue;

        let shiftDays = shift.days;
        if (typeof shiftDays === 'string') shiftDays = JSON.parse(shiftDays);
        if (!Array.isArray(shiftDays) || !shiftDays.includes(dayName)) continue;

        const shiftStart = new Date(`${today}T${shift.startTime}`);
        const shiftEnd = new Date(`${today}T${shift.endTime}`);
        const checkin = checkInMap[user.id];

        const checkinLogKey = `${user.id}-${shift.id}-checkin`;
        if (
            shiftStart <= tenMinutesAgo &&
            shiftStart >= new Date(now.getTime() - 24 * 60 * 60 * 1000) &&
            !checkin &&
            !notifiedLogSet.has(checkinLogKey)
        ) {
            await sendPushNotification(
                user.fcmToken,
                'لم تقم بتسجيل الدخول!',
                'يرجى تسجيل بصمة الدخول، لقد مر أكثر من 10 دقائق على بداية مناوبتك.',
                { shiftId: shift.id }
            );
            await NotificationLog.create({
                userId: user.id,
                shiftDate: today,
                shiftId: shift.id,
                notificationType: 'checkin',
                sentAt: now
            });
        }

        const checkoutReminderLogKey = `${user.id}-${shift.id}-checkout_reminder`;
        if (
            checkin &&
            !checkin.checkOutTime &&
            shiftEnd > now &&
            shiftEnd <= fiveMinutesLater &&
            !notifiedLogSet.has(checkoutReminderLogKey)
        ) {
            await sendPushNotification(
                user.fcmToken,
                'باقي 5 دقائق على انتهاء المناوبة',
                'يرجى الاستعداد لتسجيل بصمة الخروج.',
                { shiftId: shift.id }
            );
            await NotificationLog.create({
                userId: user.id,
                shiftDate: today,
                shiftId: shift.id,
                notificationType: 'checkout_reminder',
                sentAt: now
            });
        }

        const checkoutLogKey = `${user.id}-${shift.id}-checkout`;
        if (
            checkin &&
            shiftEnd <= tenMinutesAgo &&
            !checkin.checkOutTime &&
            !notifiedLogSet.has(checkoutLogKey)
        ) {
            await sendPushNotification(
                user.fcmToken,
                'لم تقم بتسجيل الخروج!',
                'يرجى تسجيل بصمة الخروج، لقد مر أكثر من 10 دقائق على انتهاء مناوبتك.',
                { shiftId: shift.id }
            );
            await NotificationLog.create({
                userId: user.id,
                shiftDate: today,
                shiftId: shift.id,
                notificationType: 'checkout',
                sentAt: now
            });
        }
    }
}

module.exports = { scheduleMissedCheckNotifications, sendNotificationForMissedCheckinsAndCheckouts1 };
