const url = new URL('https://script.google.com/macros/s/AKfycby7PatMGIFK4qRlvW3mP1qNtT4-21xnU07W6OBRkD8QPFc00RDQ_Te_J5mPkHt2lcXa/exec');
const TOKEN = 'EPUNCH_SECRET_2026';


// convert XML to javascript object
function xmlToObj(node) {
    const obj = {};

    // Attributes
    if (node.attributes) {
        for (const attr of node.attributes) {
            obj[`@${attr.name}`] = attr.value;
        }
    }

    // Children
    const elements = [...node.children];
    if (elements.length === 0) {
        const text = node.textContent.trim();
        return Object.keys(obj).length ? { ...obj, "#text": text } : text;
    }

    for (const child of elements) {
        const value = xmlToObj(child);
        if (obj[child.nodeName] === undefined) {
            obj[child.nodeName] = value;
        } else {
            if (!Array.isArray(obj[child.nodeName])) obj[child.nodeName] = [obj[child.nodeName]];
            obj[child.nodeName].push(value);
        }
    }
    return obj;
}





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

            statusElement.textContent = "Results loaded";

            //parse xml data
            const parser = new DOMParser();
            let res = parser.parseFromString(data.xml, "application/xml");
            res = xmlToObj(res.documentElement)

            // TODO: orienteering event results are described in the "res" variable. The format is based on IOF-XML standard which was transformed into a javascript object with xmlToObj function.
            // I need to show the content of this result in the div id="main". If the structure of res is too combersome, feel free to adapt the xmlToObj function if necessary.
            // there should be one sub-div per ClassResult.
            // for each ClassResult, show a summary only: the ranking with the participants ordered by ranking (from faster to slower of course). Each row should contain the name of the runner, then its total time. The participants with at least a missing control should be shown in the end with "MP" instead of their time, for Missing Point.
            // implement standard way to present orienteering event results.
            // show these summaries for all ClassResult.

            // TODO: show in the status the total number of participants XXX and the total number of control punches YYY.
            statusElement.textContent = "XXX participants have punched YYY controls.";
        })
        .catch(error => {
            statusElement.textContent = `Unable to load results: ${error.message}`;
        });

})()


