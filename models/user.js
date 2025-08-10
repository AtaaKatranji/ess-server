const { DataTypes } = require('sequelize');
const bcrypt = require("bcrypt");

module.exports = (sequelize) => {
const User = sequelize.define('User', {
    name: {
        type: DataTypes.STRING(50),
        allowNull: false,
        validate: {
            len: [3, 50]
        }
    },
    phoneNumber: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
        set(value) {
            this.setDataValue('phoneNumber', value.toLowerCase().trim());
        }
    },
    institutionKey: {
        type: DataTypes.STRING,
        allowNull: false
    },
    password: {
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
            len: [8, Infinity]
        }
    },
    role: {
        type: DataTypes.STRING,
        allowNull: false
    },
    gender: {
        type: DataTypes.ENUM('male', 'female'),
        allowNull: false
    },
    shiftId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: null,
        references: {
            model: 'Shifts',
            key: 'id'
        }
    },
    institutionId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: null,
        references: {
            model: 'Institutions',
            key: 'id'
        }
    },
    fcmToken: {
        type: DataTypes.STRING,
        allowNull: true
    },
    deviceType: {
        type: DataTypes.STRING,
        allowNull: true
    },
    
}, {
    tableName: 'users',
    timestamps: true,
    hooks: {
        beforeSave: async (user) => {
            if (user.changed('password')) {
                try {
                    const salt = await bcrypt.genSalt(10);
                    const hash = await bcrypt.hash(user.password, salt);
                    user.password = hash;
                } catch (err) {
                    throw err;
                }
            }
        }
    }
});

User.prototype.comparePassword = async function(candidatePassword) {
    try {
        console.log('----------------no password', this.password);
        console.log("1 ", candidatePassword);
        console.log("2", this.password);
        const isMatch = await bcrypt.compare(candidatePassword, this.password);
        return isMatch;
    } catch (error) {
        throw error;
    }
};

return User;
};