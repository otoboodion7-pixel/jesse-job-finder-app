import { Resume } from './resume.model';

export interface Experience {
  id: string;
  title: string;
  company: string;
  startDate: string; // e.g., '2020-01'
  endDate: string; // e.g., '2022-12' or 'Present'
  description: string;
}

export interface Education {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startDate: string; // e.g., '2016'
  endDate: string; // e.g., '2020'
}

export interface UserProfile {
  fullName: string;
  age: number | null;
  resumes: Resume[];
  email: string;
  profileType: 'Local' | 'International';
  headline?: string;
  skills?: string[];
  experience?: Experience[];
  education?: Education[];
  isTemporary?: boolean;
}
