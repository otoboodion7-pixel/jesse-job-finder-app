import { Job } from './job.model';

export type ApplicationStatusType = 'Applied' | 'Interviewing' | 'Offer' | 'Rejected';

export interface Application extends Job {
  status: ApplicationStatusType;
  appliedDate: string; // ISO string format
  notes?: string;
}