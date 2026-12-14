import { validateLesson } from '../core';
import type { Issue, Lesson } from '../core';

export interface MappedValidation {
  issues: Issue[]; errors: Issue[]; warnings: Issue[];
  canExport: boolean;
  lessonField(field: string): Issue[];
  stepField(stepIndex: number, field: string): Issue[];
  stepHasError(stepIndex: number): boolean;
  stepHasWarning(stepIndex: number): boolean;
}
export function mapValidation(lesson: Lesson): MappedValidation {
  const issues = validateLesson(lesson);
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  return {
    issues, errors, warnings, canExport: errors.length === 0,
    lessonField(field) { return issues.filter((i) => i.field === field && i.step === undefined); },
    stepField(stepIndex, field) { return issues.filter((i) => i.step === stepIndex && i.field === field); },
    stepHasError(stepIndex) { return issues.some((i) => i.severity === 'error' && i.step === stepIndex); },
    stepHasWarning(stepIndex) { return issues.some((i) => i.severity === 'warning' && i.step === stepIndex); },
  };
}
