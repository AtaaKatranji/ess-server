const { DataTypes } = require('sequelize');
//const { sequelize } = require('../config/db');
module.exports = (sequelize) => {
const EmployeeBreak = sequelize.define('EmployeeBreak', {
        userId: {
            type: DataTypes.INTEGER,
            allowNull: false,
            references: {
                model: 'users',
                key: 'id'
            }
        },
        breakTypeId: {
            type: DataTypes.INTEGER,
            allowNull: false,
            references: {
                model: 'BreakTypes',
                key: 'id'
            }
        },
        startTime: {
            type: DataTypes.DATE,
            allowNull: false
        },
        endTime: {
            type: DataTypes.DATE,
            allowNull: true,
            defaultValue: null
        },
        duration: {
            type: DataTypes.INTEGER,
            allowNull: true,
            defaultValue: null
        },
        durationTaken: {
            type: DataTypes.INTEGER,
            allowNull: true,
            defaultValue: null
        },
        isCustomBreak: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false
        },
        customBreakName: {
            type: DataTypes.STRING,
            allowNull: true,
            defaultValue: null
        },
        status: {
            type: DataTypes.ENUM('Pending', 'Approved', 'Rejected', ''),
            allowNull: true,
            defaultValue: null
        }
    }, {
        tableName: 'EmployeeBreaks',
        timestamps: true,
        indexes: [{ fields: ['userId', 'startTime'] }],
        hooks: {
            beforeSave: async (employeeBreak) => {
                if (employeeBreak.isCustomBreak && !employeeBreak.status) {
                    employeeBreak.status = 'Pending';
                } else if (!employeeBreak.isCustomBreak) {
                    employeeBreak.status = null;
                }
                if (employeeBreak.isCustomBreak) {
                    if (employeeBreak.startTime && employeeBreak.endTime) {
                        const duration = Math.round((employeeBreak.endTime - employeeBreak.startTime) / (1000 * 60));
                        employeeBreak.duration = duration;
                    }
                } else if (employeeBreak.duration) {
                    const endTime = new Date(employeeBreak.startTime.getTime() + employeeBreak.duration * 60 * 1000);
                    employeeBreak.endTime = endTime;
                }
            }
        },
        validate: {
            endTimeAfterStartTime() {
                if (this.isCustomBreak && this.endTime && this.endTime <= this.startTime) {
                    throw new Error('endTime must be after startTime for custom breaks');
                }
            }
        }
    });

    return EmployeeBreak;
};