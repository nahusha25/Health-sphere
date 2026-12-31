export type Role = 'Admin' | 'Doctor' | 'Nurse' | 'Lab' | 'Pharmacist' | 'Accounts' | 'Patient';

export type PageKey =
  | 'home'
  | 'workflows'
  | 'patients'
  | 'appointments'
  | 'schedules'
  | 'consultations'
  | 'vitals'
  | 'questionnaires'
  | 'beds'
  | 'inpatient_care'
  | 'emergency'
  | 'operations'
  | 'rehab'
  | 'lab'
  | 'pharmacy'
  | 'billing'
  | 'insurance'
  | 'admin_masters'
  | 'reports'
  | 'portal';

export const ROLE_PAGES: Record<Role, PageKey[]> = {
  Admin: [
    'home', 'workflows', 'patients', 'appointments', 'schedules', 'consultations', 'vitals', 'questionnaires',
    'beds', 'inpatient_care', 'emergency', 'operations', 'rehab', 'lab', 'pharmacy',
    'billing', 'insurance', 'admin_masters', 'reports',
  ],
  Doctor: ['home', 'workflows', 'patients', 'appointments', 'schedules', 'consultations', 'vitals', 'questionnaires', 'beds', 'emergency', 'operations', 'rehab', 'lab'],
  Nurse: ['home', 'workflows', 'patients', 'appointments', 'vitals', 'beds', 'inpatient_care', 'emergency', 'operations'],
  Lab: ['home', 'workflows', 'patients', 'lab'],
  Pharmacist: ['home', 'workflows', 'patients', 'pharmacy'],
  Accounts: ['home', 'workflows', 'billing', 'insurance', 'reports'],
  Patient: ['portal'],
};

export interface Patient {
  id: string;
  name: string;
  gender: 'Male' | 'Female' | 'Other';
  age: number;
  bloodGroup: string;
  mobile: string;
  email: string;
  allergies: string;
  history: string;
  status: 'Active' | 'Discharged';
  registeredAt: string;
}

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  doctor: string;
  department: string;
  date: string;
  time: string;
  type: string;
  status: 'Open' | 'Checked In' | 'In Consultation' | 'Completed' | 'Cancelled';
}

export interface PractitionerSchedule {
  id: string;
  doctor: string;
  department: string;
  days: string;
  hours: string;
  room: string;
}

export interface Consultation {
  id: string;
  patientId: string;
  patientName: string;
  doctor: string;
  date: string;
  symptoms: string;
  diagnosis: string;
  prescription: string;
  status: 'Draft' | 'Signed';
}

export interface QuestionnaireResponse {
  id: string;
  patientId: string;
  patientName: string;
  title: string;
  date: string;
  summary: string;
}

export interface Bed {
  id: string;
  ward: 'General Ward' | 'ICU' | 'Private';
  number: string;
  status: 'Vacant' | 'Occupied' | 'Under Cleaning';
  patientId?: string;
  patientName?: string;
  doctor?: string;
  admittedAt?: string;
  expectedDischarge?: string;
  dischargeSummary?: string;
}

export interface VitalRecord {
  id: string;
  patientId: string;
  patientName: string;
  recordedAt: string;
  temperature: string;
  pulse: string;
  bp: string;
  spo2: string;
  weight: string;
  notes: string;
}

export interface MedRound {
  id: string;
  patientName: string;
  medicine: string;
  dose: string;
  scheduledTime: string;
  status: 'Due' | 'Given';
}

export interface NursingTask {
  id: string;
  patientName: string;
  task: string;
  shift: 'Morning' | 'Evening' | 'Night';
  status: 'Pending' | 'Done';
}

export interface ShiftHandover {
  id: string;
  shift: string;
  nurse: string;
  summary: string;
  time: string;
}

export interface IntakeOutput {
  id: string;
  patientName: string;
  intakeMl: number;
  outputMl: number;
  time: string;
}

export interface LabParameter {
  id: string;
  name: string;
  result: string;
  unit: string;
  range: string;
  required: boolean;
}

export interface LabOrder {
  id: string;
  patientId: string;
  patientName: string;
  template: string;
  orderedBy: string;
  date: string;
  sampleCollected: boolean;
  status: 'Pending' | 'Draft' | 'Signed';
  parameters: LabParameter[];
}

export interface EmergencyCase {
  id: string;
  patientName: string;
  age: number;
  priority: 'Critical' | 'High' | 'Moderate';
  complaint: string;
  assignedDoctor: string;
  arrivedAt: string;
  status: 'Waiting' | 'Under Treatment' | 'Admitted' | 'Discharged';
}

export interface OperationCase {
  id: string;
  patientName: string;
  procedure: string;
  otRoom: string;
  surgeon: string;
  date: string;
  time: string;
  status: 'Scheduled' | 'In Progress' | 'Completed';
}

export interface RehabPlan {
  id: string;
  patientName: string;
  therapyType: string;
  therapist: string;
  completedSessions: number;
  totalSessions: number;
  status: 'Active' | 'Completed';
}

export interface Medicine {
  id: string;
  name: string;
  batch: string;
  expiry: string;
  stock: number;
  reorderLevel: number;
  price: number;
}

export interface InsuranceClaim {
  id: string;
  patientName: string;
  insurer: string;
  policyNo: string;
  amount: number;
  status: 'Submitted' | 'Under Review' | 'Approved' | 'Rejected' | 'Settled';
}

export interface Invoice {
  id: string;
  patientId: string;
  patientName: string;
  date: string;
  description: string;
  total: number;
  paid: number;
  status: 'Unpaid' | 'Partial' | 'Paid';
}

export interface HospitalState {
  patients: Patient[];
  appointments: Appointment[];
  schedules: PractitionerSchedule[];
  consultations: Consultation[];
  questionnaires: QuestionnaireResponse[];
  beds: Bed[];
  vitals: VitalRecord[];
  medRounds: MedRound[];
  nursingTasks: NursingTask[];
  handovers: ShiftHandover[];
  intakeOutput: IntakeOutput[];
  labs: LabOrder[];
  emergencies: EmergencyCase[];
  operations: OperationCase[];
  rehab: RehabPlan[];
  medicines: Medicine[];
  claims: InsuranceClaim[];
  invoices: Invoice[];
  departments: string[];
  practitioners: { id: string; name: string; department: string; fee: number }[];
  serviceUnits: { id: string; name: string; type: string }[];
}
