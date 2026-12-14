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
      const link = document.createElement('a');
      const destination = new URL('result.html', window.location.href);
      destination.searchParams.set('eventName', event.name);
      destination.searchParams.set('eventId', event.id);
      link.href = destination.href;
      const name = document.createElement('span');
      name.textContent = event.name;
      link.appendChild(name);

      if (event.created) {
        const created = new Date(event.created);
        if (!Number.isNaN(created.getTime())) {
          const date = document.createElement('time');
          date.dateTime = created.toISOString();
          date.textContent = ` — ${new Intl.DateTimeFormat(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
          }).format(created)}`;
          link.appendChild(date);
        }
      }

      item.appendChild(link);
      list.appendChild(item);
    });
  })
  .catch(error => {
    const item = document.createElement('li');
    item.textContent = `Unable to load events: ${error.message}`;
    list.appendChild(item);
  });
