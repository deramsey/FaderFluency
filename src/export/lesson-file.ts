import { serializeLesson } from '../core';
import type { Lesson } from '../core';
import type { ExportArtifact } from './index';
import { slugifyFilename } from './filename';

export function exportLessonFile(lesson: Lesson): ExportArtifact {
  const content = serializeLesson(lesson);
  return {
    filename: slugifyFilename(lesson.title, '.fader'),
    mimeType: 'text/plain;charset=utf-8',
    content,
    bytes: new TextEncoder().encode(content).byteLength,
  };
}
