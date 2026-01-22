import { Component, ChangeDetectionStrategy, signal, inject, OnInit, computed, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl, SafeHtml } from '@angular/platform-browser';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { GeminiService } from '../services/gemini.service';
import { Job } from '../models/job.model';
import { UserProfile, Experience, Education } from '../models/user-profile.model';
import { Resume } from '../models/resume.model';
import { CapabilityScore } from '../models/capability-score.model';
import { CvAndCoverLetter } from '../models/cv-and-cover-letter.model';
import { ChatMessage } from '../models/chat-message.model';
import { Chat } from '@google/genai';
import { Language } from '../models/language.model';
import { Application, ApplicationStatusType } from '../models/application.model';
import { Company } from '../models/company.model';
import { InterviewPrep } from '../models/interview-prep.model';
import { CareerPath } from '../models/career-path.model';
import { SalaryNegotiationPrep } from '../models/salary-negotiation.model';

declare var marked: { parse(markdown: string): string; };

type MainView = 'jobs' | 'companies';
type SetupStep = 'name' | 'age' | 'resume' | 'signIn';
type ViewMode = 'all' | 'saved' | 'applied';
type JobTypeFilter = 'All' | 'Full-time' | 'Part-time' | 'Contract' | 'Internship';
type ApplicationStatus = 'idle' | 'submitting' | 'success';
type InterviewPrepTab = 'analysis' | 'chat';
type AiHubTool = 'chat' | 'careerPath' | 'negotiation';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule]
})
export class AppComponent implements OnInit {
  private geminiService = inject(GeminiService);
  private sanitizer = inject(DomSanitizer);
  private http = inject(HttpClient);

  // --- State Signals ---

  // Main View
  mainView = signal<MainView>('jobs');

  // Profile and Setup
  isInitialSetup = signal(true);
  userProfile = signal<UserProfile | null>(null);
  isProfileDropdownOpen = signal(false);
  isProfileModalOpen = signal(false);
  isConfirmingLogout = signal(false);
  setupStep = signal<SetupStep>('name');
  signInName = signal('');
  initialSetupData = signal({
    fullName: '',
    age: null as number | null,
    resumeFile: null as { file: File, name: string} | null
  });

  // Settings Modal
  isSettingsModalOpen = signal(false);
  isConfirmingSave = signal(false);
  settingsTab = signal<'profile' | 'experience' | 'education' | 'skills' | 'resumes'>('profile');
  settingsFormData: { fullName: string; age: number | null; email: string; headline: string; profileType: 'Local' | 'International' } = { fullName: '', age: null, email: '', headline: '', profileType: 'Local' };
  settingsSkills = signal<string[]>([]);
  newSkill = signal('');
  settingsExperience = signal<Experience[]>([]);
  settingsEducation = signal<Education[]>([]);
  settingsResumes = signal<Resume[]>([]);
  isConfirmingResumeUpload = signal(false);
  pendingResumeFile = signal<File | null>(null);
  
  // Employer Modal
  isEmployersModalOpen = signal(false);
  employerJobPost = signal({ title: '', company: '', location: '', description: '' });

  // Job Search & Management
  isSubscribedToAlerts = signal(false);
  alertCriteria = signal<{ role: string, location: string, category: string } | null>(null);
  notification = signal<{ type: 'success' | 'error', message: string } | null>(null);
  priorityAlertMessage = signal<string | null>(null);
  searchRole = signal('Angular Developer');
  searchLocation = signal('London, UK');
  searchCategory = signal('Software Engineering');
  jobs = signal<Job[]>([]);
  savedJobs = signal<Job[]>([]);
  appliedJobs = signal<Application[]>([]);
  selectedJob = signal<Job | null>(null);
  isLoading = signal(false);
  isFetchingLocation = signal(false);
  error = signal<string | null>(null);
  viewMode = signal<ViewMode>('all');
  jobTypes: JobTypeFilter[] = ['All', 'Full-time', 'Part-time', 'Contract', 'Internship'];
  selectedJobType = signal<JobTypeFilter>('All');

  // Company Search
  companySearchQuery = signal('Tech');
  companySearchLocation = signal('Global');
  companies = signal<Company[]>([]);
  isCompanyLoading = signal(false);

  // Application Modal
  isApplying = signal(false);
  applicationJob = signal<Job | null>(null);
  applicationStatus = signal<ApplicationStatus>('idle');
  applicationResumeFile = signal<File | null>(null);
  applicationStatuses: ApplicationStatusType[] = ['Applied', 'Interviewing', 'Offer', 'Rejected'];

  // AI Feature Modals
  isAiTailoringModalOpen = signal(false);
  isAiTailoringLoading = signal(false);
  aiTailoringError = signal<string|null>(null);
  originalResumeForTailoring = signal<SafeHtml | null>(null);
  aiTailoredResumeContent = signal<SafeHtml | null>(null);
  showTailoredResumeCopiedMessage = signal(false);
  isCapabilityScoreModalOpen = signal(false);
  isCapabilityScoreLoading = signal(false);
  capabilityScoreData = signal<CapabilityScore | null>(null);
  capabilityScoreError = signal<string | null>(null);
  isShareModalOpen = signal(false);
  shareableJobContent = signal('');
  showShareCopiedMessage = signal(false);
  isCvGeneratorModalOpen = signal(false);
  isCvGeneratorLoading = signal(false);
  cvGeneratorError = signal<string | null>(null);
  generatedCvAndCoverLetter = signal<CvAndCoverLetter | null>(null);
  cvGeneratorActiveTab = signal<'cv' | 'coverLetter'>('cv');
  showGeneratedCopiedMessage = signal(false);
  
  // AI Hub
  isAiHubOpen = signal(false);
  aiHubActiveTool = signal<AiHubTool>('chat');
  chatSession = signal<Chat | null>(null);
  chatMessages = signal<ChatMessage[]>([]);
  isAiHubLoading = signal(false);
  currentUserMessage = signal('');
  isCareerPathLoading = signal(false);
  careerPathData = signal<CareerPath[] | null>(null);
  careerPathError = signal<string | null>(null);
  isNegotiationLoading = signal(false);
  negotiationData = signal<SalaryNegotiationPrep | null>(null);
  negotiationError = signal<string | null>(null);

  // AI Interview Coach Modal
  isInterviewPrepModalOpen = signal(false);
  isInterviewPrepLoading = signal(false);
  interviewPrepData = signal<InterviewPrep | null>(null);
  interviewPrepCapabilityScore = signal<CapabilityScore | null>(null);
  interviewPrepError = signal<string | null>(null);
  interviewPrepTab = signal<InterviewPrepTab>('analysis');
  interviewChatSession = signal<Chat | null>(null);
  interviewChatMessages = signal<ChatMessage[]>([]);
  isInterviewChatLoading = signal(false);
  currentInterviewChatMessage = signal('');
  
  // Voice Interaction
  isListening = signal(false);
  private recognition: any;
  
  // Backup & Security Modal
  isBackupModalOpen = signal(false);

  // i18n & Translation
  languages: Language[] = [
    { code: 'en', name: 'English' },
    { code: 'es', name: 'Español' },
    { code: 'fr', name: 'Français' },
    { code: 'de', name: 'Deutsch' },
    { code: 'ja', name: '日本語' },
  ];
  selectedLanguage = signal<Language>(this.languages[0]);
  isTranslatingJob = signal(false);
  translatedJob = signal<Partial<Job> | null>(null);

  // Rating
  rating = signal(0);
  hoveredRating = signal(0);

  // --- Computed Properties ---
  isTemporaryProfile = computed(() => !!this.userProfile()?.isTemporary);
  defaultResume = computed(() => this.userProfile()?.resumes.find(r => r.isDefault));
  filteredJobs = computed(() => {
    const mode = this.viewMode();
    let sourceJobs: Job[] | Application[] = mode === 'saved' ? this.savedJobs() : mode === 'applied' ? this.appliedJobs() : this.jobs();
    const filter = this.selectedJobType();
    return filter === 'All' ? sourceJobs : sourceJobs.filter(job => job.type === filter);
  });
  safeMapUrl = computed<SafeResourceUrl | null>(() => {
    const job = this.selectedJob();
    if (job?.latitude && job?.longitude) {
      const { latitude, longitude } = job;
      const bbox = `${longitude - 0.01},${latitude - 0.01},${longitude + 0.01},${latitude + 0.01}`;
      const url = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${latitude},${longitude}`;
      return this.sanitizer.bypassSecurityTrustResourceUrl(url);
    }
    return null;
  });
  capabilityScoreDonutOffset = computed(() => {
    const scoreData = this.capabilityScoreData();
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    if (!scoreData) return circumference;
    return circumference - (scoreData.score / 100) * circumference;
  });
  interviewPrepCapabilityScoreDonutOffset = computed(() => {
    const scoreData = this.interviewPrepCapabilityScore();
    const radius = 54; // Corresponds to r="54" in SVG
    const circumference = 2 * Math.PI * radius;
    if (!scoreData) return circumference;
    return circumference - (scoreData.score / 100) * circumference;
  });
  chatMessagesHtml = computed(() => {
    return this.chatMessages().map(msg => ({ ...msg, html: this.sanitizer.bypassSecurityTrustHtml(marked.parse(msg.text)) }));
  });
  interviewChatMessagesHtml = computed(() => {
    return this.interviewChatMessages().map(msg => ({ ...msg, html: this.sanitizer.bypassSecurityTrustHtml(marked.parse(msg.text)) }));
  });
  isSubscribedToCurrentSearch = computed(() => {
    if (!this.isSubscribedToAlerts() || !this.alertCriteria()) {
        return false;
    }
    const criteria = this.alertCriteria();
    return criteria?.role === this.searchRole() &&
           criteria?.location === this.searchLocation() &&
           criteria?.category === this.searchCategory();
  });
  
  selectedJobApplication = computed(() => {
    const job = this.selectedJob();
    if (!job) return null;
    return this.appliedJobs().find(app => app.id === job.id) || null;
  });

  constructor() {
    this.initializeSpeechRecognition();

    effect(() => {
      localStorage.setItem('jesse-saved-jobs', JSON.stringify(this.savedJobs()));
    });

    effect(() => {
      localStorage.setItem('jesse-applied-jobs', JSON.stringify(this.appliedJobs()));
    });
    
    effect(() => {
      localStorage.setItem('jesse-selected-language', this.selectedLanguage().code);
    });

    effect(() => {
      this.interviewChatMessages(); // Depend on messages
      setTimeout(() => {
        const container = document.querySelector('.interview-chat-container');
        if (container) {
          container.scrollTop = container.scrollHeight;
        }
      }, 0);
    });
  }

  // --- Lifecycle Hooks ---
  ngOnInit() {
    this.loadStateFromStorage();
  }

  // --- Data Persistence ---
  private async saveProfileToStorage(): Promise<void> {
    const profile = this.userProfile();
    if (!profile) {
      localStorage.removeItem('jesse-user-profile');
      return;
    }

    try {
      const processedResumes = await Promise.all(
        profile.resumes.map(async resume => ({
          id: resume.id,
          fileName: resume.file.name,
          fileType: resume.file.type,
          isDefault: resume.isDefault,
          data: await this.convertFileToBase64(resume.file)
        }))
      );
      
      const profileToSave = {
        fullName: profile.fullName,
        age: profile.age,
        email: profile.email,
        headline: profile.headline,
        profileType: profile.profileType,
        skills: profile.skills,
        experience: profile.experience,
        education: profile.education,
        isTemporary: profile.isTemporary,
        resumes: processedResumes
      };

      localStorage.setItem('jesse-user-profile', JSON.stringify(profileToSave));
    } catch (error) {
      console.error('Failed to save profile to local storage:', error);
      this.showNotification('error', 'Could not save profile changes.');
    }
  }

  private async loadStateFromStorage(): Promise<void> {
    const langCode = localStorage.getItem('jesse-selected-language') || 'en';
    this.selectedLanguage.set(this.languages.find(l => l.code === langCode) || this.languages[0]);
    
    const profileJson = localStorage.getItem('jesse-user-profile');
    if (profileJson) {
      try {
        const storedProfile = JSON.parse(profileJson);

        const resumes: Resume[] = await Promise.all(
          (storedProfile.resumes || []).map(async (r: any) => {
            const file = await this.base64ToFile(r.data, r.fileName, r.fileType);
            return { id: r.id, file, isDefault: r.isDefault };
          })
        );
        
        const restoredProfile: UserProfile = { ...storedProfile, profileType: storedProfile.profileType || 'Local', resumes };
        this.userProfile.set(restoredProfile);

        const savedJobsJson = localStorage.getItem('jesse-saved-jobs');
        if (savedJobsJson) this.savedJobs.set(JSON.parse(savedJobsJson));

        const appliedJobsJson = localStorage.getItem('jesse-applied-jobs');
        if (appliedJobsJson) this.appliedJobs.set(JSON.parse(appliedJobsJson));

        this.isInitialSetup.set(false);
        this.handleSearch();
      } catch (error) {
        console.error("Failed to load profile from storage, clearing it.", error);
        localStorage.removeItem('jesse-user-profile');
        this.isInitialSetup.set(true);
      }
    } else {
      this.isInitialSetup.set(true);
    }
  }

  private showNotification(type: 'success' | 'error', message: string, duration: number = 4000) {
    this.notification.set({ type, message });
    setTimeout(() => this.notification.set(null), duration);
  }

  // --- Main View ---
  setMainView(view: MainView): void {
    this.mainView.set(view);
    if (view === 'companies' && this.companies().length === 0) {
      this.handleCompanySearch();
    }
  }

  // --- Initial Setup ---
  onInitialResumeSelected(event: Event): void {
    const file = (event.currentTarget as HTMLInputElement)?.files?.[0];
    if (file) {
      this.initialSetupData.update(data => ({ ...data, resumeFile: { file, name: file.name }}));
    }
  }

  goToNextStep(): void {
    switch (this.setupStep()) {
      case 'name':
        this.setupStep.set('age');
        break;
      case 'age':
        this.setupStep.set('resume');
        break;
    }
  }

  goToPreviousStep(): void {
    switch (this.setupStep()) {
      case 'signIn':
        this.setupStep.set('name');
        break;
      case 'age':
        this.setupStep.set('name');
        break;
      case 'resume':
        this.setupStep.set('age');
        break;
    }
  }

  async handleSignIn(): Promise<void> {
    const fullName = this.signInName().trim();
    if (!fullName) return;

    try {
      const resumeText = await firstValueFrom(this.http.get('/assets/dummy-resume.txt', { responseType: 'text' }));
      const resumeFile = new File([resumeText], 'resume.txt', { type: 'text/plain' });
      
      const newResume: Resume = { id: crypto.randomUUID(), file: resumeFile, isDefault: true };
      const newProfile: UserProfile = {
        fullName,
        email: 'localuser@jesse.app',
        resumes: [newResume],
        age: 25,
        profileType: 'Local',
        headline: 'Enthusiastic professional exploring Jesse',
        skills: ['Teamwork', 'Communication'],
        experience: [],
        education: [],
        isTemporary: true
      };
      this.userProfile.set(newProfile);
      this.saveProfileToStorage();
      this.isInitialSetup.set(false);
      this.handleSearch();
    } catch (error) {
      console.error("Failed to load dummy resume for sign-in:", error);
      this.showNotification('error', 'Could not sign in. Please try the full setup.');
      this.setupStep.set('name');
    }
  }

  completeInitialSetup(): void {
    const { fullName, age, resumeFile } = this.initialSetupData();
    if (fullName && resumeFile) {
      const newResume: Resume = { id: crypto.randomUUID(), file: resumeFile.file, isDefault: true };
      const newProfile: UserProfile = {
        fullName,
        email: 'localuser@jesse.app',
        resumes: [newResume],
        age: age,
        profileType: 'Local',
        headline: 'Enthusiastic professional seeking new opportunities',
        skills: [],
        experience: [],
        education: [],
        isTemporary: false,
      };
      this.userProfile.set(newProfile);
      this.saveProfileToStorage();
      this.isInitialSetup.set(false);
      this.handleSearch();
    }
  }

  toggleProfileDropdown(): void {
    this.isProfileDropdownOpen.update(v => !v);
  }

  openProfileModal(): void {
    this.isProfileModalOpen.set(true);
    this.isProfileDropdownOpen.set(false);
  }
  
  closeProfileModal(): void {
    this.isProfileModalOpen.set(false);
  }

  logOut(): void {
    this.isConfirmingLogout.set(true);
    this.isProfileDropdownOpen.set(false);
  }

  cancelLogout(): void {
    this.isConfirmingLogout.set(false);
  }

  confirmLogout(): void {
    localStorage.removeItem('jesse-user-profile');
    localStorage.removeItem('jesse-saved-jobs');
    localStorage.removeItem('jesse-applied-jobs');
    localStorage.removeItem('jesse-selected-language');
    window.location.reload();
  }

  // --- Employer Modal ---
  openEmployersModal(): void {
    this.isEmployersModalOpen.set(true);
  }

  closeEmployersModal(): void {
    this.isEmployersModalOpen.set(false);
  }

  handleEmployerJobPost(): void {
    const post = this.employerJobPost();
    this.searchRole.set(post.title || 'Software Developer');
    this.searchLocation.set(post.location || 'Remote');
    this.searchCategory.set(post.description || 'Technology');
    
    this.closeEmployersModal();
    this.setMainView('jobs');
    this.handleSearch();
    
    this.priorityAlertMessage.set(`A company just posted a new role for a ${post.title}. We've found similar opportunities for you.`);
    setTimeout(() => this.priorityAlertMessage.set(null), 6000);

    this.employerJobPost.set({ title: '', company: '', location: '', description: '' });
  }


  // --- Settings Modal ---
  openSettingsModal(): void {
    const currentProfile = this.userProfile();
    if (currentProfile) {
      this.settingsFormData = {
        fullName: currentProfile.fullName,
        age: currentProfile.age,
        email: currentProfile.email,
        headline: currentProfile.headline || '',
        profileType: currentProfile.profileType || 'Local'
      };
      this.settingsSkills.set([...(currentProfile.skills || [])]);
      this.settingsExperience.set([...(currentProfile.experience || [])]);
      this.settingsEducation.set([...(currentProfile.education || [])]);
      this.settingsResumes.set([...currentProfile.resumes]);
      this.isSettingsModalOpen.set(true);
      this.isProfileDropdownOpen.set(false);
      this.settingsTab.set('profile');
    }
  }

  closeSettingsModal(): void {
    this.isSettingsModalOpen.set(false);
    this.isConfirmingSave.set(false);
  }

  saveProfileSettings(): void {
    this.isConfirmingSave.set(true);
  }

  cancelSaveProfile(): void {
    this.isConfirmingSave.set(false);
  }
  
  confirmSaveProfile(): void {
    const settings = this.settingsFormData;
    this.userProfile.update(profile => {
      if (!profile) return null;
      return {
        ...profile,
        fullName: settings.fullName,
        age: settings.age ?? profile.age,
        headline: settings.headline,
        profileType: settings.profileType,
        skills: this.settingsSkills(),
        experience: this.settingsExperience(),
        education: this.settingsEducation(),
        resumes: this.settingsResumes(),
        isTemporary: false, // Completing profile removes temporary status
      };
    });
    this.saveProfileToStorage();
    this.closeSettingsModal();
    this.showNotification('success', 'Profile updated successfully.');
  }

  // Settings: Skills
  addSkill(): void {
    const skill = this.newSkill().trim();
    if (skill && !this.settingsSkills().includes(skill)) {
      this.settingsSkills.update(skills => [...skills, skill]);
      this.newSkill.set('');
    }
  }
  removeSkill(skillToRemove: string): void {
    this.settingsSkills.update(skills => skills.filter(s => s !== skillToRemove));
  }

  // Settings: Experience
  addExperience(): void {
    const newExp: Experience = { id: crypto.randomUUID(), title: '', company: '', startDate: '', endDate: 'Present', description: '' };
    this.settingsExperience.update(exps => [...exps, newExp]);
  }
  removeExperience(id: string): void {
    this.settingsExperience.update(exps => exps.filter(e => e.id !== id));
  }

  // Settings: Education
  addEducation(): void {
    const newEdu: Education = { id: crypto.randomUUID(), institution: '', degree: '', fieldOfStudy: '', startDate: '', endDate: '' };
    this.settingsEducation.update(edus => [...edus, newEdu]);
  }
  removeEducation(id: string): void {
    this.settingsEducation.update(edus => edus.filter(e => e.id !== id));
  }
  
  // Settings: Resumes
  confirmResumeUpload(event: Event): void {
    const file = (event.currentTarget as HTMLInputElement)?.files?.[0];
    if (file) {
      this.pendingResumeFile.set(file);
      this.isConfirmingResumeUpload.set(true);
      (event.currentTarget as HTMLInputElement).value = '';
    }
  }

  cancelResumeUpload(): void {
    this.pendingResumeFile.set(null);
    this.isConfirmingResumeUpload.set(false);
  }

  proceedWithResumeUpload(): void {
    const file = this.pendingResumeFile();
    if (file) {
      const newResume: Resume = { id: crypto.randomUUID(), file, isDefault: this.settingsResumes().length === 0 };
      this.settingsResumes.update(resumes => [...resumes, newResume]);
      this.cancelResumeUpload(); // Resets state
    }
  }

  deleteResumeInSettings(resumeId: string): void {
    this.settingsResumes.update(resumes => {
      const resumeToDelete = resumes.find(r => r.id === resumeId);
      const remainingResumes = resumes.filter(r => r.id !== resumeId);
      if (resumeToDelete?.isDefault && remainingResumes.length > 0) {
        remainingResumes[0].isDefault = true;
      }
      return remainingResumes;
    });
  }

  setDefaultResumeInSettings(resumeId: string): void {
    this.settingsResumes.update(resumes => 
      resumes.map(r => ({ ...r, isDefault: r.id === resumeId }))
    );
  }

  // --- Job Alert Methods ---
  toggleJobAlertSubscription(): void {
    if (this.guardTemporaryProfile('job alerts')) return;

    if (this.isSubscribedToCurrentSearch()) {
      this.isSubscribedToAlerts.set(false);
      this.alertCriteria.set(null);
      this.showNotification('success', 'You have unsubscribed from job alerts for this search.');
    } else {
      this.isSubscribedToAlerts.set(true);
      this.alertCriteria.set({
          role: this.searchRole(),
          location: this.searchLocation(),
          category: this.searchCategory()
      });
      this.showNotification('success', `Subscription confirmed! You will now receive alerts for this search.`);
    }
  }

  // --- Search and Management ---
  async handleSearch(): Promise<void> {
    this.isLoading.set(true);
    this.error.set(null);
    this.jobs.set([]);
    this.selectedJob.set(null);
    this.selectedJobType.set('All');
    this.viewMode.set('all');
    try {
      const fetchedJobs = await this.geminiService.findJobs(this.searchRole(), this.searchLocation(), this.searchCategory());
      this.jobs.set(fetchedJobs);
      if (fetchedJobs.length > 0) this.selectJob(fetchedJobs[0]);
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'An unknown error occurred.');
    } finally {
      this.isLoading.set(false);
    }
  }
  
  async handleCompanySearch(): Promise<void> {
    this.isCompanyLoading.set(true);
    this.error.set(null);
    this.companies.set([]);
    try {
      const fetchedCompanies = await this.geminiService.findCompanies(this.companySearchQuery(), this.companySearchLocation());
      this.companies.set(fetchedCompanies);
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'An unknown error occurred while searching for companies.');
    } finally {
      this.isCompanyLoading.set(false);
    }
  }

  toggleSaveJob(jobToSave: Job): void {
    const isCurrentlySaved = this.isJobSaved(jobToSave.id);

    this.savedJobs.update(saved =>
      isCurrentlySaved
        ? saved.filter(j => j.id !== jobToSave.id)
        : [...saved, jobToSave]
    );

    if (isCurrentlySaved) {
      this.showNotification('success', `'${jobToSave.title}' removed from saved jobs.`);
    } else {
      this.showNotification('success', `'${jobToSave.title}' has been saved!`);
    }
  }

  isJobSaved = (jobId: string) => this.savedJobs().some(j => j.id === jobId);
  isJobApplied = (jobId: string) => this.appliedJobs().some(j => j.id === jobId);

  setViewMode(mode: ViewMode): void {
    this.viewMode.set(mode);
    this.updateSelectionAfterFilterOrViewChange();
  }

  selectJobType(type: JobTypeFilter): void {
    this.selectedJobType.set(type);
    this.updateSelectionAfterFilterOrViewChange();
  }

  private updateSelectionAfterFilterOrViewChange(): void {
    const visibleJobs = this.filteredJobs();
    const currentSelected = this.selectedJob();
    const isCurrentVisible = currentSelected && visibleJobs.some(j => j.id === currentSelected.id);
    if (!isCurrentVisible) {
      this.selectJob(visibleJobs.length > 0 ? visibleJobs[0] as Job : null);
    }
  }

  async useCurrentLocation(): Promise<void> {
    if (!navigator.geolocation) {
      this.showNotification('error', 'Geolocation is not supported by your browser.');
      return;
    }

    this.isFetchingLocation.set(true);
    try {
      const pos = await new Promise<GeolocationPosition>((res, rej) => 
        navigator.geolocation.getCurrentPosition(res, rej, { timeout: 10000 })
      );
      const { latitude, longitude } = pos.coords;
      const resp = await firstValueFrom(this.http.get<any>(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`));
      const city = resp.address.city || resp.address.town || resp.address.village || 'Current Location';
      const locationString = `${city}, ${resp.address.country || ''}`;
      
      if (this.mainView() === 'jobs') {
        this.searchLocation.set(locationString);
        this.handleSearch();
      } else {
        this.companySearchLocation.set(locationString);
        this.handleCompanySearch();
      }
    } catch (error: any) {
      console.error('Failed to get user location:', error);
      let message = 'Failed to get your location. Please ensure location services are enabled.';
      if (error.code) { // GeolocationPositionError
        switch (error.code) {
          case error.PERMISSION_DENIED:
            message = 'Location access was denied. Please enable it in your browser settings.';
            break;
          case error.POSITION_UNAVAILABLE:
            message = 'Your location is currently unavailable.';
            break;
          case error.TIMEOUT:
            message = 'Getting your location timed out. Please try again.';
            break;
        }
      }
      this.showNotification('error', message);
    } finally {
      this.isFetchingLocation.set(false);
    }
  }

  selectJob(job: Job | null): void {
    this.selectedJob.set(job);
    this.translatedJob.set(null);
  }
  
  // --- Application and AI ---
  private guardTemporaryProfile(featureName: string): boolean {
    if (this.isTemporaryProfile()) {
      this.showNotification('error', `Please complete your profile to use ${featureName}.`);
      return true;
    }
    return false;
  }

  openApplicationModal(job: Job): void {
    if (this.guardTemporaryProfile('job applications')) return;
    this.applicationJob.set(job);
    this.isApplying.set(true);
    this.applicationStatus.set('idle');
    this.applicationResumeFile.set(null);
  }

  closeApplicationModal(): void {
    this.isApplying.set(false);
    this.applicationJob.set(null);
  }

  editProfileFromApplication(): void {
    this.closeApplicationModal();
    this.openSettingsModal();
  }

  onApplicationFileSelected(event: Event): void {
    const file = (event.currentTarget as HTMLInputElement)?.files?.[0];
    if (file) this.applicationResumeFile.set(file);
  }

  submitApplication(): void {
    if (this.guardTemporaryProfile('job applications')) return;
    
    const userEmail = this.userProfile()?.email;
    if (!userEmail || userEmail === 'localuser@jesse.app') {
      this.showNotification('error', 'Please set a valid email in your profile before applying.');
      this.editProfileFromApplication();
      return;
    }

    this.applicationStatus.set('submitting');
    setTimeout(() => {
      this.applicationStatus.set('success');
      const job = this.applicationJob();
      if(job) {
          const newApplication: Application = {
            ...job,
            status: 'Applied',
            appliedDate: new Date().toISOString(),
            notes: ''
          };
          this.appliedJobs.update(applied => applied.some(a => a.id === job.id) ? applied : [...applied, newApplication]);
      }
    }, 1000);
  }

  openEmailClient(): void {
    window.open('mailto:', '_blank');
  }

  updateApplicationStatus(jobId: string, event: Event): void {
    const status = (event.target as HTMLSelectElement).value as ApplicationStatusType;
    this.appliedJobs.update(apps => apps.map(app => 
      app.id === jobId ? { ...app, status } : app
    ));
    this.showNotification('success', 'Application status updated.');
  }
  
  updateApplicationNotes(jobId: string, event: Event): void {
    const notes = (event.target as HTMLTextAreaElement).value;
    this.appliedJobs.update(apps => apps.map(app => 
      app.id === jobId ? { ...app, notes } : app
    ));
  }

  async openAiTailorModal(): Promise<void> {
    if (this.guardTemporaryProfile('AI features')) return;
    const job = this.applicationJob() ?? this.selectedJob();
    const resumeFile = this.applicationResumeFile() ?? this.defaultResume()?.file;
    if (!job || !resumeFile) return;

    this.isAiTailoringModalOpen.set(true);
    this.isAiTailoringLoading.set(true);
    this.aiTailoringError.set(null);
    this.aiTailoredResumeContent.set(null);
    
    // Set the applicationJob context if it's not already set
    if (!this.applicationJob()) {
        this.applicationJob.set(job);
    }

    try {
      const resumeText = await resumeFile.text();
      const jobDescription = `${job.description}\n\nRequirements:\n${job.requirements.join('\n')}`;
      
      this.originalResumeForTailoring.set(this.sanitizer.bypassSecurityTrustHtml(marked.parse(resumeText)));

      const tailoredContent = await this.geminiService.tailorResume(resumeText, jobDescription, job.title);
      this.aiTailoredResumeContent.set(this.sanitizer.bypassSecurityTrustHtml(marked.parse(tailoredContent)));
    } catch(e: unknown) {
      this.aiTailoringError.set(e instanceof Error ? e.message : 'An unknown error occurred during AI tailoring.');
    } finally {
      this.isAiTailoringLoading.set(false);
    }
  }

  async openTailorModalForSelectedJob(): Promise<void> {
    if (this.guardTemporaryProfile('AI features')) return;
    const job = this.selectedJob();
    if (!job) return;

    const resume = this.defaultResume();
    if (!resume) {
        this.showNotification('error', 'Please set a default resume in your profile to use this feature.');
        this.openSettingsModal();
        this.settingsTab.set('resumes'); // Navigate to the resumes tab
        return;
    }
    
    // Set the context for the AI tailor modal
    this.applicationJob.set(job);
    this.applicationResumeFile.set(resume.file);

    await this.openAiTailorModal();
  }

  closeAiTailorModal(): void {
    this.isAiTailoringModalOpen.set(false);
    this.applicationJob.set(null); // Clear context after closing
    this.applicationResumeFile.set(null);
  }

  copyTailoredResume(): void {
    const tailoredHtml = this.aiTailoredResumeContent();
    if (tailoredHtml) {
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = tailoredHtml.toString();
      navigator.clipboard.writeText(tempDiv.innerText).then(() => {
        this.showTailoredResumeCopiedMessage.set(true);
        setTimeout(() => this.showTailoredResumeCopiedMessage.set(false), 2000);
      });
    }
  }

  async openCapabilityScoreModal(): Promise<void> {
    if (this.guardTemporaryProfile('AI features')) return;
    const job = this.selectedJob();
    const resume = this.defaultResume();
    if (!job) {
      this.showNotification('error', 'Please select a job to check your fit score.');
      return;
    }
    if (!resume) {
      this.showNotification('error', 'Please set a default resume in your profile to use this feature.');
      return;
    }

    this.isCapabilityScoreModalOpen.set(true);
    this.isCapabilityScoreLoading.set(true);
    this.capabilityScoreData.set(null);
    this.capabilityScoreError.set(null);

    try {
      const resumeText = await resume.file.text();
      const jobDescription = `${job.description}\n\nRequirements:\n${job.requirements.join('\n')}`;
      const scoreData = await this.geminiService.getCapabilityScore(resumeText, jobDescription);
      this.capabilityScoreData.set(scoreData);
    } catch (e) {
      this.capabilityScoreError.set(e instanceof Error ? e.message : 'An unknown error occurred.');
    } finally {
      this.isCapabilityScoreLoading.set(false);
    }
  }

  closeCapabilityScoreModal(): void {
    this.isCapabilityScoreModalOpen.set(false);
  }

  openShareModal(): void {
    const job = this.selectedJob();
    if (!job) return;

    const details = `
Job Title: ${job.title}
Company: ${job.company}
Location: ${job.location}

Check out this job I found on Jesse!
Apply here: ${job.applicationUrl || 'See application methods in the app.'}
    `.trim();
    
    this.shareableJobContent.set(details);
    this.isShareModalOpen.set(true);
  }

  closeShareModal(): void {
    this.isShareModalOpen.set(false);
  }

  copyShareableContent(): void {
    navigator.clipboard.writeText(this.shareableJobContent()).then(() => {
      this.showShareCopiedMessage.set(true);
      setTimeout(() => this.showShareCopiedMessage.set(false), 2000);
    });
  }

  async openCvGeneratorModal(): Promise<void> {
    if (this.guardTemporaryProfile('AI features')) return;
    const job = this.selectedJob();
    const resume = this.defaultResume();
    if (!job || !resume) return;

    this.isCvGeneratorModalOpen.set(true);
    this.isCvGeneratorLoading.set(true);
    this.cvGeneratorError.set(null);
    this.generatedCvAndCoverLetter.set(null);
    this.cvGeneratorActiveTab.set('cv');

    try {
      const resumeText = await resume.file.text();
      const generatedData = await this.geminiService.generateCvAndCoverLetter(resumeText, job);
      this.generatedCvAndCoverLetter.set({
        cv: this.sanitizer.bypassSecurityTrustHtml(marked.parse(generatedData.cv as string)),
        coverLetter: this.sanitizer.bypassSecurityTrustHtml(marked.parse(generatedData.coverLetter as string))
      });
    } catch(e) {
      this.cvGeneratorError.set(e instanceof Error ? e.message : 'An unknown error occurred during generation.');
    } finally {
      this.isCvGeneratorLoading.set(false);
    }
  }

  closeCvGeneratorModal(): void {
    this.isCvGeneratorModalOpen.set(false);
  }

  copyGeneratedContent(): void {
    const content = this.generatedCvAndCoverLetter();
    if (!content) return;
    
    const activeTab = this.cvGeneratorActiveTab();
    const htmlToCopy = activeTab === 'cv' ? content.cv : content.coverLetter;

    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = htmlToCopy.toString();
    navigator.clipboard.writeText(tempDiv.innerText).then(() => {
      this.showGeneratedCopiedMessage.set(true);
      setTimeout(() => this.showGeneratedCopiedMessage.set(false), 2000);
    });
  }

  openAiHub(): void {
    if (this.guardTemporaryProfile('AI features')) return;
    this.isAiHubOpen.set(true);
    this.aiHubActiveTool.set('chat');
    if (!this.chatSession()) {
      this.chatSession.set(this.geminiService.startChat());
      this.chatMessages.set([{
        role: 'model',
        text: `Hello! I'm Jesse, your personal AI career advisor. How can I help you with your job search today? Whether you need resume advice, interview tips, or career guidance, I'm here for you!`
      }]);
    }
  }

  closeAiHub(): void {
    this.isAiHubOpen.set(false);
  }

  async sendChatMessage(): Promise<void> {
    const messageText = this.currentUserMessage().trim();
    if (!messageText || !this.chatSession()) return;

    this.chatMessages.update(messages => [...messages, { role: 'user', text: messageText }]);
    this.currentUserMessage.set('');
    this.isAiHubLoading.set(true);

    this.chatMessages.update(messages => [...messages, { role: 'model', text: '' }]);
    
    try {
      const stream = await this.chatSession()!.sendMessageStream({ message: messageText });
      
      for await (const chunk of stream) {
        this.chatMessages.update(messages => {
          const lastMessage = messages[messages.length - 1];
          if (lastMessage) {
            lastMessage.text += chunk.text;
          }
          return [...messages];
        });
      }
    } catch(e) {
      this.chatMessages.update(messages => {
        const lastMessage = messages[messages.length - 1];
        if (lastMessage) {
          lastMessage.text = 'Sorry, I encountered an error. Please try again.';
        }
        return [...messages];
      });
    } finally {
      this.isAiHubLoading.set(false);
    }
  }

  async generateCareerPathAdvice(): Promise<void> {
    const profile = this.userProfile();
    if (!profile) return;
    
    this.isCareerPathLoading.set(true);
    this.careerPathData.set(null);
    this.careerPathError.set(null);
    try {
      const data = await this.geminiService.getCareerPathAdvice(profile);
      this.careerPathData.set(data);
    } catch (e) {
      this.careerPathError.set(e instanceof Error ? e.message : 'An unknown error occurred.');
    } finally {
      this.isCareerPathLoading.set(false);
    }
  }

  async generateSalaryNegotiationTips(): Promise<void> {
    const job = this.selectedJob();
    const profile = this.userProfile();
    if (!job || !profile) return;
    
    this.isNegotiationLoading.set(true);
    this.negotiationData.set(null);
    this.negotiationError.set(null);
    try {
      const data = await this.geminiService.getSalaryNegotiationTips(job, profile);
      this.negotiationData.set(data);
    } catch (e) {
      this.negotiationError.set(e instanceof Error ? e.message : 'An unknown error occurred.');
    } finally {
      this.isNegotiationLoading.set(false);
    }
  }

  async openInterviewPrepModal(): Promise<void> {
    if (this.guardTemporaryProfile('AI features')) return;
    const job = this.selectedJob();
    const profile = this.userProfile();
    const resume = this.defaultResume();

    if (!job || !profile) return;
    if (!resume) {
      this.showNotification('error', 'Please set a default resume in your profile to use the AI Coach.');
      return;
    }

    this.isInterviewPrepModalOpen.set(true);
    this.isInterviewPrepLoading.set(true);
    this.interviewPrepData.set(null);
    this.interviewPrepCapabilityScore.set(null);
    this.interviewPrepError.set(null);
    this.interviewPrepTab.set('analysis');
    this.startInterviewChat(job, profile);

    try {
      const resumeText = await resume.file.text();
      const jobDescription = `${job.description}\n\nRequirements:\n${job.requirements.join('\n')}`;

      const [prepData, scoreData] = await Promise.all([
        this.geminiService.getInterviewPrep(job, profile),
        this.geminiService.getCapabilityScore(resumeText, jobDescription)
      ]);
      
      this.interviewPrepData.set(prepData);
      this.interviewPrepCapabilityScore.set(scoreData);
    } catch (e) {
      this.interviewPrepError.set(e instanceof Error ? e.message : 'An unknown error occurred.');
    } finally {
      this.isInterviewPrepLoading.set(false);
    }
  }

  closeInterviewPrepModal(): void {
    this.isInterviewPrepModalOpen.set(false);
    this.interviewChatSession.set(null);
    this.interviewChatMessages.set([]);
    if (this.isListening()) {
      this.recognition.stop();
    }
  }

  startInterviewChat(job: Job, profile: UserProfile): void {
    this.interviewChatSession.set(this.geminiService.startInterviewChat(job, profile));
    const welcomeMessage = `I've analyzed your resume and the job description. Take a look at the insights on the "AI Analysis" tab. When you're ready, we can start a practice interview. Just let me know when you're ready to begin.`;
    this.interviewChatMessages.set([{
      role: 'model',
      text: welcomeMessage
    }]);
  }
  
  private speak(text: string): void {
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.9;
      utterance.pitch = 1.1;
      window.speechSynthesis.speak(utterance);
    }
  }
  
  private initializeSpeechRecognition(): void {
    const SpeechRecognitionAPI = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognitionAPI) {
      this.recognition = new SpeechRecognitionAPI();
      this.recognition.continuous = false;
      this.recognition.lang = 'en-US';
      this.recognition.interimResults = false;
      this.recognition.maxAlternatives = 1;

      this.recognition.onstart = () => {
        this.isListening.set(true);
      };

      this.recognition.onend = () => {
        this.isListening.set(false);
      };

      this.recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        this.currentInterviewChatMessage.set(transcript);
        this.sendInterviewChatMessage(); 
      };

      this.recognition.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        this.isListening.set(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          this.showNotification('error', 'Microphone access denied. Please enable it in your browser settings.');
        }
      };
    }
  }

  toggleListening(): void {
    if (!this.recognition) {
        this.showNotification('error', 'Voice recognition is not supported in your browser.');
        return;
    }

    if (this.isListening()) {
        this.recognition.stop();
    } else {
        this.recognition.start();
    }
  }

  async sendInterviewChatMessage(): Promise<void> {
    const messageText = this.currentInterviewChatMessage().trim();
    const chat = this.interviewChatSession();
    if (!messageText || !chat) return;

    this.interviewChatMessages.update(messages => [...messages, { role: 'user', text: messageText }]);
    this.currentInterviewChatMessage.set('');
    this.isInterviewChatLoading.set(true);

    this.interviewChatMessages.update(messages => [...messages, { role: 'model', text: '' }]);
    
    try {
      const stream = await chat.sendMessageStream({ message: messageText });
      let fullResponse = '';
      
      for await (const chunk of stream) {
        const chunkText = chunk.text;
        fullResponse += chunkText;
        this.interviewChatMessages.update(messages => {
          const lastMessage = messages[messages.length - 1];
          if (lastMessage) {
            lastMessage.text += chunkText;
          }
          return [...messages];
        });
      }
      this.speak(fullResponse);
    } catch(e) {
      const errorMessage = 'Sorry, I encountered an error. Please try again.';
      this.interviewChatMessages.update(messages => {
        const lastMessage = messages[messages.length - 1];
        if (lastMessage) {
          lastMessage.text = errorMessage;
        }
        return [...messages];
      });
      this.speak(errorMessage);
    } finally {
      this.isInterviewChatLoading.set(false);
    }
  }

  openBackupModal(): void {
    this.isBackupModalOpen.set(true);
    this.isProfileDropdownOpen.set(false);
  }

  closeBackupModal(): void {
    this.isBackupModalOpen.set(false);
  }

  private convertFileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = error => reject(error);
    });
  }

  async backupUserData(): Promise<void> {
    const user = this.userProfile();
    if (!user) return;

    try {
      const processedResumes = await Promise.all(
        user.resumes.map(async resume => ({
          id: resume.id,
          fileName: resume.file.name,
          fileType: resume.file.type,
          isDefault: resume.isDefault,
          data: await this.convertFileToBase64(resume.file)
        }))
      );

      const backupData = {
        profile: {
          fullName: user.fullName,
          age: user.age,
          email: user.email,
          headline: user.headline,
          profileType: user.profileType,
          skills: user.skills,
          experience: user.experience,
          education: user.education,
          resumes: processedResumes,
        },
        savedJobs: this.savedJobs(),
        appliedJobs: this.appliedJobs(),
        isSubscribedToAlerts: this.isSubscribedToAlerts(),
        alertCriteria: this.alertCriteria(),
        version: '1.2.0',
        backupDate: new Date().toISOString(),
      };

      const jsonString = JSON.stringify(backupData, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const date = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `jesse_backup_${date}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      this.showNotification('success', 'Data backup successful!');
      this.closeBackupModal();
    } catch (error) {
      console.error('Failed to create backup:', error);
      this.showNotification('error', 'Error creating backup file.');
    }
  }

  handleRestore(event: Event): void {
    const file = (event.target as HTMLInputElement)?.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const json = e.target?.result as string;
        const data = JSON.parse(json);

        if (!data.profile) {
          throw new Error('Invalid backup file.');
        }

        const resumes = await Promise.all(
          data.profile.resumes.map(async (r: any) => {
            const file = await this.base64ToFile(r.data, r.fileName, r.fileType);
            return { id: r.id, file, isDefault: r.isDefault };
          })
        );

        const restoredProfile: UserProfile = {
          fullName: data.profile.fullName,
          age: data.profile.age,
          email: data.profile.email,
          headline: data.profile.headline,
          profileType: data.profile.profileType || 'Local',
          skills: data.profile.skills || [],
          experience: data.profile.experience || [],
          education: data.profile.education || [],
          resumes: resumes
        };
        
        this.userProfile.set(restoredProfile);
        this.saveProfileToStorage(); // Save restored profile to local storage

        this.savedJobs.set(data.savedJobs || []);
        this.appliedJobs.set(data.appliedJobs || []);
        this.isSubscribedToAlerts.set(data.isSubscribedToAlerts || false);
        this.alertCriteria.set(data.alertCriteria || null);

        this.isInitialSetup.set(false);
        this.closeBackupModal();
        this.showNotification('success', 'Data restored successfully!');

        if (this.alertCriteria()) {
            const criteria = this.alertCriteria()!;
            this.searchRole.set(criteria.role);
            this.searchLocation.set(criteria.location);
            this.searchCategory.set(criteria.category);
            this.handleSearch();
        }

      } catch (error) {
        console.error('Failed to restore data:', error);
        this.showNotification('error', 'Failed to read backup file. It may be corrupted.');
      }
    };
    reader.readAsText(file);
  }
  
  private async base64ToFile(base64: string, filename: string, mimeType: string): Promise<File> {
    const res = await fetch(base64);
    const blob = await res.blob();
    return new File([blob], filename, { type: mimeType });
  }

  // --- i18n ---
  selectLanguage(langCode: string): void {
    this.selectedLanguage.set(this.languages.find(l => l.code === langCode) || this.languages[0]);
  }

  async translateSelectedJob(): Promise<void> {
    const job = this.selectedJob();
    if (!job || this.selectedLanguage().code === 'en') return;

    this.isTranslatingJob.set(true);
    try {
      const textToTranslate = `
        Title: ${job.title}
        ---
        Description: ${job.description}
        ---
        Requirements: ${job.requirements.join('; ')}
        ---
        Application Requirements: ${(job.applicationRequirements || []).join('; ')}
      `;
      const translatedText = await this.geminiService.translateText(textToTranslate, this.selectedLanguage().name);
      
      const titleMatch = translatedText.match(/Title: (.*)/);
      const descMatch = translatedText.match(/Description: ([\s\S]*?)---/);
      const reqsMatch = translatedText.match(/Requirements: ([\s\S]*?)---/);
      const appReqsMatch = translatedText.match(/Application Requirements: (.*)/);

      this.translatedJob.set({
        title: titleMatch ? titleMatch[1].trim() : job.title,
        description: descMatch ? descMatch[1].trim() : job.description,
        requirements: reqsMatch ? reqsMatch[1].split(';').map(r => r.trim()) : job.requirements,
        applicationRequirements: appReqsMatch ? appReqsMatch[1].split(';').map(r => r.trim()) : job.applicationRequirements
      });

    } catch(e) {
      console.error('Translation failed', e);
    } finally {
      this.isTranslatingJob.set(false);
    }
  }

  // --- Rating ---
  setRating(star: number): void {
    this.rating.set(star);
    this.showNotification('success', `Thanks for your ${star}-star rating!`, 3000);
  }

  setHoveredRating(star: number): void {
    this.hoveredRating.set(star);
  }

  clearHoveredRating(): void {
    this.hoveredRating.set(0);
  }
}
