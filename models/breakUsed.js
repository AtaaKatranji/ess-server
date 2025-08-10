const { DataTypes } = require('sequelize');
// const { User, Shift, Leave } = require('./index');
// const { sequelize } = require('../config/db');
module.exports = (sequelize) => {
    const BreakUsed = sequelize.define('BreakUsed', {
        breakTypeId: {
            type: DataTypes.STRING,
            allowNull: false,
            references: {
                model: 'BreakTypes',
                key: 'id'
            }
        },
        isUsed: {
            type: DataTypes.BOOLEAN,
            allowNull: false
        },
        userId: {
            type: DataTypes.INTEGER,
            allowNull: false,
            references: {
                model: 'users',
                key: 'id'
            }
        },
        dateUsed: {
            type: DataTypes.DATE
        }
    }, {
        tableName: 'BreakUseds',
        timestamps: true
    });

 

    return BreakUsed;
};