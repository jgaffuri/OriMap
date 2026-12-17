const API_URL = 'https://script.google.com/macros/s/AKfycby7PatMGIFK4qRlvW3mP1qNtT4-21xnU07W6OBRkD8QPFc00RDQ_Te_J5mPkHt2lcXa/exec';
const TOKEN = 'EPUNCH_SECRET_2026';
const eventName = new URLSearchParams(window.location.search).get('event');
const heading = document.getElementById('event');
const statusElement = document.getElementById('status');
const filesList = document.getElementById('files');



heading.textContent = eventName;
document.title = `${eventName} results`;
statusElement.textContent = "TODO: Load and show results for " + eventName;

