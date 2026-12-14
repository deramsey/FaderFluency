import { parseLesson } from '../core';
import type { Lesson } from '../core';
import { exportLessonFile } from '../export';

export function downloadArtifact(artifact: { filename: string; mimeType: string; content: string | Uint8Array }): void {
  const blob = typeof artifact.content === 'string'
    ? new Blob([artifact.content], { type: artifact.mimeType })
    : new Blob([new Uint8Array(artifact.content).buffer], { type: artifact.mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = artifact.filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function downloadLesson(lesson: Lesson): void { downloadArtifact(exportLessonFile(lesson)); }
export async function readLessonFile(file: File): Promise<{ lesson?: Lesson; issues: string[] }> {
  try {
    const result = parseLesson(await file.text());
    if (result.ok) return { lesson: result.lesson, issues: result.issues.map((i) => i.line ? `Line ${i.line}: ${i.message}` : i.message) };
    return { issues: result.issues.filter((i) => i.severity === 'error').map((i) => i.line ? `Line ${i.line}: ${i.message}` : i.message) };
  } catch { return { issues: ['The selected file could not be read. Choose a text .fader file.'] }; }
}
