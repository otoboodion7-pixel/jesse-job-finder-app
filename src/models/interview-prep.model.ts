export interface InterviewQuestion {
  question: string;
  suggestion: string;
}

export interface RecommendedVideo {
  title: string;
  query: string;
}

export interface InterviewPrep {
  commonQuestions: InterviewQuestion[];
  generalTips: string[];
  recommendedVideos: RecommendedVideo[];
}