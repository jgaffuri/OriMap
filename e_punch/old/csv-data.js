// Parse CSV fields, including quoted separators, escaped quotes, and embedded newlines.
function parseCSV(text) {
  text = text.replace(/^\uFEFF/, '');

  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  const delimiters = [',', ';', '\t'];
  const delimiter = delimiters.reduce((selected, candidate) =>
    firstLine.split(candidate).length > firstLine.split(selected).length
      ? candidate
      : selected
  );

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const character = text[i];

    if (inQuotes) {
      if (character === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += character;
      }
    } else if (character === '"') {
      inQuotes = true;
    } else if (character === delimiter) {
      row.push(field);
      field = '';
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
    } else {
      field += character;
    }
  }

  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter(currentRow =>
    !(currentRow.length === 1 && currentRow[0] === '')
  );
}

function parseDuration(value) {
  const text = value.trim();
  const clockMatch = text.match(/^(?:(\d+):)?([0-5]?\d):([0-5]?\d(?:[.,]\d+)?)$/);

  if (clockMatch) {
    const [, hours, minutes, seconds] = clockMatch;
    const decimal = seconds.match(/[.,](\d+)$/);

    return {
      seconds: (Number(hours) || 0) * 3600 +
        Number(minutes) * 60 +
        Number(seconds.replace(',', '.')),
      format: {
        type: 'clock',
        hasHours: hours !== undefined,
        precision: decimal ? decimal[1].length : 0,
        decimalSeparator: seconds.includes(',')
      }
    };
  }

  if (!/^\d+(?:[.,]\d+)?$/.test(text)) return null;

  const decimal = text.match(/[.,](\d+)$/);
  return {
    seconds: Number(text.replace(',', '.')),
    format: {
      type: 'number',
      precision: decimal ? decimal[1].length : 0,
      decimalSeparator: text.includes(',')
    }
  };
}

function formatDuration(seconds, format) {
  if (format.type === 'number') {
    const value = seconds.toFixed(format.precision);
    return format.decimalSeparator ? value.replace('.', ',') : value;
  }

  const scale = 10 ** format.precision;
  const totalUnits = Math.round(seconds * scale);
  const wholeSeconds = Math.floor(totalUnits / scale);
  const secondsPart = String(wholeSeconds % 60).padStart(2, '0');
  const fraction = format.precision
    ? (format.decimalSeparator ? ',' : '.') +
      String(totalUnits % scale).padStart(format.precision, '0')
    : '';
  const minutes = Math.floor(wholeSeconds / 60);

  if (!format.hasHours) {
    return String(minutes).padStart(2, '0') + ':' + secondsPart + fraction;
  }

  const hours = Math.floor(minutes / 60);
  return String(hours).padStart(2, '0') + ':' +
    String(minutes % 60).padStart(2, '0') + ':' + secondsPart + fraction;
}

function calculateCumulativeTimes(records, timeIndex) {
  let total = 0;
  let format;

  return records.map(record => {
    const duration = parseDuration(record[timeIndex] || '');
    if (!duration) return '';

    total += duration.seconds;
    format = format
      ? { ...format, precision: Math.max(format.precision, duration.format.precision) }
      : duration.format;
    return formatDuration(total, format);
  });
}

const FIELD_LABELS = {
  balise: 'Control',
  temps: 'Time',
  fin: 'Finish'
};

const HIDDEN_FIELDS = new Set(['heure', 'ordre']);

// Convert CSV columns to display rows while omitting non-display fields.
// Cumulative time includes every record, including the Start record.
export function transformCSV(text) {
  const [headers, ...records] = parseCSV(text);
  if (!headers) return [];

  const normalizedHeaders = headers.map(header => header.trim().toLowerCase());
  const timeIndex = normalizedHeaders.indexOf('temps');
  const recordsWithIndexes = records
    .map((record, index) => ({ record, index }))
  const cumulativeTimes = timeIndex < 0
    ? []
    : calculateCumulativeTimes(records, timeIndex);

  return headers.reduce((displayRows, header, index) => {
    const field = normalizedHeaders[index];
    if (HIDDEN_FIELDS.has(field)) return displayRows;

    displayRows.push([
      FIELD_LABELS[field] || header,
      ...recordsWithIndexes.map(({ record }) => record[index] || '')
    ]);

    if (index === timeIndex) {
      displayRows.push([
        'Total time',
        ...recordsWithIndexes.map(({ index: recordIndex }) => cumulativeTimes[recordIndex])
      ]);
    }

    return displayRows;
  }, []);
}
