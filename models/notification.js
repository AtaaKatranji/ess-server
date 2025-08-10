// models/Notification.js
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Notification = sequelize.define('Notification', {
    userId: { type: DataTypes.INTEGER, allowNull: false },
    title: DataTypes.STRING,
    body: DataTypes.STRING,
    type: DataTypes.STRING, // من NotificationTypes
    data: DataTypes.JSON,   // محتوى إضافي (مثلاً shiftId أو leaveId)
    role: DataTypes.STRING, // 'employee' or 'admin'
    seen: { type: DataTypes.BOOLEAN, defaultValue: false },
  }, {
    tableName: 'notifications',
    timestamps: true
  });

  return Notification;
};
