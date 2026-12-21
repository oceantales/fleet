class SimpleYamlError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SimpleYamlError';
  }
}

function removeComment(line) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (char === '"' && !inSingle) {
      inDouble = !inDouble;
    } else if (char === '#' && !inSingle && !inDouble) {
      return line.slice(0, i);
    }
  }
  return line;
}

function parseFlowValue(text) {
  const trimmed = text.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    const inner = trimmed.slice(1, -1).trim();
    if (inner === '') return {};
    const obj = {};
    for (const pair of splitFlowItems(inner)) {
      const colonIdx = pair.indexOf(':');
      if (colonIdx === -1) continue;
      const key = parseScalar(pair.slice(0, colonIdx).trim());
      const val = parseFlowValue(pair.slice(colonIdx + 1).trim());
      obj[key] = val;
    }
    return obj;
  }
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const inner = trimmed.slice(1, -1).trim();
    if (inner === '') return [];
    return splitFlowItems(inner).map((item) => parseFlowValue(item.trim()));
  }
  return parseScalar(trimmed);
}

function splitFlowItems(text) {
  const items = [];
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === '{' || ch === '[') depth += 1;
      else if (ch === '}' || ch === ']') depth -= 1;
      else if (ch === ',' && depth === 0) {
        items.push(text.slice(start, i));
        start = i + 1;
      }
    }
  }
  if (start < text.length) items.push(text.slice(start));
  return items;
}

function parseScalar(value) {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value === 'null' || value === 'NULL' || value === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(value)) {
    return Number(value);
  }
  if (value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1).replace(/\\"/g, '"');
  }
  if (value.startsWith("'") && value.endsWith("'")) {
    return value.slice(1, -1).replace(/\\'/g, "'");
  }
  if ((value.startsWith('{') && value.endsWith('}')) ||
      (value.startsWith('[') && value.endsWith(']'))) {
    return parseFlowValue(value);
  }
  return value;
}

function parseMappingLine(content) {
  const colonIndex = content.indexOf(':');
  if (colonIndex === -1) {
    throw new SimpleYamlError(`Invalid mapping line: ${content}`);
  }
  const key = content.slice(0, colonIndex).trim();
  const valuePart = content.slice(colonIndex + 1).trim();
  const isContainer = valuePart === '';
  const value = isContainer ? null : parseFlowValue(valuePart);
  return { key, value, isContainer };
}

function preprocess(content) {
  const lines = content.split(/\r?\n/);
  const processed = [];

  for (const rawLine of lines) {
    const withoutComment = removeComment(rawLine).replace(/\t/g, '  ');
    const trimmedRight = withoutComment.replace(/[ \t]+$/g, '');
    if (trimmedRight.trim() === '') {
      continue;
    }
    const indentMatch = trimmedRight.match(/^\s*/);
    const indentSpaces = indentMatch ? indentMatch[0].length : 0;
    if (indentSpaces % 2 !== 0) {
      throw new SimpleYamlError('Only even indentation (2 spaces) is supported.');
    }
    const level = indentSpaces / 2;
    const contentPart = trimmedRight.trim();
    processed.push({ level, content: contentPart });
  }

  return processed;
}

export function parseSimpleYaml(content) {
  const tokens = preprocess(content);
  const root = {};
  const stack = [{ level: -1, value: root, type: 'object' }];

  for (let i = 0; i < tokens.length; i += 1) {
    const { level, content } = tokens[i];

    while (stack.length > 1 && stack[stack.length - 1].level >= level) {
      stack.pop();
    }

    const parentEntry = stack[stack.length - 1];
    const parentValue = parentEntry.value;

    if (content.startsWith('- ') || content === '-') {
      if (!Array.isArray(parentValue)) {
        throw new SimpleYamlError('List item found but parent is not an array.');
      }
      const rest = content === '-' ? '' : content.slice(2).trim();
      if (rest === '') {
        let container;
        const nextToken = tokens[i + 1];
        if (nextToken && nextToken.level > level && (nextToken.content.startsWith('- ') || nextToken.content === '-')) {
          container = [];
        } else {
          container = {};
        }
        parentValue.push(container);
        stack.push({ level, value: container, type: Array.isArray(container) ? 'array' : 'object' });
        continue;
      }

      if ((rest.startsWith('{') && rest.endsWith('}')) ||
          (rest.startsWith('[') && rest.endsWith(']'))) {
        parentValue.push(parseFlowValue(rest));
        continue;
      }

      if (rest.includes(':')) {
        const { key, value, isContainer } = parseMappingLine(rest);
        const newItem = {};
        parentValue.push(newItem);
        newItem[key] = isContainer ? {} : value;
        stack.push({ level, value: newItem, type: 'object' });
        if (isContainer) {
          const container = newItem[key];
          stack.push({ level: level + 1, value: container, type: Array.isArray(container) ? 'array' : 'object' });
        }
        continue;
      }

      parentValue.push(parseScalar(rest));
      continue;
    }

    const { key, value, isContainer } = parseMappingLine(content);

    if (isContainer) {
      let container;
      const nextToken = tokens[i + 1];
      if (nextToken && nextToken.level > level && (nextToken.content.startsWith('- ') || nextToken.content === '-')) {
        container = [];
      } else {
        container = {};
      }
      parentValue[key] = container;
      stack.push({ level, value: container, type: Array.isArray(container) ? 'array' : 'object' });
    } else {
      parentValue[key] = value;
    }
  }

  return root;
}

export { SimpleYamlError, parseScalar };
