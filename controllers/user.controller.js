// controllers/user.controller.js
const { User, Shift } = require('../models'); // Import Sequelize models
const UserServices = require('../services/user_services');

exports.register = async (req, res, next) => {
    try {
        console.log("---req body---", req.body);
        const { name, phoneNumber, role,institutionKey,gender, password } = req.body;

        // Check for duplicate user
        const duplicate = await UserServices.getUserByPhoneNumber(phoneNumber);
        if (duplicate) {
            throw new Error(`PhoneNumber ${phoneNumber} is already registered`);
        }

        // Register user
        const response = await UserServices.registerUser(name, phoneNumber, role,institutionKey,gender, password);

        res.json({ status: true, success: 'User registered successfully' });
    } catch (err) {
        console.log("---> err -->", err);
        next(err);
    }
};

exports.login = async (req, res) => {
    try {
        console.log('Request body:', req.body);
        const { phoneNumber, password } = req.body;

        if (!phoneNumber || !password) {
            throw new Error('Parameters are not correct');
        }

        // Check if user exists
        const user = await UserServices.checkUser(phoneNumber);
        if (!user) {
            throw new Error('User does not exist');
        }

        // Verify password
        const isPasswordCorrect = await user.comparePassword(password);
        if (!isPasswordCorrect) {
            throw new Error('Password does not match');
        }

        // Create token
        const tokenData = { 
            id: user.id, // Sequelize uses 'id' by default, not '_id'
            phoneNumber: user.phoneNumber,
            name: user.name,
            institutionKey: user.institutionKey,
            gender: user.gender,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt 
        };

        const token = await UserServices.generateAccessToken(tokenData, process.env.JWT_SECRET, "Unlimited");

        res.status(200).json({ 
            status: true, 
            success: "sendData", 
            token: token, 
            uniqueKey: user.institutionKey, 
            userId: user.id, // Changed from _id to id
            name: user.name 
        });
    } catch (error) {
        console.log(error, 'err---->');
        res.status(500).json({ status: false, message: error.message });
    }
};

exports.show = async (req, res, next) => {
    try {
        const { id } = req.body; // Assuming id is phoneNumber based on your logic
        console.log(id);

        const response = await UserServices.getUserByPhoneNumber(id);
        if (!response) {
            throw new Error('User not found');
        }

        res.status(200).json({ status: true, success: "sendData", res: response });
    } catch (err) {
        console.log(err);
        next(err);
    }
};

exports.test = async (req, res, next) => {
    try {
        const response = await UserServices.Test();
        res.status(200).json({ status: true, success: "sendData", res: response });
    } catch (err) {
        console.log(err);
        next(err);
    }
};

// Get all users of an institution
exports.getAllUsersOfInstitution = async (req, res) => {
    const { institutionKey } = req.body;

    try {
        const users = await User.findAll({
            where: { institutionKey },
            include: [{ model: Shift, as: 'shift', attributes: ['name'] }] // Include Shift model
        });

        const usersWithShifts = users.map(user => {
            const userData = user.toJSON();
            return {
                ...userData,
                shiftName: user.shift ? user.shift.name : 'Unassigned'
            };
        });

        res.json(usersWithShifts);
    } catch (error) {
        console.error('Error fetching users with shifts:', error);
        res.status(500).json({ error: 'Error fetching users' });
    }
};

// Get personal data by employee ID
exports.getPersonalData = async (req, res) => {
    const { employeeId } = req.query;

    try {
        const personalData = await User.findOne({
            where: { id: employeeId } // Use 'id' instead of '_id'
        });

        if (!personalData) {
            return res.status(404).json({ error: 'User not found' });
        }

        return res.status(201).json(personalData);
    } catch (error) {
        console.error('Error fetching user data:', error);
        res.status(500).json({ error: 'Error fetching user data' });
    }
};

exports.saveFcmToken = async (req, res) => {
    console.log("here saving fcm token");
    console.log("req.body", req.body);

    const { userId, token, deviceType } = req.body;

    try {
        const user = await User.findOne({ where: { id: userId } });
        console.log("user", user);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }
        console.log("user fcm token", user.fcmToken);
        user.fcmToken = token;
        
        user.deviceType = deviceType;
        await user.save();
        console.log("user fcm token after save", user.fcmToken);
        return res.status(200).json({ message: 'FCM token saved successfully' });
    } catch (error) {
        console.error('Error saving FCM token:', error);
        res.status(500).json({ error: 'Error saving FCM token' });
    }
};