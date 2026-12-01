import { useEffect, useMemo, useState } from 'react';
import { createApi } from './api.js';

const today = () => new Date().toISOString().slice(0, 10);

export default function App() {
  const [session, setSession] = useState(() => JSON.parse(localStorage.getItem('session') || 'null'));
  const api = useMemo(() => createApi(() => session?.token), [session]);

  const signIn = (s) => { localStorage.setItem('session', JSON.stringify(s)); setSession(s); };
  const signOut = () => { localStorage.removeItem('session'); setSession(null); };

  return (
    <>
      <header>
        <h1>CareSlot</h1>
        {session && <div><span>{session.name}</span> <button onClick={signOut}>Sign out</button></div>}
      </header>
      <main>
        {!session ? <Auth api={api} onDone={signIn} /> : <Dashboard api={api} session={session} onExpired={signOut} />}
      </main>
    </>
  );
}

function Auth({ api, onDone }) {
  const [error, setError] = useState('');
  const submit = (path) => async (e) => {
    e.preventDefault();
    try { onDone(await api(path, 'POST', Object.fromEntries(new FormData(e.target)))); }
    catch (x) { setError(x.message); }
  };
  return (
    <section>
      <h2>Sign in to manage your appointments</h2>
      <div className="cols">
        <form onSubmit={submit('/login')}>
          <label>Email<input name="email" type="email" required /></label>
          <label>Password<input name="password" type="password" required /></label>
          <button>Sign in</button>
        </form>
        <form onSubmit={submit('/register')}>
          <label>New patient? Full name<input name="name" required /></label>
          <label>Email<input name="email" type="email" required /></label>
          <label>Password (8+ characters)<input name="password" type="password" minLength={8} required /></label>
          <button>Create account</button>
        </form>
      </div>
      <p className="msg err">{error}</p>
      <p className="msg">Demo doctor: asha@clinic.test / password123</p>
    </section>
  );
}

function Dashboard({ api, session, onExpired }) {
  const isPatient = session.role === 'patient';
  const [appts, setAppts] = useState([]);

  const loadAppts = () => api('/appointments').then(setAppts).catch((e) => e.message === 'Please sign in' && onExpired());
  useEffect(() => { loadAppts(); }, []);

  const update = async (id, status) => { await api(`/appointments/${id}`, 'PATCH', { status }); loadAppts(); };

  return (
    <>
      {isPatient && <BookingForm api={api} onBooked={loadAppts} />}
      <section>
        <h2>{isPatient ? 'Your appointments' : 'Your patients'}</h2>
        {appts.length === 0 && <p>No appointments yet.{isPatient && ' Pick a doctor and a time above to book one.'}</p>}
        {appts.map((a) => (
          <div className="row" key={a.id}>
            <div>
              <strong>{a.date} at {a.time}</strong> · {isPatient ? a.doctor : a.patient}
              <div className="sub">{a.reason || 'No reason given'}</div>
            </div>
            <div>
              <span className={`tag ${a.status}`}>{a.status}</span>
              {a.status === 'booked' && (
                <>
                  {!isPatient && <button className="ghost" onClick={() => update(a.id, 'completed')}>Mark done</button>}
                  <button className="ghost" onClick={() => update(a.id, 'cancelled')}>Cancel</button>
                </>
              )}
            </div>
          </div>
        ))}
      </section>
    </>
  );
}

function BookingForm({ api, onBooked }) {
  const [doctors, setDoctors] = useState([]);
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(today());
  const [slots, setSlots] = useState([]);
  const [time, setTime] = useState('');
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState({ text: '', ok: false });

  useEffect(() => { api('/doctors').then((d) => { setDoctors(d); setDoctorId(d[0]?.id || ''); }); }, []);
  const loadSlots = () => {
    setTime('');
    if (doctorId && date) api(`/doctors/${doctorId}/slots?date=${date}`).then(setSlots);
  };
  useEffect(loadSlots, [doctorId, date]);

  const book = async () => {
    if (!time) return setMsg({ text: 'Choose a time first.', ok: false });
    try {
      await api('/appointments', 'POST', { doctor_id: Number(doctorId), date, time, reason });
      setMsg({ text: 'Appointment booked.', ok: true });
      setReason(''); onBooked();
    } catch (e) { setMsg({ text: e.message, ok: false }); }
    loadSlots();
  };

  return (
    <section>
      <h2>Book an appointment</h2>
      <div className="cols">
        <div>
          <label htmlFor="doc">Doctor</label>
          <select id="doc" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.name} – {d.specialty}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="date">Date</label>
          <input id="date" type="date" min={today()} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      <label>Available times</label>
      <div className="slots">
        {slots.length === 0 ? 'No free times on this date.' : slots.map((t) => (
          <button key={t} className={`slot ${t === time ? 'on' : ''}`} onClick={() => setTime(t)}>{t}</button>
        ))}
      </div>
      <label htmlFor="reason">Reason for visit</label>
      <textarea id="reason" rows="2" value={reason} onChange={(e) => setReason(e.target.value)} />
      <button onClick={book}>Book appointment</button>
      <p className={`msg ${msg.ok ? 'ok' : 'err'}`}>{msg.text}</p>
    </section>
  );
}
