const { Server } = require("socket.io");

let io;
const allowedOrigins = [
  "https://ess-admin-lime.vercel.app",

];
function initSocket(server) {
  io = new Server(server, {
    path: '/socket.io',
    cors: {
      origin: allowedOrigins,
      methods: ["GET", "POST"],
      credentials: true // if you use cookies/auth
    }
  });

io.on("connection", (socket) => {
  console.log("A user connected: ", socket.id);

  // Existing dynamic room join
  socket.on('join', (userId) => {
    if (userId) {
      socket.join(String(userId));
      console.log(`👤 User ${userId} joined their room`);
    }
  });
  // --- Add this for admins! ---
  socket.on('admin_join', (adminId) => {
    socket.join('admins');
    console.log(`Admin ${adminId || socket.id} joined 'admins' room`);
  });

  socket.on("disconnect", () => {
    console.log("❌ A user disconnected:", socket.id);
  });
});
}
function getIo() {
  if (!io) {
    throw new Error("Socket.io is not initialized!");
  }
  return io;
}

module.exports = { initSocket, getIo };
