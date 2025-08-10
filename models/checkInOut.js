const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');
module.exports = (sequelize) => {
const CheckInOut = sequelize.define('CheckInOut', {
    userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
            model: 'users',
            key: 'id'
        }
    },
    checkDate: {
        type: DataTypes.DATEONLY,
        allowNull: false
    },
    checkInTime: {
        type: DataTypes.TIME,
        allowNull: false
    },
    checkOutTime: {
        type: DataTypes.TIME,
        allowNull: true
    },
    timeZone: {
        type: DataTypes.STRING,
        allowNull: false,
        // validate: {
        //     isValidTimeZone(value) {
        //         const moment = require('moment-timezone');
        //         if (!moment.tz.zone(value)) {
        //             throw new Error('Invalid time zone');
        //         }
        //     }
        // }
    },
    qrCodeOrIpAddress: {
        type: DataTypes.STRING,
        allowNull: true
    }
}, {
    tableName: 'CheckInOuts',
    timestamps: true,
    indexes: [
        { fields: ['userId', 'checkDate'] }
    ],
    // validate: {
    //     checkOutAfterCheckIn() {
    //         if (this.checkOutTime && this.checkInTime > this.checkOutTime) {
    //             throw new Error('checkOutTime must be after checkInTime');
    //         }
    //     }
    // }
});

return CheckInOut;
};