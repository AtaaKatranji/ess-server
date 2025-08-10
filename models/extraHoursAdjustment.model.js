const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');
module.exports = (sequelize) => {
const ExtraHoursAdjustment = sequelize.define('ExtraHoursAdjustment', {
    userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' }
    },
    addedHours: {
        type: DataTypes.DECIMAL(10, 2), // Precise decimal hours
        allowNull: false,
        validate: { min: 0 }
    },
    yearMonth: { // Replacing month with a more specific field
        type: DataTypes.DATEONLY,
        allowNull: false
    },
    reason: {
        type: DataTypes.STRING,
        allowNull: false,
        set(value) { this.setDataValue('reason', value.trim()); }
    }
}, {
    tableName: 'ExtraHoursAdjustments',
    timestamps: true, // Handles createdAt and updatedAt
    indexes: [
        { fields: ['userId', 'yearMonth'] }
    ]
});

return ExtraHoursAdjustment;
};
