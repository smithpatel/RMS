import type { LucideIcon } from 'lucide-react';

export type UserRole = 'Super Admin' | 'Admin' | 'Recruiter' | 'Interview Panel' | 'Candidate' | 'HR';
export type NavigationItem = { label: string; icon: LucideIcon };

export type RoleRow = {
  id: string;
  title: string;
  team: string;
  location: string;
  owner: string;
  candidates: string;
  recruiters: string[];
  jobStatus: string;
  stage: string;
  tone: string;
  activity: string;
};
export type CandidateRow = {
  id: string;
  reference: string;
  name: string;
  email: string;
  phone: string;
  status: string;
  role: string;
  stage: string;
  tone: string;
  activity: string;
  time: string;
  overallRating: number | null;
  decision: string | null;
  hasOpenApplications: boolean;
};

export type CandidateQuestion = {
  prompt: string;
  type: 'Descriptive response' | 'Single choice' | 'Video response';
  timer: number | null;
};
