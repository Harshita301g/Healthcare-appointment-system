CREATE DATABASE IF NOT EXISTS careslot;
USE careslot;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('patient','doctor') NOT NULL DEFAULT 'patient',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS doctors (
  id INT PRIMARY KEY,
  specialty VARCHAR(100) NOT NULL,
  start_hour TINYINT NOT NULL DEFAULT 9,
  end_hour TINYINT NOT NULL DEFAULT 17,
  FOREIGN KEY (id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS appointments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  patient_id INT NOT NULL,
  doctor_id INT NOT NULL,
  date DATE NOT NULL,
  time TIME NOT NULL,
  reason VARCHAR(255),
  status ENUM('booked','cancelled','completed') NOT NULL DEFAULT 'booked',
  -- Only booked rows get a value, so cancelled slots can be re-booked
  -- while two active bookings for the same doctor/date/time are impossible.
  active_slot VARCHAR(40) GENERATED ALWAYS AS
    (IF(status = 'booked', CONCAT(doctor_id, '-', date, '-', time), NULL)) STORED,
  UNIQUE KEY uniq_active_slot (active_slot),
  FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (doctor_id) REFERENCES doctors(id),
  INDEX idx_patient (patient_id),
  INDEX idx_doctor_date (doctor_id, date)
);
