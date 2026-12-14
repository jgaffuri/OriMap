import { transformCSV } from './csv-data.js';

const appUrl = 'https://script.google.com/macros/s/AKfycby7PatMGIFK4qRlvW3mP1qNtT4-21xnU07W6OBRkD8QPFc00RDQ_Te_J5mPkHt2lcXa/exec?token=EPUNCH_SECRET_2026';
const statusElement = document.getElementById('status');
const filesElement = document.getElementById('files');

function setStatus(message, isError = false) {
  statusElement.textContent = message;
  statusElement.className = isError ? 'error' : '';
}

async function requestApi(params) {
  const url = new URL(appUrl);
  Object.entries(params).forEach(([key, value]) => {
    url.searchParams.set(key, value);
  });

  const response = await fetch(url);
  if (!response.ok) throw new Error('HTTP ' + response.status);

  const data = await response.json();
  if (!data.ok) throw new Error(data.error || 'request failed');
  return data;
}

function formatFileName(fileName) {
  const match = fileName.match(/^(.+)-([^-_]+)_([^_]+)_(\d{8}_\d{6}_\d+)\.csv$/i);
  if (!match) return fileName;

  const [, event, circuit, runner] = match;
  return event + ' — Circuit ' + circuit + ' — ' + runner;
}

function createFilePane(file) {
  const pane = document.createElement('article');
  pane.className = 'pane';

  const header = document.createElement('header');
  header.className = 'pane-header';

  const title = document.createElement('h2');
  title.textContent = formatFileName(file.name);
  header.appendChild(title);

  const content = document.createElement('div');
  content.className = 'body';
  content.textContent = 'Loading…';
  pane.append(header, content);

  return { pane, content };
}

function renderTable(displayRows) {
  const wrapper = document.createElement('div');
  wrapper.className = 'scroll';

  const table = document.createElement('table');
  const tbody = document.createElement('tbody');

  displayRows.forEach(([label, ...values]) => {
    const row = document.createElement('tr');
    const rowLabel = document.createElement('th');
    rowLabel.scope = 'row';
    rowLabel.textContent = label;
    row.appendChild(rowLabel);

    values.forEach(value => {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.appendChild(cell);
    });

    tbody.appendChild(row);
  });

  table.appendChild(tbody);
  wrapper.appendChild(table);
  return wrapper;
}

function renderFileContent(content, csv) {
  content.textContent = '';
  const displayRows = transformCSV(csv);

  if (!displayRows.length) {
    const emptyMessage = document.createElement('div');
    emptyMessage.className = 'empty';
    emptyMessage.textContent = 'This file is empty.';
    content.appendChild(emptyMessage);
    return;
  }

  content.appendChild(renderTable(displayRows));
}

async function loadFiles() {
  filesElement.textContent = '';
  setStatus('Fetching file list…');

  try {
    const { files } = await requestApi({});
    if (!files.length) {
      setStatus('No CSV files in the folder yet.');
      return;
    }

    const entries = files.map(file => ({
      file,
      ...createFilePane(file)
    }));
    entries.forEach(({ pane }) => filesElement.appendChild(pane));

    let completed = 0;
    let failed = 0;
    const updateStatus = () => setStatus(
      'Loaded ' + completed + ' of ' + entries.length + ' files' +
        (failed ? ' (' + failed + ' failed)' : '') + '.',
      failed > 0 && completed === entries.length
    );
    updateStatus();

    // Three workers limit concurrent requests to the Apps Script endpoint.
    const queue = entries.slice();
    async function loadNextFile() {
      while (queue.length) {
        const entry = queue.shift();
        try {
          const result = await requestApi({ action: 'get', fileId: entry.file.id });
          renderFileContent(entry.content, result.csv);
        } catch (error) {
          failed++;
          entry.content.className = 'body fail';
          entry.content.textContent = 'Could not load this file: ' + error.message;
        }

        completed++;
        updateStatus();
      }
    }

    await Promise.all([loadNextFile(), loadNextFile(), loadNextFile()]);
  } catch (error) {
    setStatus(
      'Error: ' + error.message +
      '. Check the URL and that the latest version is deployed.',
      true
    );
  }
}

loadFiles();
