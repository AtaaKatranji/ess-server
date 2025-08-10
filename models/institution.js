const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');
const { generateSlug } = require('../middleware/institutionMiddleware');

module.exports = (sequelize) => {
  const Institution = sequelize.define('Institution', {
    adminId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'Admins',
        key: 'id'
      }
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false
    },
    address: {
      type: DataTypes.STRING,
      allowNull: false
    },
    uniqueKey: {
      type: DataTypes.STRING,
      allowNull: false
    },
    macAddresses: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: [],
      validate: {
        isValidMacAddresses(value) {
          if (value && Array.isArray(value)) {
            value.forEach(item => {
              if (!item.wifiName || !item.macAddress) {
                throw new Error('Each macAddress entry must have wifiName and macAddress');
              }
            });
          }
        }
      }
    },
    image: {
      type: DataTypes.STRING,
      allowNull: true
    },
    slug: {
      type: DataTypes.STRING,
      unique: true,
      allowNull: true
    },
  }, {
    tableName: 'Institutions',
    timestamps: true,
    hooks: {
      beforeSave: async (institution) => {
        await generateSlug(institution);
      }
    }
  });

  return Institution;
};