const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    const BreakType = sequelize.define('BreakType', {
        shiftId: {
            type: DataTypes.INTEGER,
            allowNull: true,
            references: {
                model: 'Shifts',
                key: 'id'
            }
        },
        name: {
            type: DataTypes.STRING,
            allowNull: false,
            unique: true
        },
        duration: {
            type: DataTypes.INTEGER,
            allowNull: false
        },
        icon: {
            type: DataTypes.STRING,
            defaultValue: ""
        },       
        maxUsagePerDay: {
            type: DataTypes.INTEGER,
            defaultValue: 1
        }
    }, {
        tableName: 'BreakTypes',
        timestamps: true
    });


    return BreakType;
};