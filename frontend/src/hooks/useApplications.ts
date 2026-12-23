import { useRemote } from "./useRemote";

export interface Application {
  id: number;
  offerId: number;
  candidateId: number;
  offer: string;
  candidate: string;
  email: string;
  status: string;
  source: string;
  coverLetter: string;
  createdAt: string;
  score?: number;
}

export function useApplications() {
  return useRemote<Application[]>("/api/applications", true);
}

export type ApplicationFeed = ReturnType<typeof useApplications>;
