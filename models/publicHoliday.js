const { DataTypes } = require("sequelize");

module.exports = (sequelize) => {
  const PublicHoliday = sequelize.define("PublicHoliday", {
    name: { type: DataTypes.STRING, allowNull: false },
    startDate: { type: DataTypes.DATEONLY, allowNull: false },
    endDate: { type: DataTypes.DATEONLY, allowNull: false },
    description: { type: DataTypes.TEXT },
    institutionId: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: "public_holidays",
    timestamps: true,
  });

  return PublicHoliday;
};
