const express = require('express');
const router = express.Router();
const Task = require('../models/Task');

// Middleware to check authentication
const isAuth = (req, res, next) => {
  if (req.session.userId) {
    next();
  } else {
    res.status(401).json({ message: 'Not authenticated' });
  }
};

router.use(isAuth);

// Get all tasks for the user (History)
router.get('/all', async (req, res) => {
  try {
    const tasks = await Task.find({ userId: req.session.userId }).sort({ date: -1, createdAt: -1 });
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Get tasks for a specific date
router.get('/', async (req, res) => {
  try {
    const { date } = req.query; // YYYY-MM-DD
    const tasks = await Task.find({ userId: req.session.userId, date });
    res.status(200).json(tasks);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Create a new task
router.post('/', async (req, res) => {
  try {
    const { title, description, date } = req.body;
    const newTask = new Task({
      userId: req.session.userId,
      title,
      description,
      date,
    });
    await newTask.save();
    res.status(201).json(newTask);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Update a task (title, description, completed)
router.put('/:id', async (req, res) => {
  try {
    const { title, description, completed } = req.body;
    const task = await Task.findOneAndUpdate(
      { _id: req.params.id, userId: req.session.userId },
      { title, description, completed },
      { new: true }
    );
    if (!task) return res.status(404).json({ message: 'Task not found' });
    res.status(200).json(task);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Delete a task
router.delete('/:id', async (req, res) => {
  try {
    const task = await Task.findOneAndDelete({ _id: req.params.id, userId: req.session.userId });
    if (!task) return res.status(404).json({ message: 'Task not found' });
    res.status(200).json({ message: 'Task deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get status for each day (for calendar)
router.get('/status', async (req, res) => {
  try {
    const tasks = await Task.find({ userId: req.session.userId });
    
    // Group tasks by date
    const tasksByDate = tasks.reduce((acc, task) => {
      acc[task.date] = acc[task.date] || [];
      acc[task.date].push(task);
      return acc;
    }, {});

    const statusMap = {};
    const now = new Date();

    Object.keys(tasksByDate).forEach(dateStr => {
      const dayTasks = tasksByDate[dateStr];
      const allCompleted = dayTasks.every(t => t.completed) && dayTasks.length > 0;
      
      // Deadline is 1 AM the next day
      const dateObj = new Date(dateStr);
      const deadline = new Date(dateObj);
      deadline.setDate(deadline.getDate() + 1);
      deadline.setHours(1, 0, 0, 0);

      if (allCompleted) {
        statusMap[dateStr] = 'success';
      } else if (now > deadline) {
        statusMap[dateStr] = 'failure';
      } else {
        statusMap[dateStr] = 'in-progress';
      }
    });

    // Calculate Streak
    let streak = 0;
    const sortedDates = Object.keys(statusMap).sort((a, b) => new Date(b) - new Date(a));
    
    // Check if yesterday or today is success/in-progress to continue streak
    // A streak is counted if every day before today (that had tasks) was a success.
    for (const d of sortedDates) {
      if (statusMap[d] === 'success') {
        streak++;
      } else if (statusMap[d] === 'failure') {
        break; 
      }
      // if in-progress, we don't increment but we don't break (it might be today)
    }

    res.status(200).json({ statusMap, streak });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
