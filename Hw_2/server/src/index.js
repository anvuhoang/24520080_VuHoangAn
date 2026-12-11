import { createApp } from './app.js';

const PORT = Number(process.env.PORT) || 3205;
createApp().listen(PORT, (error) => {
  if (error) throw error; // Express 5 reports a busy port here
  console.log(`Lab 5 Hw_2 API on http://localhost:${PORT}`);
});
