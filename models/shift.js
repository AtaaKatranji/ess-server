const { DataTypes } = require('sequelize');
// const { sequelize } = require('../config/db');
module.exports = (sequelize) => {
const Shift = sequelize.define('Shift', {
    name: {
        type: DataTypes.STRING,
        allowNull: false
    },
    mode: { // "standard" or "advanced"
        type: DataTypes.ENUM('standard', 'advanced'),
        allowNull: false,
        defaultValue: 'standard'
      },
    startTime: {
        type: DataTypes.STRING,
        allowNull: false,
        set(value) {
            this.setDataValue('startTime', new Date(`1970-01-01 ${value}`).toTimeString().split(' ')[0]);
        }
    },
    endTime: {
        type: DataTypes.STRING,
        allowNull: false,
        set(value) {
            this.setDataValue('endTime', new Date(`1970-01-01 ${value}`).toTimeString().split(' ')[0]);
        }
    },
    // --- For advanced mode ---

      overrides: {
        // e.g., { "Saturday": { start: "07:00", end: "14:00" } }
        type: DataTypes.JSON,
        allowNull: true
      },
    days: {
        type: DataTypes.JSON,
        allowNull: false,
        validate: {
            isValidDays(value) {
                if (!Array.isArray(value)) {
                    throw new Error('Days must be an array');
                }
                const validDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
                value.forEach(day => {
                    if (!validDays.includes(day)) {
                        throw new Error(`Invalid day: ${day}. Each day must be a valid day of the week`);
                    }
                });
            }
        }
    },
    
    institutionKey: {
        type: DataTypes.STRING,
        allowNull: false
    },
    lateMultiplier: {
        type: DataTypes.FLOAT,
        allowNull: false,
        defaultValue: 1
    },
    lateLimit: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 5
    },
    extraMultiplier: {
        type: DataTypes.FLOAT,
        allowNull: false,
        defaultValue: 1
    },
    extraLimit: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 60
    }
}, {
    tableName: 'Shifts',
    timestamps: true,
    validate: {
      shiftModeValidation() {
        if (!this.startTime || !this.endTime) {
          throw new Error('startTime and endTime are always required.');
        }
        if (!this.days) {
          throw new Error('days are required.');
        }
        if (this.mode === 'advanced') {
          if (this.overrides && typeof this.overrides === 'object') {
            Object.keys(this.overrides).forEach(day => {
              if (!this.days.includes(day)) {
                throw new Error(`Override for invalid day: ${day}`);
              }
              const o = this.overrides[day];
              if (!o.start || !o.end) {
                throw new Error(`Override for ${day} must have start and end`);
              }
            });
          }
        }
      }
    }
  });


return Shift;
};