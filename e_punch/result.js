const url = new URL('https://script.google.com/macros/s/AKfycby7PatMGIFK4qRlvW3mP1qNtT4-21xnU07W6OBRkD8QPFc00RDQ_Te_J5mPkHt2lcXa/exec');
const TOKEN = 'EPUNCH_SECRET_2026';


(() => {
    const eventName = new URLSearchParams(window.location.search).get('event');

    const heading = document.getElementById('event');
    const statusElement = document.getElementById('status');
    const main = document.getElementById('main');

    if (!eventName) {
        statusElement.textContent = "Missing event name";
        throw new Error('Missing event name');
    }

    // set titles
    heading.textContent = eventName;
    document.title = `${eventName} results`;
    statusElement.textContent = "Loading results...";

    url.searchParams.set('token', TOKEN);
    url.searchParams.set('action', 'resxml');
    url.searchParams.set('event', eventName);

    fetch(url)
        .then(response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        })
        .then(data => {
            if (data.ok === false) throw new Error(data.error || 'Request failed');

            statusElement.textContent = "TODO: show results";
            main.textContent = data.xml;
        })
        .catch(error => {
            statusElement.textContent = `Unable to load results: ${error.message}`;
        });

})()
