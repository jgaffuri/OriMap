const API_URL = 'https://script.google.com/macros/s/AKfycby7PatMGIFK4qRlvW3mP1qNtT4-21xnU07W6OBRkD8QPFc00RDQ_Te_J5mPkHt2lcXa/exec';
const TOKEN = 'EPUNCH_SECRET_2026';
const eventId = new URLSearchParams(window.location.search).get('eventId');
const eventName = new URLSearchParams(window.location.search).get('eventName');
const heading = document.getElementById('event');
const statusElement = document.getElementById('status');
const filesList = document.getElementById('files');

function request(params) {
  const url = new URL(API_URL);
  url.searchParams.set('token', TOKEN);
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  //console.log(`Requesting ${url.href}`);
  return fetch(url).then(response => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }).then(data => {
    if (data.ok === false) throw new Error(data.error || 'Request failed');
    return data;
  });
}

// case no event specified
if (!eventName) {
  statusElement.textContent = 'No event was specified.';
} else {

  async function loadEventResults() {

    heading.textContent = eventName;
    document.title = `${eventName} results`;

    try {
      const eventData = await request({ action: 'event_results', eventId: eventId });

      const event = (Array.isArray(eventData.events) ? eventData.events : [])
        .find(entry => entry.name === eventName);
      if (!event) throw new Error(`Event "${eventName}" was not found`);

      const folderData = await request({ action: 'event', id: event.id });
      const files = Array.isArray(folderData.files) ? folderData.files : [];

      files.forEach(file => {
        const item = document.createElement('li');
        item.textContent = file.name;
        filesList.appendChild(item);
      });

      statusElement.textContent = files.length
        ? `${files.length} CSV ${files.length === 1 ? 'file' : 'files'}`
        : 'No CSV files found.';
    } catch (error) {
      statusElement.textContent = `Unable to load files: ${error.message}`;
    }
  }
  loadEventResults();
}
