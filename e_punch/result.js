const url = new URL('https://script.google.com/macros/s/AKfycby7PatMGIFK4qRlvW3mP1qNtT4-21xnU07W6OBRkD8QPFc00RDQ_Te_J5mPkHt2lcXa/exec');
const TOKEN = 'EPUNCH_SECRET_2026';


// convert XML to javascript object
function xmlToObj(node) {
    const obj = {};

    // Attributes
    if (node.attributes) {
        for (const attr of node.attributes) {
            obj[`@${attr.localName || attr.name}`] = attr.value;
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
        const name = child.localName || child.nodeName;
        if (obj[name] === undefined) {
            obj[name] = value;
        } else {
            if (!Array.isArray(obj[name])) obj[name] = [obj[name]];
            obj[name].push(value);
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
            if (res.querySelector("parsererror")) {
                throw new Error("The event results contain invalid XML.");
            }
            res = xmlToObj(res.documentElement)

            function asArray(value) {
                if (value === undefined || value === null) return [];
                return Array.isArray(value) ? value : [value];
            }

            function textOf(value) {
                if (value === undefined || value === null) return "";
                if (typeof value === "object") return textOf(value["#text"]);
                return String(value).trim();
            }

            function attribute(obj, name) {
                if (!obj || typeof obj !== "object") return "";
                const expected = name.toLowerCase();
                const key = Object.keys(obj).find(item =>
                    item.toLowerCase() === `@${expected}`
                );
                return key ? textOf(obj[key]) : "";
            }

            function personName(personResult) {
                const person = personResult.Person;
                const name = person && person.Name;
                if (name && typeof name === "object") {
                    const given = textOf(name.Given);
                    const family = textOf(name.Family);
                    return [given, family].filter(Boolean).join(" ") ||
                        textOf(name["#text"]) || "Unknown participant";
                }
                return textOf(name) || "Unknown participant";
            }

            function statusOf(result) {
                const status = attribute(result, "Status") ||
                    textOf(result.Status) ||
                    textOf(result.StatusText);
                return status.toLowerCase();
            }

            function isMissing(result) {
                const status = statusOf(result);
                if (status.includes("missing")) return true;

                const splitTimes = asArray(result && result.SplitTime);
                return splitTimes.some(splitTime => {
                    if (!splitTime || typeof splitTime !== "object") return false;
                    const splitStatus = attribute(splitTime, "Status") ||
                        textOf(splitTime.Status);
                    return splitStatus.toLowerCase().includes("missing");
                });
            }

            function secondsOf(result) {
                const raw = textOf(result && result.Time);
                if (!raw) return null;
                const match = raw.match(/^(\d+(?:[.,]\d+)?)$/);
                if (!match) return null;
                const value = Number(match[1].replace(",", "."));
                return Number.isFinite(value) && value >= 0 ? value : null;
            }

            function formatTime(seconds) {
                if (seconds === null) return "MP";
                const rounded = Math.round(seconds);
                const hours = Math.floor(rounded / 3600);
                const minutes = Math.floor((rounded % 3600) / 60);
                const secs = rounded % 60;
                if (hours > 0) {
                    return `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
                }
                return `${minutes}:${String(secs).padStart(2, "0")}`;
            }

            function punchCount(result) {
                if (!result) return 0;

                const splitTimes = asArray(result.SplitTime);
                if (splitTimes.length) {
                    return splitTimes.reduce((count, splitTime) => {
                        if (!splitTime) return count;
                        if (typeof splitTime === "object") {
                            const status = attribute(splitTime, "Status") ||
                                textOf(splitTime.Status);
                            if (status.toLowerCase().includes("missing")) return count;
                        }
                        return count + 1;
                    }, 0);
                }

                return asArray(result.Punch).length;
            }

            function shortStatus(status) {
                if (status.includes("didnotfinish") || status.includes("dnf")) return "DNF";
                if (status.includes("disqual")) return "DSQ";
                if (status.includes("over")) return "OT";
                if (status.includes("inactive") || status.includes("not") || status.includes("cancel")) return "DNS";
                return "—";
            }

            main.textContent = "";

            const classResults = asArray(res.ClassResult);
            let participantCount = 0;
            let controlPunchCount = 0;

            classResults.forEach(classResult => {
                const className =
                    textOf(classResult.Class && classResult.Class.Name) ||
                    textOf(classResult.Class && classResult.Class.Id) ||
                    textOf(classResult.Name) ||
                    "Class";

                const pane = document.createElement("div");
                pane.className = "class-result";

                const heading = document.createElement("h2");
                heading.textContent = className;
                pane.appendChild(heading);

                const table = document.createElement("table");
                const thead = document.createElement("thead");
                const headerRow = document.createElement("tr");
                ["Rank", "Name", "Time"].forEach(label => {
                    const header = document.createElement("th");
                    header.scope = "col";
                    header.textContent = label;
                    headerRow.appendChild(header);
                });
                thead.appendChild(headerRow);
                table.appendChild(thead);

                const tbody = document.createElement("tbody");
                const people = asArray(classResult.PersonResult);

                const rows = people.map(personResult => {
                    const result = personResult.Result || {};
                    participantCount++;
                    controlPunchCount += punchCount(result);

                    const status = statusOf(result);
                    const missing = isMissing(result);
                    const valid = !missing && !status.includes("disqual") &&
                        !status.includes("didnotfinish") && !status.includes("dnf") &&
                        !status.includes("inactive") && !status.includes("notstarted") &&
                        !status.includes("cancel");
                    const time = valid ? secondsOf(result) : null;

                    let category = 2;
                    if (missing) category = 1;
                    if (!valid && !missing) category = 2;
                    if (valid && time !== null) category = 0;

                    return {
                        name: personName(personResult),
                        time,
                        missing,
                        status,
                        category,
                        providedPosition: textOf(result.Position)
                    };
                });

                rows.sort((a, b) => {
                    if (a.category !== b.category) return a.category - b.category;
                    if (a.category === 0) return a.time - b.time;
                    if (a.category === 1) return a.name.localeCompare(b.name);
                    return a.name.localeCompare(b.name);
                });

                let previousTime = null;
                let previousRank = 0;
                rows.forEach((row, index) => {
                    const tr = document.createElement("tr");

                    let rank;
                    if (row.category === 0) {
                        if (/^\d+$/.test(row.providedPosition)) {
                            rank = row.providedPosition;
                        } else if (previousTime === row.time) {
                            rank = previousRank;
                        } else {
                            rank = index + 1;
                            previousRank = rank;
                            previousTime = row.time;
                        }
                    } else if (row.category === 1) {
                        rank = "MP";
                    } else {
                        rank = shortStatus(row.status);
                    }

                    const rankCell = document.createElement("td");
                    rankCell.textContent = rank;
                    const nameCell = document.createElement("td");
                    nameCell.textContent = row.name;
                    const timeCell = document.createElement("td");
                    timeCell.textContent = row.category === 1 ? "MP" :
                        row.category === 0 ? formatTime(row.time) :
                            shortStatus(row.status);

                    tr.append(rankCell, nameCell, timeCell);
                    tbody.appendChild(tr);
                });

                table.appendChild(tbody);
                pane.appendChild(table);
                main.appendChild(pane);
            });

            const participantLabel = participantCount === 1 ? "participant" : "participants";
            const punchLabel = controlPunchCount === 1 ? "control" : "controls";
            const participantVerb = participantCount === 1 ? "has" : "have";
            statusElement.textContent =
                `${participantCount} ${participantLabel} ${participantVerb} punched ${controlPunchCount} ${punchLabel}.`;
        })
        .catch(error => {
            statusElement.textContent = `Unable to load results: ${error.message}`;
        });

})()


