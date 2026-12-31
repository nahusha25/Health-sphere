import { HospitalState } from '../types';

const today = new Date().toISOString().slice(0, 10);

export const INITIAL_STATE: HospitalState = {
  patients: [
    { id: 'PAT-1001', name: 'Aarav Mehta', gender: 'Male', age: 34, bloodGroup: 'O+', mobile: '9876543210', email: 'aarav.mehta@example.com', allergies: 'Penicillin', history: 'Mild hypertension', status: 'Active', registeredAt: today },
    { id: 'PAT-1002', name: 'Sneha Kapoor', gender: 'Female', age: 29, bloodGroup: 'A+', mobile: '9876543211', email: 'sneha.kapoor@example.com', allergies: 'None', history: 'No chronic conditions', status: 'Active', registeredAt: today },
    { id: 'PAT-1003', name: 'Rohan Verma', gender: 'Male', age: 52, bloodGroup: 'B+', mobile: '9876543212', email: 'rohan.verma@example.com', allergies: 'Sulfa drugs', history: 'Type 2 Diabetes', status: 'Active', registeredAt: today },
    { id: 'PAT-1004', name: 'Meera Iyer', gender: 'Female', age: 41, bloodGroup: 'AB+', mobile: '9876543213', email: 'meera.iyer@example.com', allergies: 'None', history: 'Seasonal asthma', status: 'Active', registeredAt: today },
  ],
  appointments: [
    { id: 'APT-2001', patientId: 'PAT-1001', patientName: 'Aarav Mehta', doctor: 'Dr. Ananya Sharma', department: 'Cardiology', date: today, time: '09:30', type: 'Cardiology Visit', status: 'Checked In' },
    { id: 'APT-2002', patientId: 'PAT-1002', patientName: 'Sneha Kapoor', doctor: 'Dr. Rajesh Menon', department: 'General Medicine', date: today, time: '10:15', type: 'General Visit', status: 'Open' },
    { id: 'APT-2003', patientId: 'PAT-1004', patientName: 'Meera Iyer', doctor: 'Dr. Priya Nair', department: 'Pediatrics', date: today, time: '11:00', type: 'Follow-up', status: 'In Consultation' },
  ],
  schedules: [
    { id: 'SCH-01', doctor: 'Dr. Ananya Sharma', department: 'Cardiology', days: 'Mon - Sat', hours: '09:00 - 17:00', room: 'OPD Room 1' },
    { id: 'SCH-02', doctor: 'Dr. Rajesh Menon', department: 'General Medicine', days: 'Mon - Sat', hours: '09:00 - 17:00', room: 'OPD Room 2' },
    { id: 'SCH-03', doctor: 'Dr. Priya Nair', department: 'Pediatrics', days: 'Mon - Fri', hours: '10:00 - 16:00', room: 'OPD Room 3' },
  ],
  consultations: [
    { id: 'CON-101', patientId: 'PAT-1001', patientName: 'Aarav Mehta', doctor: 'Dr. Ananya Sharma', date: today, symptoms: 'Routine cardiac follow-up', diagnosis: 'Stable BP', prescription: 'Atorvastatin 10mg once daily', status: 'Signed' },
  ],
  questionnaires: [
    { id: 'QUE-01', patientId: 'PAT-1001', patientName: 'Aarav Mehta', title: 'Pre-Visit Intake', date: today, summary: 'No chest pain; taking regular meds.' },
  ],
  beds: [
    { id: 'BED-101', ward: 'General Ward', number: 'GW-101', status: 'Occupied', patientId: 'PAT-1003', patientName: 'Rohan Verma', doctor: 'Dr. Rajesh Menon', admittedAt: today, expectedDischarge: today },
    { id: 'BED-102', ward: 'General Ward', number: 'GW-102', status: 'Vacant' },
    { id: 'BED-103', ward: 'General Ward', number: 'GW-103', status: 'Under Cleaning' },
    { id: 'BED-201', ward: 'ICU', number: 'ICU-201', status: 'Vacant' },
    { id: 'BED-202', ward: 'ICU', number: 'ICU-202', status: 'Vacant' },
    { id: 'BED-301', ward: 'Private', number: 'PVT-301', status: 'Vacant' },
  ],
  vitals: [
    { id: 'VIT-3001', patientId: 'PAT-1001', patientName: 'Aarav Mehta', recordedAt: `${today} 09:35`, temperature: '98.6 F', pulse: '76 bpm', bp: '122/80', spo2: '99%', weight: '72 kg', notes: 'Stable at triage' },
  ],
  medRounds: [
    { id: 'MR-01', patientName: 'Rohan Verma', medicine: 'Paracetamol 500mg', dose: '1 tab', scheduledTime: '12:00', status: 'Due' },
  ],
  nursingTasks: [
    { id: 'NT-01', patientName: 'Rohan Verma', task: 'Check fasting sugar & wound dressing', shift: 'Morning', status: 'Pending' },
  ],
  handovers: [
    { id: 'HO-01', shift: 'Night -> Morning', nurse: 'Nurse Kavita', summary: 'Rohan Verma in GW-101 stable overnight.', time: '07:30' },
  ],
  intakeOutput: [
    { id: 'IO-01', patientName: 'Rohan Verma', intakeMl: 1200, outputMl: 950, time: '10:00' },
  ],
  labs: [
    {
      id: 'LAB-4001', patientId: 'PAT-1001', patientName: 'Aarav Mehta', template: 'Complete Blood Count (CBC)', orderedBy: 'Dr. Ananya Sharma', date: today, sampleCollected: false, status: 'Pending',
      parameters: [
        { id: 'p1', name: 'Hemoglobin', result: '', unit: 'g/dL', range: '13.5 - 17.5', required: true },
        { id: 'p2', name: 'WBC Count', result: '', unit: 'cells/mcL', range: '4500 - 11000', required: true },
        { id: 'p3', name: 'Platelets', result: '', unit: 'lakhs/mcL', range: '1.5 - 4.5', required: true },
      ],
    },
    {
      id: 'LAB-4002', patientId: 'PAT-1003', patientName: 'Rohan Verma', template: 'Blood Glucose (Fasting)', orderedBy: 'Dr. Rajesh Menon', date: today, sampleCollected: true, status: 'Signed',
      parameters: [
        { id: 'p4', name: 'Fasting Glucose', result: '94', unit: 'mg/dL', range: '70 - 100', required: true },
      ],
    },
  ],
  emergencies: [
    { id: 'EMG-5001', patientName: 'Vikram Rao', age: 48, priority: 'Critical', complaint: 'Acute chest pain', assignedDoctor: 'Dr. Ananya Sharma', arrivedAt: `${today} 09:10`, status: 'Under Treatment' },
    { id: 'EMG-5002', patientName: 'Nisha Desai', age: 26, priority: 'High', complaint: 'High fever & dehydration', assignedDoctor: 'Dr. Rajesh Menon', arrivedAt: `${today} 09:45`, status: 'Waiting' },
  ],
  operations: [
    { id: 'OT-6001', patientName: 'Rohan Verma', procedure: 'Laparoscopic Cholecystectomy', otRoom: 'OT Suite 1', surgeon: 'Dr. Rajesh Menon', date: today, time: '14:00', status: 'Scheduled' },
  ],
  rehab: [
    { id: 'REH-7001', patientName: 'Aarav Mehta', therapyType: 'Cardiac Physiotherapy', therapist: 'Dr. Priya Nair', completedSessions: 2, totalSessions: 8, status: 'Active' },
  ],
  medicines: [
    { id: 'MED-01', name: 'Paracetamol 500mg', batch: 'BCH-2401', expiry: '2027-06-30', stock: 240, reorderLevel: 50, price: 25 },
    { id: 'MED-02', name: 'Amoxicillin 500mg', batch: 'BCH-2409', expiry: '2027-02-15', stock: 18, reorderLevel: 30, price: 85 },
    { id: 'MED-03', name: 'Atorvastatin 10mg', batch: 'BCH-2412', expiry: '2027-09-01', stock: 0, reorderLevel: 25, price: 110 },
  ],
  claims: [
    { id: 'CLM-8001', patientName: 'Rohan Verma', insurer: 'Star Health Care', policyNo: 'SH-992817', amount: 15000, status: 'Under Review' },
  ],
  invoices: [
    { id: 'INV-9001', patientId: 'PAT-1001', patientName: 'Aarav Mehta', date: today, description: 'Cardiology Consultation + CBC Lab', total: 1250, paid: 0, status: 'Unpaid' },
    { id: 'INV-9002', patientId: 'PAT-1003', patientName: 'Rohan Verma', date: today, description: 'General Ward + Glucose Test', total: 2200, paid: 2200, status: 'Paid' },
  ],
  departments: ['Cardiology', 'General Medicine', 'Pediatrics', 'Laboratory', 'Orthopedics'],
  practitioners: [
    { id: 'PRAC-01', name: 'Dr. Ananya Sharma', department: 'Cardiology', fee: 800 },
    { id: 'PRAC-02', name: 'Dr. Rajesh Menon', department: 'General Medicine', fee: 500 },
    { id: 'PRAC-03', name: 'Dr. Priya Nair', department: 'Pediatrics', fee: 600 },
  ],
  serviceUnits: [
    { id: 'SU-01', name: 'OPD Room 1', type: 'Outpatient' },
    { id: 'SU-02', name: 'General Ward', type: 'Inpatient' },
    { id: 'SU-03', name: 'ICU Unit', type: 'Inpatient' },
  ],
};
