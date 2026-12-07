import { Fragment } from 'react';
import { SmartLink } from '@/components/layout/SmartLink';

/**
 * The small slice of Markdown the journal needs: ## and ### headings,
 * paragraphs, > quotes, - and 1. lists, **bold**, *italic*, `code` and
 * [links](/path). It builds React elements directly (never raw HTML), so
 * nothing typed into a story can run as code.
 */

const INLINE = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g;

function inline(text, keyBase = 'i') {
  return text.split(INLINE).map((part, i) => {
    const key = `${keyBase}-${i}`;
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={key}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={key}>{part.slice(1, -1)}</code>;
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <em key={key}>{part.slice(1, -1)}</em>;
    const link = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
    if (link) {
      const href = link[2];
      if (/^(https?:\/\/|\/)/.test(href)) {
        return (
          <SmartLink key={key} to={href}>
            {link[1]}
          </SmartLink>
        );
      }
      if (/^mailto:|^tel:/.test(href)) {
        return (
          <a key={key} href={href}>
            {link[1]}
          </a>
        );
      }
      return <Fragment key={key}>{link[1]}</Fragment>; // anything else (javascript: …) is shown as plain text
    }
    return <Fragment key={key}>{part}</Fragment>;
  });
}

/** Splits the text into blocks: headings, quotes, lists and paragraphs. */
export function parseBlocks(src = '') {
  const lines = String(src).replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let para = [];
  const flush = () => {
    if (para.length) blocks.push({ type: 'p', text: para.join(' ') });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    const h = line.match(/^(#{2,3})\s+(.*)$/);
    if (!line.trim()) {
      flush();
    } else if (h) {
      flush();
      blocks.push({ type: h[1].length === 2 ? 'h2' : 'h3', text: h[2] });
    } else if (/^>\s?/.test(line)) {
      flush();
      const quote = [line.replace(/^>\s?/, '')];
      while (i + 1 < lines.length && /^>\s?/.test(lines[i + 1])) quote.push(lines[++i].replace(/^>\s?/, ''));
      blocks.push({ type: 'quote', text: quote.join(' ') });
    } else if (/^\s*[-*]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      flush();
      const ordered = /^\s*\d+\./.test(line);
      const items = [line.replace(/^\s*([-*]|\d+\.)\s+/, '')];
      while (i + 1 < lines.length && (ordered ? /^\s*\d+\.\s+/ : /^\s*[-*]\s+/).test(lines[i + 1])) items.push(lines[++i].replace(/^\s*([-*]|\d+\.)\s+/, ''));
      blocks.push({ type: ordered ? 'ol' : 'ul', items });
    } else {
      para.push(line.trim());
    }
  }
  flush();
  return blocks;
}

export function Markdown({ children, className }) {
  const blocks = parseBlocks(children);
  return (
    <div className={className}>
      {blocks.map((b, i) => {
        const k = `b${i}`;
        switch (b.type) {
          case 'h2':
            return <h2 key={k}>{inline(b.text, k)}</h2>;
          case 'h3':
            return <h3 key={k}>{inline(b.text, k)}</h3>;
          case 'quote':
            return (
              <blockquote key={k}>
                <p>{inline(b.text, k)}</p>
              </blockquote>
            );
          case 'ul':
          case 'ol': {
            const List = b.type;
            return (
              <List key={k}>
                {b.items.map((it, j) => (
                  <li key={j}>{inline(it, `${k}-${j}`)}</li>
                ))}
              </List>
            );
          }
          default:
            return <p key={k}>{inline(b.text, k)}</p>;
        }
      })}
    </div>
  );
}
