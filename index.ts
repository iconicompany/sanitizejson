import { repairJson } from "@qraftr/json-repair";

/**
 * Main entry point for cleaning and sanitizing a JSON string.
 * It tries to extract JSON from markdown blocks, handles common AI errors,
 * and uses structural repair.
 */
export function cleanJsonString(jsonString: string): string {
  let content = jsonString.trim();

  // 1. Try to find content within markdown code blocks (```json ... ``` or ``` ... ```)
  const markdownMatch = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (markdownMatch && markdownMatch[1]) {
    content = markdownMatch[1].trim();
  } else {
    // 2. Try to find the JSON object or array bounds
    // We look for the first '{' or '[' and the last '}' or ']'
    const firstBrace = content.indexOf('{');
    const firstBracket = content.indexOf('[');
    const lastBrace = content.lastIndexOf('}');
    const lastBracket = content.lastIndexOf(']');

    let start = -1;
    let end = -1;

    if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
      // Looks like an object is the outer container
      start = firstBrace;
      end = lastBrace;
    } else if (firstBracket !== -1) {
      // Looks like an array is the outer container
      start = firstBracket;
      end = lastBracket;
    }

    if (start !== -1 && end !== -1 && end > start) {
      content = content.substring(start, end + 1);
    } else {
      // If no JSON markers are found, check if it's a valid JSON primitive
      const isPrimitive = /^(true|false|null|[-+]?[0-9]*\.?[0-9]+([eE][-+]?[0-9]+)?|"(?:\\.|[^"\\])*")$/.test(content);
      if (!isPrimitive) {
        throw new Error(`No JSON structure (object or array) found in the response. Content starts with: "${content.substring(0, 100)}..."`);
      }
    }
  }

  // 3. Apply semantic sanitization to handle common AI response formatting issues
  content = sanitizeJsonStringBeforeParse(content);
  return content;
}

export const stripCodeBlockMarkers = (text: string) => {
  // Убираем первую строку, если она ```json или ```
  text = text.replace(/^```json\s*/i, '');
  text = text.replace(/^```html\s*/i, '');
  text = text.replace(/^```\s*/i, '');

  // Убираем последнюю строку, если она ```
  text = text.replace(/\s*```$/, '');

  return text.trim(); // удалим лишние пробелы по краям
};

/**
 * Sanitizes a JSON string before parsing to handle common malformed JSON issues
 * that can occur in AI-generated responses.
 *
 * @param str - The JSON string to sanitize
 * @returns A sanitized JSON string ready for parsing
 */
export function sanitizeJsonStringBeforeParse(str: string): string {
  let s = str;

  // Remove Unicode replacement character (indicates invalid UTF-8)
  s = s.replace(/\uFFFD/g, '');

  // Replace all control characters (0x00-0x1F) with a single space
  // (except maybe valid ones like \n, \r, \t, but repairJson will handle them)
  s = s.replace(/[\u0000-\u0008\u000B-\u000C\u000E-\u001F]+/g, ' ');

  // Replace "curly" quotes with standard quotes using explicit Unicode escapes
  s = s.replace(/[\u201C\u201D]/g, '"').replace(/[\u2018\u2019]/g, "'");

  // Remove guillemets instead of replacing them to avoid breaking JSON strings
  s = s.replace(/[\u00AB\u00BB]/g, '');

  // Remove incorrect escapes like \'
  s = s.replace(/\\'/g, "'");

  // Identify invalid single backslashes (like in Windows paths: C:\Users) and double them.
  // We exclude valid JSON escape sequences: \", \\, \/, \b, \f, \n, \r, \t, and \uXXXX.
  const backslashRegex = /(\\(?:["\\/bfnrtu]|u[0-9a-fA-F]{4}))|(\\)/g;
  s = s.replace(backslashRegex, (match, valid, invalid) => {
    if (valid) return match; // Preserve valid escape sequences
    return '\\\\'; // Double the invalid backslash
  });

  s = mergeLiteralNewlines(s);

  // Use repairJson for structural repairs:
  // - unquoted keys
  // - trailing commas
  // - missing braces/brackets
  // - literal newlines in strings
  // - truncated JSON
  try {
    s = repairJson(s);
  } catch (e) {
    // If repairJson fails, we still return the partially sanitized string
    console.warn('repairJson failed:', e instanceof Error ? e.message : String(e));
  }

  // Fix trailing commas in objects and arrays
  s = s.replace(/("(?:\\.|[^"\\])*")|,(\s*[}\]])/g, (m, g1, g2) => g1 || g2);

  return s;
}

/**
 * Heuristic: Fix literal newlines in strings by merging lines that have an odd number of quotes.
 * This prevents repairJson from incorrectly splitting strings into new keys/values.
 */
export function mergeLiteralNewlines(s: string): string {
  const lines = s.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    // Count unescaped quotes by removing all escaped characters first
    const unescapedLine = line.replace(/\\./g, '');
    const quoteCount = (unescapedLine.match(/"/g) || []).length;

    if (quoteCount % 2 !== 0) {
      // Check if the next line starts with a JSON key (e.g., "questions":)
      const nextLine = lines[i + 1]?.trim() ?? '';
      const nextLineMatch = nextLine.match(/^"[^"]+"\s*:/);

      if (nextLineMatch) {
        // Next line is a JSON key, so close the string and add a comma
        lines[i] = line + '",';
      } else if (i + 1 < lines.length) {
        // Next line is NOT a key, so assume this is a literal newline in a string
        // Merge with next line and skip current line
        lines[i + 1] = line + ' ' + (lines[i + 1] ?? '');
        lines[i] = '';
        continue;
      } else {
        // Just close the string
        lines[i] = line + '"';
      }
    }
  }
  return lines.join('\n');
}

export default cleanJsonString;