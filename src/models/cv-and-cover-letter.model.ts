import { SafeHtml } from "@angular/platform-browser";

export interface CvAndCoverLetter {
  cv: SafeHtml | string;
  coverLetter: SafeHtml | string;
}
