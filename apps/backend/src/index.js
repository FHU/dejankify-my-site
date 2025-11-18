import express from 'express';
import cors from 'cors';
import {PrismaClient} from '@prisma/client'

const prisma = new PrismaClient()

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());


app.get( '/api/users', async (req, res)=> {
  // get the users from the db 
  const users = await prisma.user.findMany()
  
  res.json(users)
})

// Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Backend is running!' });
});

app.get('/api/data', (req, res) => {
  res.json({
    message: 'Dejankify backend says "6-7"!',
    timestamp: new Date().toISOString(),
    data: [
      { id: 1, name: 'Item 1' },
      { id: 2, name: 'Item 2' },
      { id: 3, name: 'Item 3' }
    ]
  });
});

app.post('/api/echo', (req, res) => {
  res.json({
    message: 'Echo endpoint',
    received: req.body
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Backend server running on http://localhost:${PORT}`);
});
