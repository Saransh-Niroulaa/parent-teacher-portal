export type UserRole = 'parent' | 'teacher' | 'admin';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  avatar_color: string;
  subject_specialty?: string | null;
  phone?: string | null;
}

export interface Student {
  id: number;
  name: string;
  roll_number: string;
  class_id: number;
  parent_id: number;
  dob: string;
  house: string;
  class_name: string;
  class_room: string;
  homeroom_teacher_id?: number;
  homeroom_teacher_name?: string;
  homeroom_teacher_email?: string;
  parent_name?: string;
  parent_email?: string;
  parent_phone?: string;
}

export interface SchoolClass {
  id: number;
  name: string;
  room: string;
  homeroom_teacher_id: number | null;
  homeroom_teacher_name?: string | null;
  teaching_subject?: string | null;
  student_count?: number;
}

export interface Grade {
  id: number;
  student_id: number;
  teacher_id: number;
  teacher_name: string;
  subject: string;
  assessment_title: string;
  term: string;
  score: number;
  max_score: number;
  letter_grade: string;
  remark?: string | null;
  graded_at: string;
}

export interface AttendanceRecord {
  id: number;
  student_id: number;
  date: string;
  status: 'Present' | 'Absent' | 'Late' | 'Excused';
  note?: string | null;
  marked_by_name?: string | null;
}

export interface LeaveRequest {
  id: number;
  student_id: number;
  student_name?: string;
  class_name?: string;
  parent_id: number;
  parent_name?: string;
  date_from: string;
  date_to: string;
  reason: string;
  status: 'Pending' | 'Approved' | 'Declined';
  teacher_note?: string | null;
  created_at: string;
}

export interface Assignment {
  id: number;
  class_id: number;
  teacher_id: number;
  teacher_name: string;
  subject: string;
  title: string;
  description: string;
  due_date: string;
  submission_status: 'Pending' | 'Completed';
  submission_updated_at?: string | null;
}

export interface Announcement {
  id: number;
  author_id: number;
  author_name: string;
  author_role: UserRole;
  class_id: number | null;
  class_name?: string | null;
  title: string;
  body: string;
  priority: 'Normal' | 'Important' | 'Urgent';
  created_at: string;
}

export interface Message {
  id: number;
  sender_id: number;
  receiver_id: number;
  student_id?: number | null;
  student_name?: string | null;
  sender_name: string;
  sender_role: UserRole;
  sender_color: string;
  receiver_name: string;
  receiver_role: UserRole;
  receiver_color: string;
  body: string;
  read_at?: string | null;
  created_at: string;
}

export interface ConferenceSlot {
  id: number;
  teacher_id: number;
  teacher_name: string;
  teacher_specialty?: string | null;
  teacher_color?: string;
  date: string;
  start_time: string;
  end_time: string;
  mode: 'In-Person' | 'Video Call';
  location_or_link: string;
  booked_by_parent_id?: number | null;
  parent_name?: string | null;
  student_id?: number | null;
  student_name?: string | null;
  topic?: string | null;
  status: 'Available' | 'Booked' | 'Completed' | 'Cancelled';
  meeting_notes?: string | null;
}

export interface PortalBootstrap {
  user: User;
  students: Student[];
  classes: SchoolClass[];
  teachers: User[];
  parents: User[];
  announcements: Announcement[];
  unreadMessages: number;
}

export interface StudentSummary {
  student: Student;
  stats: {
    avgScore: number | null;
    avgLetter: string;
    attendanceRate: number;
    presentDays: number;
    totalDays: number;
    pendingAssignments: number;
  };
  grades: Grade[];
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  assignments: Assignment[];
}

export interface AdminOverview {
  metrics: {
    totalStudents: number;
    totalTeachers: number;
    totalParents: number;
    totalClasses: number;
    schoolAttendanceRate: number;
    schoolAverageScore: number | null;
    pendingLeaveRequests: number;
    bookedConferences: number;
  };
  classBreakdown: {
    id: number;
    name: string;
    room: string;
    homeroom_teacher_id: number | null;
    homeroom_teacher_name: string | null;
    student_count: number;
    avg_score: number | null;
    attendance_rate: number;
  }[];
  faculty: {
    id: number;
    name: string;
    email: string;
    subject_specialty: string | null;
    phone: string | null;
    assigned_classes: {
      class_id: number;
      class_name: string;
      subject: string;
    }[];
  }[];
  users: {
    id: number;
    name: string;
    email: string;
    role: UserRole;
    subject_specialty: string | null;
    phone: string | null;
    created_at: string;
  }[];
}

