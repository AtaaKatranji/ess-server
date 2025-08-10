// models/notificationLog.js
const { DataTypes } = require('sequelize');
module.exports = (sequelize) => {
  const NotificationLog = sequelize.define('NotificationLog', {
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    shiftDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    shiftId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    notificationType: { // مثلاً: checkin أو checkout
      type: DataTypes.STRING,
      allowNull: false,
    },
    sentAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  }, {
    tableName: 'notification_logs',
    timestamps: false
  });

  return NotificationLog;
};
