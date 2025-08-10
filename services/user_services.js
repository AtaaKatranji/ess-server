// services/user_services.js
const { User } = require('../models');
const jwt = require('jsonwebtoken');

const getUserByPhoneNumber = async (phoneNumber) => {
    return await User.findOne({ where: { phoneNumber } });
};

const registerUser = async (name, phoneNumber,role, institutionKey,gender, password) => {
    return await User.create({ name, phoneNumber,role, institutionKey,gender, password });
};

const checkUser = async (phoneNumber) => {
    return await User.findOne({ where: { phoneNumber } });
};

const generateAccessToken = async (tokenData, secret, expiresIn) => {
    return jwt.sign(tokenData, secret, { expiresIn });
};

const Test = async () => {
    return "Test function works with Sequelize";
};

module.exports = {
    getUserByPhoneNumber,
    registerUser,
    checkUser,
    generateAccessToken,
    Test
};