// Store connected clients
const clients = new Set();
// Store connected users with their IDs
const userConnections = new Map(); // Key: userId, Value: SSE response

// SSE endpoint for specific users
const setupUserSSE = (req, res) => {
  const userId = req.params.userId;
  console.log(`User ${userId} connected to SSE`);

  // SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');

  // Store connection with user ID
  userConnections.set(userId, res);

  // Initial connection message
  res.write(`event: connected\ndata: ${JSON.stringify({ message: 'SSE connection established' })}\n\n`);

  // Handle client disconnect
  req.on('close', () => {
    console.log(`User ${userId} disconnected`);
    userConnections.delete(userId);
    res.end();
  });
};

// Send update to specific user
const notifyUser = (userId, data) => {
  const client = userConnections.get(userId);
  if (client) {
    client.write(`event: update\ndata: ${JSON.stringify(data)}\n\n`);
  }
};
// Function to handle SSE connections
const setupSSE = (req, res) => {
  console.log('Client connected to SSE');

  // Set headers for SSE
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');

  // Add the client to the set
  clients.add(res);

  // Send initial data
  res.write(`event: connected\ndata: ${JSON.stringify({ message: 'Connected to SSE' })}\n\n`);

  // Handle client disconnect
  req.on('close', () => {
    console.log('Client disconnected from SSE');
    clients.delete(res);
    res.end();
  });
};

// Function to broadcast updates to all clients
const broadcast = (event, data) => {
  clients.forEach((client) => {
    client.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  });
};

module.exports = { setupSSE, broadcast,setupUserSSE,notifyUser };