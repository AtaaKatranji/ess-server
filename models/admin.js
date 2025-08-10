const { DataTypes } = require('sequelize');
const bcrypt = require("bcrypt");

module.exports = (sequelize) => {
    const Admin = sequelize.define('Admin', {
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
                if (!value) return;
                const cleaned = value.toString().trim().replace(/\s+/g, '');
                this.setDataValue('phoneNumber', cleaned);
            },
            validate: {
                len: [5, 20],
                is: /^[+]?[\d\-()]+$/i
              }
        },
        role: {
            type: DataTypes.ENUM('admin', 'manager'),
            allowNull: false,
            defaultValue: 'manager'
        },
        password: {
            type: DataTypes.STRING,
            allowNull: false,
            validate: {
                len: [8, 255]
            }
        },
        lastLoginAt: {
            type: DataTypes.DATE,
            allowNull: true
          }
    }, {
        tableName: 'Admins',
        timestamps: true,
        paranoid: true,
        defaultScope: { attributes: { exclude: ['password'] } },
        scopes: {
        withPassword: { attributes: { } } // لا تستبعد شيء
        },
        indexes: [{ unique: true, fields: ['phoneNumber'] }],
        hooks: {
            beforeSave: async (admin) => {
                if (admin.changed('password')) {
                    try {
                        const salt = await bcrypt.genSalt(10);
                        const hash = await bcrypt.hash(admin.password, salt);
                        admin.password = hash;
                    } catch (err) {
                        throw err;
                    }
                }
            }
        }
    });

    // Add instance method for password comparison
    Admin.prototype.comparePassword = async function(candidatePassword) {
        try {
            const isMatch = await bcrypt.compare(candidatePassword, this.password);
            return isMatch;
        } catch (error) {
            throw error;
        }
    };
    // إخفاء كلمة السر حتى لو استُخدم toJSON بدون scope
    const toJSON = Admin.prototype.toJSON;
    Admin.prototype.toJSON = function () {
        const data = toJSON.call(this);
        delete data.password;
        return data;
    };

    return Admin;
}