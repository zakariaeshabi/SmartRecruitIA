export interface User {
  id: number;
  fullName: string;
  email: string;
  role: "ADMIN" | "RECRUITER" | "CANDIDATE";
  firstName?: string;
  lastName?: string;
  phone?: string;
  jobTitle?: string;
  company?: string;
  location?: string;
  avatar?: string;
  skills?: string;
  education?: string;
  experience?: string;
  bio?: string;
  theme: "light" | "dark" | "system";
  notificationsEnabled: boolean;
  compactView: boolean;
}

export interface JobOffer {
  id: number;
  title: string;
  description: string;
  requiredSkills: string;
  location: string;
  status: string;
  createdAt: string;
}

export interface Candidate {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  status: string;
}

export interface Resume {
  id: number;
  candidateId: number;
  fileName: string;
  textLength: number;
  preview: string;
}
