const express = require('express');
const http = require('http');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { setupSSE, setupUserSSE } = require('./utils/sseUtils');
const { initSocket } = require("./config/websocket");
const { sequelize, syncDatabase } = require('./config/db');
const { getIo } = require("./config/websocket");
// Load environment variables
require('dotenv').config();

// Initialize Express app and HTTP server
const app = express();
const server = http.createServer(app)

// Set Content Security Policy
app.use((req, res, next) => {
  res.setHeader(
    'Content-Security-Policy',
    "connect-src 'self' http://192.168.100.6:9000 chrome://resources chrome://theme;"
  );
  next();
});

// Middleware to allow CORS (for development)
// Define the SSE route
app.get('/sse', setupSSE);
app.get('/sseUser/:userId', setupUserSSE);

// CORS configuration
const allowedOrigins = [
  'http://localhost:3000',
  'http://10.2.0.2:3000',
  "https://ess-admin-lime.vercel.app",
];

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  allowedHeaders: ['Content-Type', 'Authorization'],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
};

// Middleware
app.use(cors(corsOptions));
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('config'));

// Handle preflight requests for specific routes
app.options('/adm/admins/login', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', 'http://localhost:3000');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.sendStatus(200);
});

// Routes
const routes = [
  { path: '/test', router: require('./routes/test.routes') },
  { path: '/adm/admins', router: require('./routes/admin.routes') },
  // { path: '/attendance', router: require('./routes/overView.routes') },
  { path: '/api', router: require('./routes/user.routes') },
  // //{ path: '/users', router: require('./routes/user') },
  { path: '/checks', router: require('./routes/checkInOut.routes') },
  // { path: '/todolist', router: require('./routes/toDo_apis.routes') },
  { path: '/ins', router: require('./routes/institution.routes') },
  { path: '/shifts', router: require('./routes/shift.routes') },
  { path: '/leaves', router: require('./routes/leaves.routes') },
  // { path: '/noti', router: require('./routes/noti.routes') },
  { path: '/break', router: require('./routes/breakTime.routes') },
  { path: '/extraHours', router: require('./routes/extraHoursAdjustment.routes') },
  { path: '/holidays', router: require('./routes/publicHoliday.routes') },
];

// Register routes
routes.forEach((route) => {
  app.use(route.path, route.router);
});

// Health check endpoints
app.get('/', (req, res) => {
  res.send('Server is running');
});

app.get('/ins', (req, res) => {
  res.send('Institution endpoint');
});
app.get('/api/test-admin-notification', (req, res) => {
  const { getIo } = require('./config/websocket');
  const io = getIo();

  io.to('admins').emit('notify_admin', {
    message: 'Test notification to admins!',
    timestamp: Date.now(),
  });

  res.send('Test notification sent to admins!');
});
initSocket(server);

// Notify users missing their check-in/out
const { scheduleMissedCheckNotifications } = require('./services/missedCheckin.service');
scheduleMissedCheckNotifications();
// Start server after database sync
const port = process.env.PORT || 9000;
const startServer = async () => {
  try {
    await syncDatabase(); // Sync the database before starting the server
    server.listen( port,process.env.SERVER_IP, () => {
      console.log(`Server running at http://${process.env.SERVER_IP}:${port}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
  }
};

startServer();