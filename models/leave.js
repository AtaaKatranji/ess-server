const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');
module.exports = (sequelize) => {
const Leave = sequelize.define('Leave', {
    userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
            model: 'users',
            key: 'id'
        }
    },
    startDate: {
        type: DataTypes.DATE,
        allowNull: false
    },
    endDate: {
        type: DataTypes.DATE,
        allowNull: false
    },
    type: {
        type: DataTypes.ENUM('Paid', 'Unpaid'),
        allowNull: false
    },
    status: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'Pending'
    },
    reason: {
        type: DataTypes.STRING,
        allowNull: false
    }
}, {
    tableName: 'Leaves',
    timestamps: true,
    validate: {
        endDateAfterStartDate() {
          if (this.endDate < this.startDate) {
            throw new Error('endDate must be after startDate');
          }
        },
        datesInFuture() {
            const now = new Date();
            if (this.startDate < now || this.endDate < now) {
                throw new Error('startDate and endDate must be in the future');
            }
        }
    }
});

return Leave;
};