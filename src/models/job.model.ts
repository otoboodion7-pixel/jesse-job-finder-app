export interface ReviewDetail {
  snippet: string;
  source: string;
}

export interface CompanyReview {
  rating: number;
  reviewCount: number;
  reviews: ReviewDetail[];
}

export interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  type: 'Full-time' | 'Part-time' | 'Contract' | 'Internship';
  salary?: string;
  description: string;
  requirements: string[];
  companyLogoUrl: string;
  category: string;
  latitude: number;
  longitude: number;
  companyReview?: CompanyReview;
  applicationUrl?: string;
  applicationRequirements?: string[];
}
