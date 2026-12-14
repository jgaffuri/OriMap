const url = new URL('https://script.google.com/macros/s/AKfycby7PatMGIFK4qRlvW3mP1qNtT4-21xnU07W6OBRkD8QPFc00RDQ_Te_J5mPkHt2lcXa/exec');
url.searchParams.set('token', 'EPUNCH_SECRET_2026');
url.searchParams.set('action', 'events');

const list = document.getElementById('events');

fetch(url)
  .then(response => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  })
  .then(data => {
    if (data.ok === false) throw new Error(data.error || 'Request failed');
    (Array.isArray(data.events) ? data.events : []).forEach(event => {
      const item = document.createElement('li');
      item.textContent = event.name;
      list.appendChild(item);
    });
  })
  .catch(error => {
    const item = document.createElement('li');
    item.textContent = `Unable to load events: ${error.message}`;
    list.appendChild(item);
  });
