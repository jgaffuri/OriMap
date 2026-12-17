const statusElement = document.getElementById('status');
const list = document.getElementById('events');

const url = new URL(GAPP_URL);
url.searchParams.set('token', TOKEN);
url.searchParams.set('action', 'events');

fetch(url)
  .then(response => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  })
  .then(data => {
    if (data.ok === false) throw new Error(data.error || 'Request failed');
    statusElement.textContent = `${data.events.length} events`;
    data.events.forEach(event => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      const destination = new URL('result.html', window.location.href);
      destination.searchParams.set('event', event.name);
      link.href = destination.href;
      const name = document.createElement('span');
      name.textContent = event.name;
      link.appendChild(name);

      item.appendChild(link);
      list.appendChild(item);
    });
  })
  .catch(error => {
    statusElement.textContent = `Unable to load events: ${error.message}`;
  });
