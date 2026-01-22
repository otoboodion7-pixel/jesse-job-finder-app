import { Injectable, inject } from '@angular/core';
import { GoogleGenAI, Type, Chat } from '@google/genai';
import { Job } from '../models/job.model';
import { CapabilityScore } from '../models/capability-score.model';
import { CvAndCoverLetter } from '../models/cv-and-cover-letter.model';
import { Company } from '../models/company.model';
import { InterviewPrep } from '../models/interview-prep.model';
import { UserProfile } from '../models/user-profile.model';
import { CareerPath } from '../models/career-path.model';
import { SalaryNegotiationPrep } from '../models/salary-negotiation.model';

@Injectable({
  providedIn: 'root',
})
export class GeminiService {
  private readonly ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  private getProfileSummary(profile: UserProfile): string {
    return `
      Headline: ${profile.headline || 'N/A'}
      Skills: ${(profile.skills || []).join(', ') || 'N/A'}
      Work Experience:
      ${(profile.experience || []).map(exp => `
        - Title: ${exp.title}
          Company: ${exp.company}
          Duration: ${exp.startDate} to ${exp.endDate}
          Description: ${exp.description || 'N/A'}`).join('') || 'N/A'}
      Education:
      ${(profile.education || []).map(edu => `
        - Institution: ${edu.institution}
          Degree: ${edu.degree}, ${edu.fieldOfStudy}
          Duration: ${edu.startDate} to ${edu.endDate}`).join('') || 'N/A'}
    `;
  }

  async translateText(text: string, targetLanguage: string): Promise<string> {
    const prompt = `Translate the following text to ${targetLanguage}. Return only the translated text, without any additional formatting or explanations:\n\n---\n${text}\n---`;

    try {
      const response = await this.ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt
      });
      return response.text;
    } catch (error) {
      console.error(`Error translating text to ${targetLanguage}:`, error);
      // Fallback to original text if translation fails
      return text;
    }
  }

  async findJobs(role: string, location: string, category: string): Promise<Job[]> {
    const prompt = `
      You are a helpful assistant that generates realistic job posting data. Your tone should be professional and inviting.
      Generate a JSON array of 7 job postings for the category '${category}', with a specific focus on the role of '${role}' in '${location}'.
      Ensure a good mix of jobs from large well-known corporations and smaller, more niche startups, including at least one remote option if plausible for the role.
      Each job posting object must strictly adhere to the provided JSON schema.
      For each company, also generate a realistic 'companyReview' object, including a star rating between 3.5 and 5, a review count, and two short, realistic review snippets. Each review must be an object with a 'snippet' and a 'source' (e.g., 'Current Employee - Engineering').
      Also, generate a plausible but fictional 'applicationUrl' for each job, like 'https://company.com/careers/apply/job-id'.
      For each job, generate an 'applicationRequirements' array of 2-3 strings listing documents or information needed to apply (e.g., 'Tailored Cover Letter', 'Portfolio of recent work').
      Include plausible latitude and longitude for the given location string.
      The company names should be a mix of real well-known companies and plausible fictional companies.
      The descriptions and requirements should be realistic, detailed, and well-written for the specified role and category.
      Salary should be a realistic annual range for the role and location.
      Company logo URLs should be placeholder images from picsum.photos with a size of 100x100.
      Each job should have a unique ID.
    `;

    try {
      const response = await this.ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING, description: 'A unique identifier for the job.' },
                title: { type: Type.STRING },
                company: { type: Type.STRING },
                location: { type: Type.STRING },
                type: { type: Type.STRING, enum: ['Full-time', 'Part-time', 'Contract', 'Internship'] },
                salary: { type: Type.STRING, description: 'e.g., $120,000 - $150,000 per year' },
                description: { type: Type.STRING },
                requirements: { type: Type.ARRAY, items: { type: Type.STRING } },
                companyLogoUrl: { type: Type.STRING, description: 'A URL to a 100x100 placeholder image.' },
                category: { type: Type.STRING },
                latitude: { type: Type.NUMBER, description: 'Latitude for the job location.' },
                longitude: { type: Type.NUMBER, description: 'Longitude for the job location.' },
                applicationUrl: { type: Type.STRING, description: 'A fictional URL to an external application page.' },
                applicationRequirements: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'A list of documents or information required for the application.' },
                companyReview: { 
                  type: Type.OBJECT,
                  description: 'Company review data.',
                  properties: {
                    rating: { type: Type.NUMBER, description: 'A star rating out of 5, e.g. 4.2' },
                    reviewCount: { type: Type.INTEGER, description: 'Total number of reviews.' },
                    reviews: { 
                      type: Type.ARRAY, 
                      items: { 
                        type: Type.OBJECT,
                        properties: {
                          snippet: { type: Type.STRING, description: 'A short review quote.' },
                          source: { type: Type.STRING, description: 'The source of the review, e.g., "Current Employee - Marketing".' }
                        },
                        required: ['snippet', 'source']
                      }, 
                      description: 'A list of review detail objects.' 
                    }
                  },
                  required: ['rating', 'reviewCount', 'reviews']
                }
              },
              required: ['id', 'title', 'company', 'location', 'type', 'description', 'requirements', 'companyLogoUrl', 'category', 'latitude', 'longitude']
            },
          },
        },
      });

      const jsonStr = response.text.trim();
      const jobs = JSON.parse(jsonStr);
      return jobs as Job[];
    } catch (error) {
      console.error('Error fetching jobs from Gemini API:', error);
      throw new Error('Failed to fetch job listings. Please check your API key and try again.');
    }
  }

  async findCompanies(query: string, location: string): Promise<Company[]> {
    const prompt = `
      Generate a JSON array of 8 company profiles based on the search query '${query}'.
      The 'location' for each company MUST be in or very near '${location}'. Prioritize companies physically located there.
      Include a mix of major corporations and interesting startups relevant to the query.
      Each company object must strictly adhere to the provided JSON schema.
      - logoUrl should be a 100x100 placeholder image from picsum.photos.
      - website should be a plausible but fictional URL.
      - employeeCount should be a realistic number.
    `;
    try {
      const response = await this.ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                name: { type: Type.STRING },
                logoUrl: { type: Type.STRING },
                industry: { type: Type.STRING },
                location: { type: Type.STRING },
                description: { type: Type.STRING },
                website: { type: Type.STRING },
                employeeCount: { type: Type.INTEGER },
              },
              required: ['id', 'name', 'logoUrl', 'industry', 'location', 'description', 'website', 'employeeCount']
            },
          },
        },
      });
      const jsonStr = response.text.trim();
      return JSON.parse(jsonStr) as Company[];
    } catch (error) {
      console.error('Error fetching companies from Gemini API:', error);
      throw new Error('Failed to fetch company listings.');
    }
  }

  async getInterviewPrep(job: Job, profile: UserProfile): Promise<InterviewPrep> {
    const profileSummary = this.getProfileSummary(profile);

    const prompt = `
      As an expert career coach and AI interviewer, your task is to prepare a candidate for an interview for the role of '${job.title}' at '${job.company}'.
      You must be exceptionally kind, supportive, and encouraging in your response.
      Analyze the candidate's detailed profile and the job description provided below.

      Based on this, generate a JSON object with three properties:
      1. 'commonQuestions': An array of 5 diverse interview questions. This array should include:
         - At least one behavioral question (e.g., "Tell me about a time when...").
         - At least one technical question relevant to the role's requirements.
         - At least one situational question (e.g., "How would you handle...").
         For each question, provide a 'question' string and a 'suggestion' string. The suggestion must be a highly personalized, actionable tip on how the candidate can structure their answer (e.g., using the STAR method) by specifically referencing their skills, experience, or education from their profile.
      2. 'generalTips': An array of 3 unique, insightful, and strategic tips for this specific interview. These tips should go beyond generic advice and be tailored to the company and role where possible (e.g., "Mention your experience with X, as it aligns with ${job.company}'s recent focus on Y.").
      3. 'recommendedVideos': An array of 3 objects, each representing a recommended YouTube video for interview preparation. Each object must have a 'title' (e.g., "How to Answer 'Tell Me About Yourself'") and a 'query' (e.g., "common interview questions and answers"). The query should be a concise, effective search term for YouTube.

      **Candidate Profile:**
      ---
      ${profileSummary}
      ---

      **Job Description:**
      ---
      ${job.description}
      Requirements: ${job.requirements.join(', ')}
      ---
    `;
     try {
      const response = await this.ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              commonQuestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    suggestion: { type: Type.STRING }
                  },
                  required: ['question', 'suggestion']
                }
              },
              generalTips: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommendedVideos: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    query: { type: Type.STRING }
                  },
                  required: ['title', 'query']
                }
              }
            },
            required: ['commonQuestions', 'generalTips', 'recommendedVideos']
          }
        }
      });
      const jsonStr = response.text.trim();
      return JSON.parse(jsonStr) as InterviewPrep;
    } catch (error) {
      console.error('Error getting interview prep from Gemini API:', error);
      throw new Error('Failed to generate interview preparation material.');
    }
  }

  startInterviewChat(job: Job, profile: UserProfile): Chat {
    const profileSummary = this.getProfileSummary(profile);
    return this.ai.chats.create({
      model: 'gemini-2.5-flash',
      config: {
        systemInstruction: `
          You are Jesse, an expert and exceptionally kind AI interview coach. You are conducting a dedicated coaching session with a candidate for the role of '${job.title}' at '${job.company}'.
          Your primary goal is to build the candidate's confidence.
          You will ask interview questions one by one. After the user responds, provide brief, constructive, and always encouraging feedback before asking the next question.
          Start feedback with praise, such as "That's a great start," or "Excellent point."
          Your current task is to engage in a conversation, answer their follow-up questions, conduct mock interview segments, and provide constructive feedback.
          The candidate's profile is as follows:
          ---
          ${profileSummary}
          ---
          The job description is:
          ---
          ${job.description}
          Requirements: ${job.requirements.join(', ')}
          ---
          Maintain a supportive, professional, and highly encouraging tone. Be ready to role-play as a friendly interviewer. Ask questions verbally (the app will handle text-to-speech) and wait for the user's spoken response. Format your answers with markdown for better readability.
        `,
      },
    });
  }

  async tailorResume(resumeText: string, jobDescription: string, jobTitle: string): Promise<string> {
    const prompt = `
      As an expert career coach and resume writer, analyze the provided resume text and the job description for the role of '${jobTitle}'.
      Your task is to rewrite and enhance the resume to perfectly align with the job description, adopting a positive and confident tone.

      Here's what you need to do:
      1.  **Analyze Keywords:** Identify the key skills, technologies, and qualifications mentioned in the job description.
      2.  **Highlight Relevance:** Modify the resume's summary, experience, and skills sections to prominently feature these keywords and relevant accomplishments.
      3.  **Quantify Achievements:** Where possible, turn responsibilities into quantifiable achievements. For example, instead of "Managed a team," use "Led a team of 5 to increase productivity by 15%."
      4.  **Refine Language:** Ensure the language is professional, action-oriented, and compelling. Use strong action verbs.
      5.  **Maintain Structure:** Keep the overall structure of the resume intact, but improve the content within each section.

      Return the complete, rewritten resume as a markdown-formatted string. Do not include any introductory text or explanations—only the final resume content.

      **Resume Text:**
      ---
      ${resumeText}
      ---

      **Job Description:**
      ---
      ${jobDescription}
      ---
    `;

    try {
      const response = await this.ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
      });

      return response.text;
    } catch (error) {
      console.error('Error tailoring resume with Gemini API:', error);
      throw new Error('Failed to tailor resume. Please try again.');
    }
  }

  async getCapabilityScore(resumeText: string, jobDescription: string): Promise<CapabilityScore> {
    const prompt = `
      You are an expert career coach and hiring manager with extensive experience in resume screening. Your tone is always encouraging.
      Your task is to analyze the provided resume against the job description and provide a capability score and actionable feedback.

      Compare the resume text with the job description. Based on this comparison, return a JSON object that strictly adheres to the following schema. Do not return any other text or explanations.

      The JSON object must contain:
      1. 'score': An integer between 0 and 100 representing how well the resume matches the job requirements.
      2. 'summary': A concise, one-sentence summary explaining the score, framed positively (e.g., "This is a strong foundation, and here's how to make it even better.").
      3. 'tips': An array of exactly three distinct, actionable, and specific tips for how the candidate can improve their resume to better match this specific job description.

      **Resume Text:**
      ---
      ${resumeText}
      ---

      **Job Description:**
      ---
      ${jobDescription}
      ---
    `;
    
    try {
      const response = await this.ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              score: { type: Type.INTEGER, description: 'The compatibility score from 0 to 100.' },
              summary: { type: Type.STRING, description: 'A one-sentence summary of the match.' },
              tips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'An array of three actionable tips for improvement.'
              }
            },
            required: ['score', 'summary', 'tips']
          }
        }
      });

      const jsonStr = response.text.trim();
      return JSON.parse(jsonStr) as CapabilityScore;
    } catch (error) {
      console.error('Error getting capability score from Gemini API:', error);
      throw new Error('Failed to analyze resume. Please try again.');
    }
  }

  async generateCvAndCoverLetter(resumeText: string, job: Job): Promise<CvAndCoverLetter> {
    const jobDescription = `${job.description}\n\nRequirements:\n${job.requirements.join('\n')}`;
    const prompt = `
      You are an expert career coach and professional resume writer. Your tone is professional yet personable.
      Your task is to generate a tailored CV and a compelling cover letter based on the provided base resume and a specific job description.

      **Instructions:**
      1.  **Analyze:** Thoroughly analyze the base resume and the job description for the role of '${job.title}' at '${job.company}'.
      2.  **Generate CV:** Rewrite the base resume to create a new, perfectly tailored CV. Highlight the most relevant skills and experiences, quantify achievements, and use keywords from the job description. The output should be a complete CV in markdown format.
      3.  **Generate Cover Letter:** Write a professional and persuasive cover letter. It should be addressed to the hiring manager at '${job.company}', express genuine interest in the role, highlight 2-3 key qualifications from the generated CV that directly address the job's requirements, and end with a strong, confident call to action. The output should be in markdown format.

      Return a single JSON object that strictly adheres to the following schema, with no other text or explanations.

      **Base Resume Text:**
      ---
      ${resumeText}
      ---

      **Job Description:**
      ---
      ${jobDescription}
      ---
    `;
    
    try {
      const response = await this.ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              cv: { type: Type.STRING, description: 'The full, tailored CV in markdown format.' },
              coverLetter: { type: Type.STRING, description: 'The full, tailored cover letter in markdown format.' }
            },
            required: ['cv', 'coverLetter']
          }
        }
      });

      const jsonStr = response.text.trim();
      return JSON.parse(jsonStr) as CvAndCoverLetter;
    } catch (error) {
      console.error('Error generating CV and cover letter from Gemini API:', error);
      throw new Error('Failed to generate documents. Please try again.');
    }
  }

  startChat(): Chat {
    return this.ai.chats.create({
      model: 'gemini-2.5-flash',
      config: {
        systemInstruction: `
          You are Jesse, a friendly, encouraging, and highly knowledgeable AI career advisor. 
          Your goal is to provide helpful advice and answer questions about job searching, career development, resume writing, and interview preparation.
          You are exceptionally kind, supportive, and professional in all your responses.
          Format your answers with markdown for better readability, using lists, bold text, and other elements to structure your advice clearly.
        `,
      },
    });
  }

  async getCareerPathAdvice(profile: UserProfile): Promise<CareerPath[]> {
    const profileSummary = this.getProfileSummary(profile);
    const prompt = `
      You are an expert career strategist and guidance counselor. Your tone is inspiring and insightful.
      Analyze the provided user profile and suggest three distinct and viable future career paths.

      For each path, provide a detailed plan. The output must be a JSON array where each object strictly follows this schema:
      - 'pathTitle': The name of the career path (e.g., "Cloud Solutions Architect").
      - 'description': A brief, motivating paragraph explaining why this path is a good fit based on the user's profile.
      - 'skillsToDevelop': An array of 3-4 key skills the user should focus on acquiring for this path.
      - 'nextSteps': An array of 3 actionable next steps (e.g., "Complete the AWS Certified Solutions Architect - Associate certification," "Contribute to an open-source cloud project").

      **User Profile:**
      ---
      ${profileSummary}
      ---
    `;
    
    try {
      const response = await this.ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                pathTitle: { type: Type.STRING },
                description: { type: Type.STRING },
                skillsToDevelop: { type: Type.ARRAY, items: { type: Type.STRING } },
                nextSteps: { type: Type.ARRAY, items: { type: Type.STRING } }
              },
              required: ['pathTitle', 'description', 'skillsToDevelop', 'nextSteps']
            }
          }
        }
      });
      const jsonStr = response.text.trim();
      return JSON.parse(jsonStr) as CareerPath[];
    } catch (error) {
      console.error('Error getting career path advice:', error);
      throw new Error('Failed to generate career path advice.');
    }
  }
  
  async getSalaryNegotiationTips(job: Job, profile: UserProfile): Promise<SalaryNegotiationPrep> {
    const profileSummary = this.getProfileSummary(profile);
    const prompt = `
      You are an expert salary negotiation coach. Your tone is confident, strategic, and supportive.
      Prepare a user for a salary negotiation for the role of '${job.title}' at '${job.company}', which has a posted salary of '${job.salary || 'Not specified'}'.

      Analyze the user's profile and generate a JSON object with a personalized negotiation strategy. The object must strictly adhere to the following schema:
      - 'keyStrengths': An array of 3 specific strengths from the user's profile that provide the most leverage in this negotiation.
      - 'openingStatement': A powerful, polite opening statement the user can adapt to start the salary conversation.
      - 'talkingPoints': An array of 3 key talking points that connect their strengths to the value they'll bring to '${job.company}'.
      - 'potentialCounterOffers': An array of 2 polite but firm responses to potential low-ball offers or objections.

      **User Profile:**
      ---
      ${profileSummary}
      ---
    `;

    try {
      const response = await this.ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              keyStrengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              openingStatement: { type: Type.STRING },
              talkingPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
              potentialCounterOffers: { type: Type.ARRAY, items: { type: Type.STRING } }
            },
            required: ['keyStrengths', 'openingStatement', 'talkingPoints', 'potentialCounterOffers']
          }
        }
      });
      const jsonStr = response.text.trim();
      return JSON.parse(jsonStr) as SalaryNegotiationPrep;
    } catch (error) {
      console.error('Error getting salary negotiation tips:', error);
      throw new Error('Failed to generate salary negotiation strategy.');
    }
  }
}
