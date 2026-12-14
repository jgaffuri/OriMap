const API_URL = 'https://script.google.com/macros/s/AKfycby7PatMGIFK4qRlvW3mP1qNtT4-21xnU07W6OBRkD8QPFc00RDQ_Te_J5mPkHt2lcXa/exec';
const TOKEN = 'EPUNCH_SECRET_2026';
const eventId = new URLSearchParams(window.location.search).get('eventId');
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

async function loadEventResults() {

  try {
    const eventData = await request({ action: 'event_results', eventId: eventId });

    console.log('Event data:', eventData);

    const eventName = eventData.event.name
    heading.textContent = eventName;
    document.title = `${eventName} results`;

    const files = eventData.files

    //const participants = {}

    files.forEach(file => {
      let a = file.name.slice(eventName.length + 1)
      a = a.split("_")
      const circuit = a[0]
      a = a.slice(1, -3);
      const runner = a.join("_")
      //participants[file.id]({ circuit, runner })

      const item = document.createElement('li');
      item.textContent = circuit + " - " + runner + " - ";
      filesList.appendChild(item);
    });

    //console.log('Participants:', participants);

    statusElement.textContent = files.length ? files.length + " participants" : 'No finisher yet.';
  } catch (error) {
    statusElement.textContent = `Unable to load files: ${error.message}`;
  }
}
loadEventResults();
