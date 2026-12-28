import { BarChart3, BriefcaseBusiness, CalendarDays, CheckCircle2, FilePenLine, Image, LayoutDashboard, ListChecks, Send, ShieldCheck, Users, Video, WalletCards } from 'lucide-react';
import type { CandidateQuestion, CandidateRow, NavigationItem, RoleRow, UserRole } from './types';

export const roleNavigation: Record<UserRole, NavigationItem[]> = {
  'Super Admin': [{ label: 'Overview', icon: LayoutDashboard }, { label: 'Company access', icon: ShieldCheck }, { label: 'User management', icon: Users }],
  Admin: [{ label: 'Overview', icon: LayoutDashboard }, { label: 'Company branding', icon: Image }, { label: 'User management', icon: Users }, { label: 'Question sets', icon: ListChecks }, { label: 'Open roles', icon: BriefcaseBusiness }, { label: 'Candidates', icon: Users }, { label: 'Interview links', icon: Send }, { label: 'My interviews', icon: CalendarDays }, { label: 'Evaluations', icon: FilePenLine }, { label: 'Candidate results', icon: CheckCircle2 }, { label: 'Offers', icon: WalletCards }, { label: 'Reports', icon: BarChart3 }],
  Recruiter: [{ label: 'Overview', icon: LayoutDashboard }, { label: 'Open roles', icon: BriefcaseBusiness }, { label: 'Candidates', icon: Users }, { label: 'Interview links', icon: Send }, { label: 'Reports', icon: BarChart3 }],
  'Interview Panel': [{ label: 'My interviews', icon: CalendarDays }, { label: 'Question sets', icon: ListChecks }, { label: 'Evaluations', icon: FilePenLine }],
  Candidate: [{ label: 'My interview', icon: Video }, { label: 'My profile', icon: Users }],
  HR: [{ label: 'Overview', icon: LayoutDashboard }, { label: 'Candidate results', icon: CheckCircle2 }, { label: 'Offers', icon: WalletCards }, { label: 'Reports', icon: BarChart3 }],
};

export const roles = [
  { title: 'Senior Product Designer', team: 'Product', candidates: 38, stage: 'Final review', tone: 'green' },
  { title: 'Platform Engineer', team: 'Engineering', candidates: 21, stage: 'Interviewing', tone: 'blue' },
  { title: 'Customer Success Lead', team: 'Go-to-market', candidates: 16, stage: 'Sourcing', tone: 'amber' },
];

export const roleRows: RoleRow[] = [
  { id: 'demo-product-designer', title: 'Senior Product Designer', team: 'Product', location: 'Hybrid · New York', owner: 'Maya Chen', candidates: '38', recruiters: ['Maya Chen'], jobStatus: 'OPEN', stage: 'Final review', tone: 'green', activity: 'Today' },
  { id: 'demo-platform-engineer', title: 'Platform Engineer', team: 'Engineering', location: 'Remote · United States', owner: 'Andre Lewis', candidates: '21', recruiters: ['Andre Lewis'], jobStatus: 'OPEN', stage: 'Interviewing', tone: 'blue', activity: 'Yesterday' },
  { id: 'demo-customer-success', title: 'Customer Success Lead', team: 'Go-to-market', location: 'On-site · London', owner: 'Nia Okafor', candidates: '16', recruiters: ['Nia Okafor'], jobStatus: 'OPEN', stage: 'Sourcing', tone: 'amber', activity: 'Oct 8' },
  { id: 'demo-privacy-counsel', title: 'Data Privacy Counsel', team: 'Legal', location: 'Hybrid · Dublin', owner: 'Jordan Patel', candidates: '9', recruiters: ['Jordan Patel'], jobStatus: 'OPEN', stage: 'Screening', tone: 'plum', activity: 'Oct 7' },
];

export const candidateRows: CandidateRow[] = [
  { id: 'demo-maya', reference: 'CAN-DEMO-001', name: 'Maya Chen', email: 'maya@example.com', phone: '+1 555 010 1001', status: 'FINAL_REVIEW', role: 'Senior Product Designer', stage: 'Final review', tone: 'green', activity: 'Portfolio review completed', time: '12 min ago', overallRating: null, decision: null, hasOpenApplications: false },
  { id: 'demo-andre', reference: 'CAN-DEMO-002', name: 'Andre Lewis', email: 'andre@example.com', phone: '+1 555 010 1002', status: 'INTERVIEWING', role: 'Platform Engineer', stage: 'Interviewing', tone: 'blue', activity: 'Technical interview tomorrow', time: '48 min ago', overallRating: null, decision: null, hasOpenApplications: false },
  { id: 'demo-nia', reference: 'CAN-DEMO-003', name: 'Nia Okafor', email: 'nia@example.com', phone: '+1 555 010 1003', status: 'SOURCED', role: 'Customer Success Lead', stage: 'Sourcing', tone: 'amber', activity: 'Application received', time: '2 hr ago', overallRating: null, decision: null, hasOpenApplications: false },
  { id: 'demo-sam', reference: 'CAN-DEMO-004', name: 'Sam Rivera', email: 'sam@example.com', phone: '+1 555 010 1004', status: 'SCREENING', role: 'Data Privacy Counsel', stage: 'Screening', tone: 'plum', activity: 'Awaiting recruiter review', time: 'Yesterday', overallRating: null, decision: null, hasOpenApplications: false },
];

export const candidateQuestions: CandidateQuestion[] = [
  { prompt: 'What interests you about building reliable platform systems?', type: 'Descriptive response', timer: null },
  { prompt: 'Tell us about a tradeoff you made while improving system reliability.', type: 'Descriptive response', timer: 10 },
  { prompt: 'Which approach best supports a safe database migration?', type: 'Single choice', timer: 120 },
  { prompt: 'Record a two-minute explanation of how you would debug a production alert.', type: 'Video response', timer: 120 },
];

export const assignableRoles: UserRole[] = ['Admin', 'Candidate', 'Recruiter', 'Interview Panel'];
