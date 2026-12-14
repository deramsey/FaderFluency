import type { Lesson } from '../core';
import { verifyScormResumeSize } from '../player/scorm/state';
import { SCORM_BUNDLE_JS } from './generated/player-assets';
import type { ExportArtifact, StandaloneExportOptions } from './index';
import { slugifyFilename } from './filename';
import { preparePlayerExport, renderPlayerHtml } from './standalone';

/** XML 1.0 permits only these Unicode code points in character data. */
function escapeXml(value: string): string {
  return value.replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '\uFFFD')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function manifest(id: string, title: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="fader-${id}" version="1"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="lesson">
    <organization identifier="lesson">
      <title>${title}</title>
      <item identifier="player" identifierref="sco" isvisible="true">
        <title>${title}</title>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="sco" type="webcontent" adlcp:scormtype="sco" href="index.html">
      <file href="index.html"/>
    </resource>
  </resources>
</manifest>
`;
}

export async function exportScormZip(lesson: Lesson, options: StandaloneExportOptions = {}): Promise<ExportArtifact> {
  const data = preparePlayerExport(lesson, options);
  verifyScormResumeSize(data);
  const html = renderPlayerHtml(data, SCORM_BUNDLE_JS);
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file('imsmanifest.xml', manifest(data.id, escapeXml(data.title)));
  zip.file('index.html', html);
  const content = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  return { filename: slugifyFilename(lesson.title, '-scorm.zip'), mimeType: 'application/zip', content, bytes: content.byteLength };
}
