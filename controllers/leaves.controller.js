const { Leave, User, AnnualLeave } = require('../models');
const { getIo } = require("../config/websocket");
const moment = require('moment-timezone');
const { broadcast } = require('../utils/sseUtils');
const { Sequelize } = require('sequelize');
const { Op } = Sequelize;


const { notifyEmployeeFCM, notifyAdminsSocket } = require('../services/notification.service');
const { NotificationTypes } = require('../constants/notificationTypes');


// Create a leave request
const createLeave = async (req, res) => {
    try {
        req.body.employeeId = req.user.id;
        const leaveRequest = await Leave.create(req.body);

        const employee = await User.findByPk(req.user.id);
            if (employee) {
            await notifyAdminsSocket(
                'طلب إجازة جديد',
                `قدم ${employee.name} طلب إجازة جديد.`,
                NotificationTypes.LEAVE_REQUEST_SUBMITTED,
                { leaveId: leaveRequest.id, employeeId: employee.id }
            );
            }
        // Fetch leave requests with employee names
        const leaveRequests = await Leave.findAll({
            include: [{
                model: User,
                as: 'employee',
                attributes: ['id', 'name']
            }]
        });

        const leaveRequestsWithNames = leaveRequests.map(req => ({
            ...req.get({ plain: true }),
            employeeName: req.employee ? req.employee.name : 'Unknown Employee',
            employee: undefined
        }));

        broadcast('new-leave-request', { 
            requestId: leaveRequestsWithNames, 
            message: 'Urgent request received' 
        });

        res.status(201).json({ 
            message: 'Leave request created successfully', 
            leaveRequests: leaveRequestsWithNames 
        });
    } catch (error) {
        res.status(400).json({ 
            message: 'Error creating leave request', 
            error: error.message 
        });
    }
};

// Get all leave requests
const getAllLeaves = async (req, res) => {
    try {
        const leaves = await Leave.findAll({
            include: [{
                model: User,
                as: 'employee',
                attributes: ['id', 'name']
            }]
        });

        const annualLeaves = await AnnualLeave.findAll();
        const annualLeaveMap = annualLeaves.reduce((acc, annual) => {
            acc[annual.userId] = annual.value;
            return acc;
        }, {});

        const leaveRequestsWithNames = leaves.map(req => {
            const leaveObj = req.get({ plain: true });
            return {
                ...leaveObj,
                employeeName: req.employee ? req.employee.name : 'Unknown Employee',
                annualPaidLeave: (leaveObj.type === 'Paid') 
                    ? annualLeaveMap[leaveObj.employeeId] || 0 
                    : null,
                employee: undefined
            };
        });

        res.status(200).json(leaveRequestsWithNames);
    } catch (error) {
        res.status(500).json({ 
            message: 'Error fetching leave requests', 
            error: error.message 
        });
    }
};
const getEmployeeMonthLeavesUser = async (req, res) => {
    const {  month } = req.query;
    const userId  = req.user.id;
    console.log(`-----Hello from User ${userId} ${month}`)
    if (!userId || !month) {
        return res.status(400).json({ 
            message: 'Invalid input. Please provide both employee ID and month.' 
        });
    }
    console.log("here we go  ");
    try {
        const result = await fetchEmployeeLeavesForMonth(userId, month);
        const resultDays = await fetchEmployeeLeaveDayForMonth(userId, month);
        const responseData = {
            leaves: result,
            leaveDays: resultDays,
        };
        res.status(200).json(responseData);
    } catch (error) {
        console.log(error)
        console.error(error);
        res.status(500).json({ 
            message: 'Error fetching leave requests', 
            error: error.message 
        });
    }
};

// Get Monthly leave requests for one employee
const getEmployeeMonthLeaves = async (req, res) => {
    const {  month } = req.query;
    // const employeeId = req.user.id;
     const {  userId } = req.query;
    console.log(`-----Hello from getEmployeeMonthLeaves ${userId} ${month}`)
    if (!userId || !month) {
        return res.status(400).json({ 
            message: 'Invalid input. Please provide both employee ID and month.' 
        });
    }
    console.log("here we go  ");
    try {
        const result = await fetchEmployeeLeavesForMonth(userId, month);
        const resultDays = await fetchEmployeeLeaveDayForMonth(userId, month);
        const responseData = {
            leaves: result,
            leaveDays: resultDays,
        };
        res.status(200).json(responseData);
    } catch (error) {
        console.log(error)
        console.error(error);
        res.status(500).json({ 
            message: 'Error fetching leave requests', 
            error: error.message 
        });
    }
};

// Get a specific leave request by ID
const getLeaveById = async (req, res) => {
    try {
        const leave = await Leave.findByPk(req.params.id);
        if (!leave) {
            return res.status(404).json({ message: 'Leave request not found' });
        }
        res.status(200).json(leave);
    } catch (error) {
        res.status(500).json({ 
            message: 'Error fetching leave request', 
            error: error.message 
        });
    }
};

// Update a leave request
const updateLeave = async (req, res) => {
    try {
        const [updated] = await Leave.update(req.body, {
            where: { id: req.params.id },
            returning: true
        });

        const leave = await Leave.findByPk(req.params.id);
        if (!leave) {
            return res.status(404).json({ message: 'Leave request not found' });
        }

        const io = getIo();
        io.emit('join', leave.employeeId);
        io.to(leave.employeeId).emit("leave request updated", { 
            _id: leave.id, 
            status: leave.status, 
            type: "hourlyLeaves" 
        });

        res.status(200).json({ 
            message: 'Leave request updated successfully', 
            leave 
        });
    } catch (error) {
        res.status(400).json({ 
            message: 'Error updating leave request', 
            error: error.message 
        });
    }
};

// Approve a leave request
const approveLeaveRequest = async (req, res) => {
    const { id } = req.params;
    
    try {
        const leave = await Leave.findByPk(id, {
            include: [{ model: User, as: 'employee' }]
        });
        
        if (!leave) {
            return res.status(404).json({ message: 'Leave request not found' });
        }

        const dayCount = Math.ceil(
            (new Date(leave.endDate) - new Date(leave.startDate)) / (1000 * 60 * 60 * 24)
        ) + 1;

        await Leave.update({ status: 'Approved' }, { where: { id } });

        if (leave.type === 'Paid') {
            const latestAnnualLeave = await AnnualLeave.findOne({
                where: { userId: leave.employeeId },
                order: [['timestamp', 'DESC']]
            });

            if (latestAnnualLeave) {
                const newAnnualValue = Math.max(0, latestAnnualLeave.value - dayCount);
                await AnnualLeave.create({
                    userId: leave.employeeId,
                    value: newAnnualValue,
                    reason: leave.reason || 'Paid leave deduction',
                    timestamp: new Date()
                });
            } else {
                await AnnualLeave.create({
                    userId: leave.employeeId,
                    value: Math.max(0, 0 - dayCount),
                    reason: 'Initial paid leave deduction',
                    timestamp: new Date()
                });
            }
        }

        const updatedLeave = await Leave.findByPk(id);
        const io = getIo();
        io.to(String(updatedLeave.employeeId)).emit("leaveUpdated", {
            type: "leaves",
            status: "Rejected",
            leaveId: leave.id
          });
         // إشعار للموظف
        await notifyEmployeeFCM(
            updatedLeave.employeeId,
            'تمت الموافقة على طلب الإجازة',
            'تمت الموافقة على إجازتك بنجاح.',
            NotificationTypes.LEAVE_APPROVED,
            { leaveId: updatedLeave.id }
          );
        // Assuming admin.messaging() is handled elsewhere
        res.status(200).json({ 
            message: 'Leave request approved successfully', 
            leaveRequest: updatedLeave 
        });
        
          
    } catch (error) {
        res.status(500).json({ 
            message: 'Error updating leave request', 
            error: error.message 
        });
    }
};

// Reject a leave request
const rejectLeaveRequest = async (req, res) => {
    const { id } = req.params;
    console.log("Rejecting leave request", req.params.id);
    try {
        const [updated] = await Leave.update(
            { status: 'Rejected' },
            { where: { id }, returning: true }
        );
        
        const updatedLeave = await Leave.findByPk(id);
        if (!updatedLeave) {
            return res.status(404).json({ message: 'Leave request not found' });
        }
        console.log('Leave object:', updatedLeave.toJSON());
        console.log('Leave object:', updatedLeave.userId);
        const io = getIo();
        io.emit('join', updatedLeave.userId);
        io.to(updatedLeave.userId).emit("leaveUpdated", { 
            _id: updatedLeave.id, 
            status: "Rejected", 
            type: "leaves" 
        });
        // إشعار للموظف
        await notifyEmployeeFCM(
            updatedLeave.userId,
            'تم رفض طلب الإجازة',
            'يرجى مراجعة التفاصيل في النظام.',
            NotificationTypes.LEAVE_REJECTED,
            { leaveId: updatedLeave.id }
        );
        res.status(200).json({ 
            message: 'Leave request rejected successfully', 
            leaveRequest: updatedLeave 
        });
    } catch (error) {
        res.status(500).json({ 
            message: 'Error updating leave request', 
            error: error.message 
        });
    }
};

// Delete a leave request
const deleteLeave = async (req, res) => {
    try {
        const deleted = await Leave.destroy({ where: { id: req.params.id } });
        if (!deleted) {
            return res.status(404).json({ message: 'Leave request not found' });
        }
        res.status(200).json({ message: 'Leave request deleted successfully' });
    } catch (error) {
        res.status(500).json({ 
            message: 'Error deleting leave request', 
            error: error.message 
        });
    }
};

// Reusable function to get employee leaves for a specific month
const fetchEmployeeLeavesForMonth = async (employeeId, month) => {
    const date = moment(new Date(month));
    console.log("date: " + date.toString());
    const startDate = date.startOf('month').format("YYYY-MM-DD");
    const endDate = date.clone().add(1, 'month').startOf('month').format("YYYY-MM-DD");
    console.log("date: " + startDate.toString());
    console.log("date: " + endDate.toString());
    const leaves = await Leave.findAll({
        where: {
            userId:employeeId,
            startDate: { [Op.gte]: startDate, [Op.lt]: endDate }
        }
    });

    const leavesWithDaysCount = leaves.map(leave => {
        const leaveStartDate = moment(leave.startDate);
        const leaveEndDate = moment(leave.endDate);
        const durationInDays = leaveEndDate.diff(leaveStartDate, 'days') + 1;
        return { ...leave.get({ plain: true }), durationInDays };
    });

    return { leaves: leavesWithDaysCount };
};

const fetchEmployeeLeaveDayForMonth = async (employeeId, month) => {
    const date = moment(new Date(month));
    const startDate = date.startOf('month').format("YYYY-MM-DD");
    const endDate = date.clone().add(1, 'month').startOf('month').format("YYYY-MM-DD");

    const leaves = await Leave.findAll({
        where: {
            employeeId,
            status: 'Approved',
            startDate: { [Op.gte]: startDate, [Op.lt]: endDate }
        }
    });

    let totalPaidLeaveDays = 0;
    let totalUnpaidLeaveDays = 0;

    leaves.forEach(leave => {
        const leaveStartDate = moment(leave.startDate);
        const leaveEndDate = moment(leave.endDate);
        const durationInDays = leaveEndDate.diff(leaveStartDate, 'days') + 1;

        if (leave.type === 'Paid') {
            totalPaidLeaveDays += durationInDays;
        } else if (leave.type === 'Unpaid') {
            totalUnpaidLeaveDays += durationInDays;
        }
    });

    return { totalPaidLeaveDays, totalUnpaidLeaveDays };
};

module.exports = {
    createLeave,
    getAllLeaves,
    getEmployeeMonthLeaves,
    getLeaveById,
    updateLeave,
    approveLeaveRequest,
    rejectLeaveRequest,
    deleteLeave,
    fetchEmployeeLeavesForMonth,
};