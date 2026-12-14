import type { PlayerSettings } from '../player/data';
export { slugifyFilename } from './filename';

export interface StandaloneExportOptions {
  settings?: Partial<PlayerSettings>;
  kind?: 'text' | 'web';
  lang?: string;
}

export interface PrintableExportOptions {
  rungIndices?: number[];
  startRung?: number;
  includeHints?: boolean;
  includeExplainPrompts?: boolean;
  lang?: string;
}

export interface ExportArtifact {
  filename: string;
  mimeType: string;
  content: string | Uint8Array;
  bytes: number;
}

export { exportStandaloneHtml, exportStandaloneFromSource } from './standalone';
export { exportPrintableHtml } from './printable';
export { exportLessonFile } from './lesson-file';
export { exportScormZip } from './scorm';
