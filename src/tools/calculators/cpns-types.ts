export type Section = 'twk' | 'tiu' | 'tkp';

export interface Question {
  id: string;
  section: Section;
  topic: string;
  text: string;
  /** Five options, already in display order once the test is built. */
  options: string[];
  /** Points per option: TWK/TIU one 5 and four 0; TKP the numbers 1–5 in some order. */
  scores: number[];
  explain: string;
  /** Where the fact can be checked (TWK). */
  source?: string;
  /** Figure codes drawn with the question; '?' is the missing one. When set, options are figure codes too. */
  figures?: string[];
}
