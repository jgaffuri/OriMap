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

    const urlRes = new URL(GAPP_URL);
    urlRes.searchParams.set('token', TOKEN);
    urlRes.searchParams.set('action', 'resxml');
    urlRes.searchParams.set('event', eventName);

    const urlCourse = new URL(GAPP_URL);
    urlCourse.searchParams.set('token', TOKEN);
    urlCourse.searchParams.set('action', 'coursexml');
    urlCourse.searchParams.set('event', eventName);

    Promise.all([
        fetch(urlRes).then(response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        }),
        fetch(urlCourse).then(response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        }),
    ])
        .then(([res, cou]) => {
            if (res.ok === false) throw new Error(res.error || 'Request failed');
            if (cou.ok === false) throw new Error(cou.error || 'Request failed');

            statusElement.textContent = "Results loaded";

            //parse xml data
            const parser = new DOMParser();

            res = parser.parseFromString(res.xml, "application/xml");
            if (res.querySelector("parsererror")) {
                throw new Error("The event results contain invalid XML.");
            }
            res = xmlToObj(res.documentElement)

            cou = parser.parseFromString(cou.xml, "application/xml");
            if (cou.querySelector("parsererror")) {
                throw new Error("The event courses contain invalid XML.");
            }
            cou = xmlToObj(cou.documentElement)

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


