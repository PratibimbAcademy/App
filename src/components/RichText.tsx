import { useMemo } from 'react';
import { sanitizeQuestionHtml } from '../lib/sanitize';

interface RichTextProps {
  html: string;
  className?: string;
}

export function RichText({ html, className = '' }: RichTextProps) {
  const clean = useMemo(() => sanitizeQuestionHtml(html), [html]);
  return (
    <div
      className={`rich-question ${className}`}
      dangerouslySetInnerHTML={{ __html: clean }}
    />
  );
}
