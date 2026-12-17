(() => {
    const eventName = new URLSearchParams(window.location.search).get('event');

    const heading = document.getElementById('event');
    const statusElement = document.getElementById('status');
    const main = document.getElementById('main');
    const detail = document.getElementById('detail');

    function formatSplitTime(seconds) {
        const rounded = Math.round(seconds);
        const minutes = Math.floor(rounded / 60);
        const remainder = rounded % 60;
        return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
    }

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
            detail.textContent = "";

            const classResults = asArray(res.ClassResult);
            const courses = new Map();
            asArray(cou.RaceCourseData).forEach(raceCourseData => {
                asArray(raceCourseData.Course).forEach(course => {
                    const name = textOf(course.Name);
                    if (name) courses.set(name, course);
                });
            });
            let participantCount = 0;
            let controlPunchCount = 0;

            classResults.forEach(classResult => {
                const className =
                    textOf(classResult.Class && classResult.Class.Name) ||
                    textOf(classResult.Class && classResult.Class.Id) ||
                    textOf(classResult.Name) ||
                    "Class";
                const courseName = textOf(classResult.Course && classResult.Course.Name) ||
                    className;
                const course = courses.get(courseName);
                const controls = course
                    ? asArray(course.CourseControl)
                        .filter(courseControl => attribute(courseControl, "type").toLowerCase() === "control")
                        .map((courseControl, index) => ({
                            code: textOf(courseControl.Control),
                            number: textOf(courseControl.MapText) || String(index + 1)
                        }))
                        .filter(control => control.code)
                    : [];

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
                        result,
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
                        rank = "PM";
                    } else {
                        rank = shortStatus(row.status);
                    }
                    row.rank = rank;

                    const rankCell = document.createElement("td");
                    rankCell.textContent = rank;
                    const nameCell = document.createElement("td");
                    nameCell.textContent = row.name;
                    const timeCell = document.createElement("td");
                    timeCell.textContent = row.category === 1 ? "PM" :
                        row.category === 0 ? formatTime(row.time) :
                            shortStatus(row.status);

                    tr.append(rankCell, nameCell, timeCell);
                    tbody.appendChild(tr);
                });

                table.appendChild(tbody);
                pane.appendChild(table);
                main.appendChild(pane);

                const detailSection = document.createElement("section");
                detailSection.className = "detail-class-result";

                const detailHeading = document.createElement("h3");
                detailHeading.textContent = `${className} — splits`;
                detailSection.appendChild(detailHeading);

                const scroll = document.createElement("div");
                scroll.className = "detail-scroll";

                const detailTable = document.createElement("table");
                detailTable.className = "detail-table";

                const colgroup = document.createElement("colgroup");
                ["detail-control-column", "detail-name-column", "detail-control-column",
                    "detail-start-column",
                    ...controls.map(() => "detail-control-column"),
                    "detail-finish-column"].forEach(className => {
                    const column = document.createElement("col");
                    column.className = className;
                    colgroup.appendChild(column);
                });
                detailTable.appendChild(colgroup);

                const detailHead = document.createElement("thead");
                const detailHeaderRow = document.createElement("tr");

                ["Rank", "Name", "Time", "Start", ...controls.map(control =>
                    `${control.number} (${control.code})`), "Finish"].forEach((label, index) => {
                    const cell = document.createElement("th");
                    cell.scope = "col";
                    if (index === 0) cell.className = "detail-rank-cell";
                    if (index === 1) cell.className = "detail-name-cell";
                    cell.textContent = label;
                    detailHeaderRow.appendChild(cell);
                });
                detailHead.appendChild(detailHeaderRow);
                detailTable.appendChild(detailHead);

                const detailBody = document.createElement("tbody");
                rows.forEach(row => {
                    const detailRow = document.createElement("tr");

                    const rankCell = document.createElement("td");
                    rankCell.className = "detail-rank-cell";
                    rankCell.textContent = row.rank;
                    detailRow.appendChild(rankCell);

                    const nameCell = document.createElement("th");
                    nameCell.scope = "row";
                    nameCell.className = "detail-name-cell";
                    nameCell.textContent = row.name;
                    detailRow.appendChild(nameCell);

                    const timeCell = document.createElement("td");
                    timeCell.textContent = row.category === 1 ? "PM" :
                        row.category === 0 ? formatSplitTime(row.time) :
                            shortStatus(row.status);
                    detailRow.appendChild(timeCell);

                    const startCell = document.createElement("td");
                    const startTime = textOf(row.result.StartTime);
                    const startMatch = startTime.match(/T(\d{2}:\d{2}:\d{2})/);
                    startCell.textContent = startMatch ? startMatch[1] : startTime;
                    startCell.title = startTime;
                    detailRow.appendChild(startCell);

                    const splits = new Map();
                    asArray(row.result.SplitTime).forEach(split => {
                        if (attribute(split, "status").toLowerCase() === "additional") return;
                        const code = textOf(split.ControlCode);
                        const seconds = secondsOf({ Time: split.Time });
                        if (code && seconds !== null) splits.set(code, seconds);
                    });

                    let previousCumulative = 0;
                    let previousControlWasTimed = true;
                    controls.forEach(control => {
                        const cell = document.createElement("td");
                        const cumulative = splits.get(control.code);

                        if (row.category !== 1 && cumulative !== undefined) {
                            const legTime = previousControlWasTimed
                                ? cumulative - previousCumulative
                                : null;

                            if (legTime !== null && legTime >= 0) {
                                const leg = document.createElement("span");
                                leg.className = "split-leg";
                                leg.textContent = formatSplitTime(legTime);
                                leg.title = "Leg time";
                                cell.appendChild(leg);

                                const total = document.createElement("small");
                                total.className = "split-total";
                                total.textContent = formatSplitTime(cumulative);
                                total.title = "Cumulative time";
                                cell.appendChild(total);
                            } else {
                                const total = document.createElement("small");
                                total.className = "split-total";
                                total.textContent = formatSplitTime(cumulative);
                                total.title = "Cumulative time; leg unavailable";
                                cell.appendChild(total);
                            }

                            previousCumulative = cumulative;
                            previousControlWasTimed = true;
                        } else {
                            previousControlWasTimed = false;
                        }

                        detailRow.appendChild(cell);
                    });

                    const finishCell = document.createElement("td");
                    const finishTime = secondsOf(row.result);
                    if (row.category !== 1 && finishTime !== null) {
                        const legTime = previousControlWasTimed
                            ? finishTime - previousCumulative
                            : null;

                        if (legTime !== null && legTime >= 0) {
                            const leg = document.createElement("span");
                            leg.className = "split-leg";
                            leg.textContent = formatSplitTime(legTime);
                            leg.title = "Leg time";
                            finishCell.appendChild(leg);
                        }

                        const total = document.createElement("small");
                        total.className = "split-total";
                        total.textContent = formatSplitTime(finishTime);
                        total.title = "Cumulative time";
                        finishCell.appendChild(total);
                    }
                    detailRow.appendChild(finishCell);

                    detailBody.appendChild(detailRow);
                });

                detailTable.appendChild(detailBody);
                scroll.appendChild(detailTable);
                detailSection.appendChild(scroll);
                detail.appendChild(detailSection);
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


