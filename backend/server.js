require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');

const SECRET = process.env.JWT_SECRET || 'dev-secret';
const app = express();
app.use(cors());
app.use(express.json());

const sign = (u) => jwt.sign({ id: u.id, name: u.name, role: u.role }, SECRET, { expiresIn: '8h' });

const auth = (roles) => (req, res, next) => {
  try {
    const user = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), SECRET);
    if (roles && !roles.includes(user.role)) return res.status(403).json({ error: 'Not allowed' });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Please sign in' });
  }
};

// Wrap async handlers so errors return JSON instead of crashing
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  console.error(e);
  res.status(500).json({ error: 'Server error' });
});

app.post('/api/register', wrap(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password || password.length < 8)
    return res.status(400).json({ error: 'Name, email and a password of 8+ characters are required' });
  try {
    const [r] = await db.query('INSERT INTO users (name,email,password,role) VALUES (?,?,?,?)',
      [name, email.toLowerCase(), await bcrypt.hash(password, 10), 'patient']);
    const u = { id: r.insertId, name, role: 'patient' };
    res.json({ token: sign(u), name, role: 'patient' });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'That email is already registered' });
    throw e;
  }
}));

app.post('/api/login', wrap(async (req, res) => {
  const [[u]] = await db.query('SELECT * FROM users WHERE email=?', [(req.body.email || '').toLowerCase()]);
  if (!u || !(await bcrypt.compare(req.body.password || '', u.password)))
    return res.status(401).json({ error: 'Email or password is incorrect' });
  res.json({ token: sign(u), name: u.name, role: u.role });
}));

app.get('/api/doctors', auth(), wrap(async (_req, res) => {
  const [rows] = await db.query('SELECT u.id, u.name, d.specialty FROM doctors d JOIN users u ON u.id=d.id ORDER BY u.name');
  res.json(rows);
}));

// Free 30-minute slots for a doctor on a date
app.get('/api/doctors/:id/slots', auth(), wrap(async (req, res) => {
  const [[d]] = await db.query('SELECT * FROM doctors WHERE id=?', [req.params.id]);
  if (!d) return res.status(404).json({ error: 'Doctor not found' });
  const [taken] = await db.query("SELECT time FROM appointments WHERE doctor_id=? AND date=? AND status='booked'", [d.id, req.query.date]);
  const takenSet = new Set(taken.map((r) => r.time.slice(0, 5)));
  const slots = [];
  for (let h = d.start_hour; h < d.end_hour; h++)
    for (const m of ['00', '30']) {
      const t = `${String(h).padStart(2, '0')}:${m}`;
      if (!takenSet.has(t)) slots.push(t);
    }
  res.json(slots);
}));

app.post('/api/appointments', auth(['patient']), wrap(async (req, res) => {
  const { doctor_id, date, time, reason } = req.body;
  if (!doctor_id || !date || !time) return res.status(400).json({ error: 'Doctor, date and time are required' });
  if (new Date(`${date}T${time}`) < new Date()) return res.status(400).json({ error: 'Choose a time in the future' });
  try {
    await db.query('INSERT INTO appointments (patient_id,doctor_id,date,time,reason) VALUES (?,?,?,?,?)',
      [req.user.id, doctor_id, date, time, reason || '']);
    res.json({ ok: true });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'That slot was just taken. Pick another time.' });
    throw e;
  }
}));

app.get('/api/appointments', auth(), wrap(async (req, res) => {
  const col = req.user.role === 'doctor' ? 'a.doctor_id' : 'a.patient_id';
  const [rows] = await db.query(
    `SELECT a.id, a.date, TIME_FORMAT(a.time,'%H:%i') AS time, a.reason, a.status, p.name AS patient, d.name AS doctor
     FROM appointments a JOIN users p ON p.id=a.patient_id JOIN users d ON d.id=a.doctor_id
     WHERE ${col}=? ORDER BY a.date, a.time`, [req.user.id]);
  res.json(rows);
}));

app.patch('/api/appointments/:id', auth(), wrap(async (req, res) => {
  const { status } = req.body;
  const allowed = req.user.role === 'doctor' ? ['completed', 'cancelled'] : ['cancelled'];
  if (!allowed.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  const col = req.user.role === 'doctor' ? 'doctor_id' : 'patient_id';
  const [r] = await db.query(`UPDATE appointments SET status=? WHERE id=? AND ${col}=? AND status='booked'`,
    [status, req.params.id, req.user.id]);
  r.affectedRows ? res.json({ ok: true }) : res.status(404).json({ error: 'Appointment not found' });
}));

// Seed demo doctors on first run
async function seed() {
  const [[{ n }]] = await db.query("SELECT COUNT(*) AS n FROM users WHERE role='doctor'");
  if (n) return;
  const hash = await bcrypt.hash('password123', 10);
  for (const [name, email, spec] of [
    ['Dr. Asha Rao', 'asha@clinic.test', 'Cardiology'],
    ['Dr. Ravi Kumar', 'ravi@clinic.test', 'Dermatology'],
    ['Dr. Meera Nair', 'meera@clinic.test', 'General Medicine'],
  ]) {
    const [r] = await db.query('INSERT INTO users (name,email,password,role) VALUES (?,?,?,?)', [name, email, hash, 'doctor']);
    await db.query('INSERT INTO doctors (id,specialty) VALUES (?,?)', [r.insertId, spec]);
  }
  console.log('Seeded demo doctors (password: password123)');
}

const PORT = process.env.PORT || 5000;
seed()
  .then(() => app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`)))
  .catch((e) => { console.error('Database connection failed. Check .env and that schema.sql was run.\n', e.message); process.exit(1); });
