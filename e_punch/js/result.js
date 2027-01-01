(() => {
    const eventName = new URLSearchParams(window.location.search).get('event');
    const refresh = new URLSearchParams(window.location.search).get('refresh');

    const heading = document.getElementById('event');
    const statusElement = document.getElementById('status');
    const mainElt = document.getElementById('main');
    const downloadsElement = document.getElementById('downloads');
    const downloadUrls = new Map();

    function addXmlDownload(id, label, xml, suffix) {
        const previousUrl = downloadUrls.get(id);
        if (previousUrl) URL.revokeObjectURL(previousUrl);

        const url = URL.createObjectURL(new Blob([xml], { type: "application/xml" }));
        downloadUrls.set(id, url);

        let link = document.getElementById(id);
        if (!link) {
            link = document.createElement("a");
            link.id = id;
            downloadsElement.appendChild(link);
        }
        link.href = url;
        link.download = `${eventName}_${suffix}.xml`;
        link.textContent = label;
    }

    function formatSplitTime(seconds) {
        const rounded = Math.round(seconds);
        const hours = Math.floor(rounded / 3600);
        const minutes = Math.floor((rounded % 3600) / 60);
        const remainder = rounded % 60;
        if (hours > 0) {
            return `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
        }
        if (minutes > 0) {
            return `${minutes}:${String(remainder).padStart(2, "0")}`;
        }
        return `0:${String(remainder).padStart(2, "0")}`;
    }

    function rankRowsByTime(rows, getTime, setRank) {
        const rankedRows = rows
            .filter(row => row.category === 0 && !row.missing &&
                Number.isFinite(getTime(row)))
            .sort((a, b) => getTime(a) - getTime(b));

        let previousTime = null;
        let previousRank = 0;
        rankedRows.forEach((row, index) => {
            const time = getTime(row);
            const rank = time === previousTime ? previousRank : index + 1;
            setRank(row, rank);
            previousTime = time;
            previousRank = rank;
        });
    }

    function fastestTime(rows, getTime) {
        return rows.reduce((fastest, row) => {
            const time = getTime(row);
            return Number.isFinite(time) && time >= 0
                ? Math.min(fastest, time)
                : fastest;
        }, Infinity);
    }

    function heatmapColor(time, fastest) {
        if (!Number.isFinite(time) || !Number.isFinite(fastest)) return null;

        const green = [220, 252, 231];
        const red = [255, 255, 255]; //[250, 237, 222]; //[254, 215, 170]; //[254, 202, 202];
        const redThreshold = 1.5;
        const progress = fastest === 0
            ? (time === 0 ? 0 : 1)
            : Math.min(1, Math.max(0, (time / fastest - 1) / (redThreshold - 1)));
        const color = green.map((channel, index) =>
            Math.round(channel + (red[index] - channel) * progress)
        );
        return `rgb(${color.join(", ")})`;
    }

    function colorSplitCell(cell, time, fastest) {
        const color = heatmapColor(time, fastest);
        if (!color) return;

        cell.style.backgroundColor = color;
        if (time === fastest) cell.classList.add("detail-split-fastest");
    }

    function courseSummary(course) {
        const length = Number(textOf(course.Length));
        const controls = asArray(course.CourseControl).filter(courseControl =>
            attribute(courseControl, "type").toLowerCase() === "control"
        ).length;
        const details = [];

        if (Number.isFinite(length) && length > 0) {
            details.push(`${Number((length / 1000).toFixed(2))} km`);
        }
        if (controls > 0) {
            details.push(`${controls} ${controls === 1 ? "control" : "controls"}`);
        }

        return details.join(", ");
    }

    let nextSectionId = 0;

    function createSection(name, course, anchorId) {
        const section = document.createElement("div");
        section.className = "detail-class-result";

        const detailHeading = document.createElement("h2");
        detailHeading.id = anchorId || `result-section-${nextSectionId++}`;
        detailHeading.textContent = name;
        section.appendChild(detailHeading);

        if (course) {
            const summary = courseSummary(course);
            if (summary) {
                const detailText = document.createElement("p");
                detailText.className = "course-summary";
                detailText.textContent = summary;
                section.appendChild(detailText);
            }
        }

        const placeholder = document.createElement("p");
        placeholder.textContent = "Loading results...";
        section.appendChild(placeholder);
        mainElt.appendChild(section);

        return { section, detailHeading, placeholder };
    }

    function setSummary(participantCount, controlPunchCount) {
        const participantLabel = participantCount === 1 ? "participant" : "participants";
        const punchLabel = controlPunchCount === 1 ? "control" : "controls";
        const participantVerb = participantCount === 1 ? "has" : "have";
        const courseCount = courses.size;
        const courseLabel = courseCount === 1 ? "course" : "courses";
        statusElement.textContent =
            `${participantCount} ${participantLabel} ${participantVerb} punched ${controlPunchCount} ${punchLabel} in ${courseCount} ${courseLabel}`;

        if (courseCount > 0) {
            statusElement.append(document.createTextNode(": "));
            Array.from(courses.keys()).forEach((name, index) => {
                const section = courseSections.get(name);
                if (index > 0) statusElement.append(document.createTextNode(", "));
                const link = document.createElement("a");
                link.href = `#${section.detailHeading.id}`;
                link.textContent = name;
                statusElement.append(link);
            });
        }
        statusElement.append(document.createTextNode("."));
    }

    if (!eventName) {
        statusElement.textContent = "Missing event name";
        throw new Error('Missing event name');
    }

    // set titles
    heading.textContent = eventName.replaceAll("_", " ");
    document.title = `${eventName} results`;
    statusElement.textContent = "Loading courses...";

    const urlRes = new URL(GAPP_URL);
    urlRes.searchParams.set('action', 'resxml');
    urlRes.searchParams.set('event', eventName);
    if(refresh) urlRes.searchParams.set('refresh', refresh);

    const urlCourse = new URL(GAPP_URL);
    urlCourse.searchParams.set('action', 'coursexml');
    urlCourse.searchParams.set('event', eventName);

    const parser = new DOMParser();
    const courses = new Map();
    const courseSections = new Map();

    fetch(urlCourse)
        .then(response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        })
        .then(cou => {
            if (cou.ok === false) {
                statusElement.textContent = `Could not retrieve course description`;
                throw new Error(cou.error || 'Request failed');
            }

            addXmlDownload("course-download", "Download course XML", cou.xml, "courses");
            cou = parser.parseFromString(cou.xml, "application/xml");
            if (cou.querySelector("parsererror")) {
                throw new Error("The event courses contain invalid XML.");
            }
            cou = xmlToObj(cou.documentElement)

            mainElt.textContent = "";

            asArray(cou.RaceCourseData).forEach(raceCourseData => {
                asArray(raceCourseData.Course).forEach(course => {
                    const name = textOf(course.Name);
                    if (name) courses.set(name, course);
                });
            });

            courses.forEach((course, name) => {
                courseSections.set(name, {
                    ...createSection(name, course, name),
                    course,
                    classCount: 0
                });
            });

            statusElement.textContent = "Loading results...";
            return fetch(urlRes);
        })
        .then(response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        })
        .then(res => {
            if (res.ok === false) {
                if (res.error === "result file not in folder") {
                    courseSections.forEach(entry => {
                        entry.placeholder.textContent = "No runner arrived (yet).";
                    });
                    setSummary(0, 0);
                    return;
                }
                statusElement.textContent = `Could not retrieve results data`;
                throw new Error(res.error || 'Request failed');
            }

            addXmlDownload("result-download", "Download result XML", res.xml, "results");
            res = parser.parseFromString(res.xml, "application/xml");
            if (res.querySelector("parsererror")) {
                throw new Error("The event results contain invalid XML.");
            }
            res = xmlToObj(res.documentElement);
            statusElement.textContent = "Results loaded";

            const classResults = asArray(res.ClassResult);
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
                let sectionEntry = courseSections.get(courseName);
                if (!sectionEntry || sectionEntry.classCount > 0) {
                    sectionEntry = {
                        ...createSection(course ? className : (courseName || className), course),
                        course,
                        classCount: 0
                    };
                }
                sectionEntry.classCount++;
                sectionEntry.detailHeading.textContent = className;
                const courseSummaryText = course ? courseSummary(course) : "";
                let summaryElement = sectionEntry.section.querySelector(".course-summary");
                if (courseSummaryText) {
                    if (!summaryElement) {
                        summaryElement = document.createElement("p");
                        summaryElement.className = "course-summary";
                        sectionEntry.detailHeading.after(summaryElement);
                    }
                    summaryElement.textContent = courseSummaryText;
                } else if (summaryElement) {
                    summaryElement.remove();
                }
                const controls = course
                    ? asArray(course.CourseControl)
                        .filter(courseControl => attribute(courseControl, "type").toLowerCase() === "control")
                        .map((courseControl, index) => ({
                            code: textOf(courseControl.Control),
                            number: textOf(courseControl.MapText) || String(index + 1)
                        }))
                        .filter(control => control.code)
                    : [];

                const people = asArray(classResult.PersonResult);
                if (!people.length) {
                    sectionEntry.placeholder.textContent = "No runner arrived (yet).";
                    return;
                }

                const rows = people.map(personResult => {
                    const result = personResult.Result || {};
                    participantCount++;
                    controlPunchCount += punchCount(result);

                    const status = statusOf(result);
                    const missing = isMissing(result);
                    const valid = !missing && !status.includes("disqual") &&
                        !status.includes("didnotfinish") && !status.includes("dnf") &&
                        !status.includes("inactive") && !status.includes("notstarted") &&
                        !status.includes("cancel") && !status.includes("over");
                    const time = valid ? secondsOf(result) : null;
                    const splits = new Map();
                    asArray(result.SplitTime).forEach(split => {
                        if (attribute(split, "status").toLowerCase() === "additional") return;
                        const code = textOf(split.ControlCode);
                        if (!code) return;
                        const splitStatus = attribute(split, "status") ||
                            textOf(split.Status);
                        const splitMissing = splitStatus.toLowerCase().includes("missing");
                        const seconds = split.Time ? secondsOf({ Time: split.Time }) : null;
                        splits.set(code, {
                            missing: splitMissing,
                            cumulative: seconds
                        });
                    });

                    let category = 2;
                    if (missing) category = 1;
                    if (!valid && !missing) category = 2;
                    if (valid && time !== null) category = 0;

                    const legTimes = new Map();
                    let previousCumulative = 0;
                    let previousControlWasTimed = true;
                    controls.forEach(control => {
                        const split = splits.get(control.code);
                        if (split && split.missing) {
                            previousControlWasTimed = false;
                        } else if (split && split.cumulative !== null) {
                            const legTime = previousControlWasTimed
                                ? split.cumulative - previousCumulative
                                : null;
                            if (Number.isFinite(legTime) && legTime >= 0) {
                                legTimes.set(control.code, legTime);
                            }
                            previousCumulative = split.cumulative;
                            previousControlWasTimed = true;
                        } else {
                            previousControlWasTimed = false;
                        }
                    });

                    const finishTime = category < 2 ? secondsOf(result) : null;
                    const finishLegTime = finishTime !== null && previousControlWasTimed
                        ? finishTime - previousCumulative
                        : null;

                    return {
                        name: personName(personResult),
                        result,
                        time,
                        status,
                        category,
                        providedPosition: textOf(result.Position),
                        missing,
                        splits,
                        legTimes,
                        finishLegTime: finishLegTime !== null && finishLegTime >= 0
                            ? finishLegTime
                            : null,
                        splitRanks: new Map(),
                        legRanks: new Map()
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
                    let rank;
                    if (row.category === 0) {
                        if (/^\d+$/.test(row.providedPosition)) {
                            rank = row.providedPosition;
                        } else if (previousTime === row.time) {
                            rank = previousRank;
                        } else {
                            rank = index + 1;
                        }
                        previousRank = rank;
                        previousTime = row.time;
                    } else if (row.category === 1) {
                        rank = "NCL";
                    } else {
                        rank = shortStatus(row.status);
                    }
                    row.rank = rank;
                });

                controls.forEach(control => {
                    rankRowsByTime(
                        rows,
                        row => row.splits.get(control.code)?.cumulative,
                        (row, rank) => row.splitRanks.set(control.code, rank)
                    );
                    rankRowsByTime(
                        rows,
                        row => row.legTimes.get(control.code),
                        (row, rank) => row.legRanks.set(control.code, rank)
                    );
                });
                rankRowsByTime(
                    rows,
                    row => row.finishLegTime,
                    (row, rank) => row.finishLegRank = rank
                );
                const fastestLegTimes = new Map(controls.map(control => [
                    control.code,
                    fastestTime(rows, row => row.legTimes.get(control.code))
                ]));
                const fastestFinishLegTime = fastestTime(rows, row => row.finishLegTime);

                sectionEntry.placeholder.remove();
                const detailSection = sectionEntry.section;

                const scroll = document.createElement("div");
                scroll.className = "detail-scroll";

                const detailTable = document.createElement("table");
                detailTable.className = "detail-table";

                const detailHead = document.createElement("thead");
                const detailHeaderRow = document.createElement("tr");

                ["Rank", "Name", "Time", "Start", ...controls.map(control =>
                    `${control.number} (${control.code})`), "Finish"].forEach((label, index) => {
                        const cell = document.createElement("th");
                        cell.scope = "col";
                        if (index === 0) cell.className = "detail-rank-cell";
                        if (index === 1) cell.className = "detail-name-cell";
                        if (index === 2) cell.className = "detail-time-cell";
                        cell.textContent = index < 3 ? "" : label;
                        if (index < 3) cell.setAttribute("aria-label", label);
                        detailHeaderRow.appendChild(cell);
                    });
                detailHead.appendChild(detailHeaderRow);
                detailTable.appendChild(detailHead);

                const detailBody = document.createElement("tbody");
                rows.forEach(row => {
                    const detailRow = document.createElement("tr");

                    const rankCell = document.createElement("td");
                    rankCell.className = "detail-rank-cell";
                    rankCell.textContent = /^\d+$/.test(row.rank) ? `${row.rank}.` : row.rank;
                    detailRow.appendChild(rankCell);

                    const nameCell = document.createElement("th");
                    nameCell.scope = "row";
                    nameCell.className = "detail-name-cell";
                    nameCell.textContent = row.name;
                    nameCell.title = row.name;
                    detailRow.appendChild(nameCell);

                    const timeCell = document.createElement("td");
                    timeCell.className = "detail-time-cell";
                    timeCell.textContent = row.category === 1 ? "NCL" :
                        row.category === 0 ? formatSplitTime(row.time) :
                            shortStatus(row.status);
                    detailRow.appendChild(timeCell);

                    const startCell = document.createElement("td");
                    const startTime = textOf(row.result.StartTime);
                    const startMatch = startTime.match(/T(\d{2}:\d{2}:\d{2})/);
                    startCell.textContent = startMatch ? startMatch[1] : startTime;
                    startCell.title = startTime;
                    detailRow.appendChild(startCell);

                    controls.forEach(control => {
                        const cell = document.createElement("td");
                        const split = row.splits.get(control.code);

                        if (split && split.missing) {
                            const leg = document.createElement("span");
                            leg.className = "split-leg";
                            leg.textContent = "MP";
                            leg.title = "Missing punch";
                            cell.appendChild(leg);

                            const total = document.createElement("small");
                            total.className = "split-total";
                            total.textContent = "MP";
                            total.title = "Missing punch";
                            cell.appendChild(total);
                        } else if (split && split.cumulative !== null) {
                            const cumulative = split.cumulative;
                            const legTime = row.legTimes.get(control.code);

                            const leg = document.createElement("span");
                            leg.className = "split-leg";
                            if (Number.isFinite(legTime) && legTime >= 0) {
                                const rank = row.legRanks.get(control.code);
                                colorSplitCell(cell, legTime, fastestLegTimes.get(control.code));
                                leg.textContent = `${formatSplitTime(legTime)}${
                                    rank === undefined ? "" : ` (${rank})`
                                }`;
                                leg.title = rank === undefined
                                    ? "Leg time"
                                    : `Leg time (rank ${rank})`;
                            } else {
                                leg.textContent = "UNK";
                                leg.title = "Leg time unavailable";
                            }
                            cell.appendChild(leg);

                            const total = document.createElement("small");
                            total.className = "split-total";
                            const rank = row.splitRanks.get(control.code);
                            if (rank === 1) total.style.fontWeight = "bold";
                            total.textContent = `${formatSplitTime(cumulative)}${
                                rank === undefined ? "" : ` (${rank})`
                            }`;
                            total.title = rank === undefined
                                ? "Cumulative time"
                                : `Cumulative time (rank ${rank})`;
                            cell.appendChild(total);
                        } else {
                            const leg = document.createElement("span");
                            leg.className = "split-leg";
                            leg.textContent = "UNK";
                            leg.title = "Split time unknown";
                            cell.appendChild(leg);

                            const total = document.createElement("small");
                            total.className = "split-total";
                            total.textContent = "UNK";
                            total.title = "Cumulative time unknown";
                            cell.appendChild(total);
                        }

                        detailRow.appendChild(cell);
                    });

                    const finishCell = document.createElement("td");
                    const finishTime = row.category < 2 ? secondsOf(row.result) : null;
                    if (finishTime !== null) {
                        const legTime = row.finishLegTime;

                        const leg = document.createElement("span");
                        leg.className = "split-leg";
                        if (Number.isFinite(legTime) && legTime >= 0) {
                            const rank = row.finishLegRank;
                            colorSplitCell(finishCell, legTime, fastestFinishLegTime);
                            leg.textContent = `${formatSplitTime(legTime)}${
                                rank === undefined ? "" : ` (${rank})`
                            }`;
                            leg.title = rank === undefined
                                ? "Leg time"
                                : `Leg time (rank ${rank})`;
                        } else {
                            leg.textContent = "UNK";
                            leg.title = "Leg time unavailable";
                        }
                        finishCell.appendChild(leg);

                        const total = document.createElement("small");
                        total.className = "split-total";
                        if (row.category === 0 && String(row.rank) === "1") {
                            total.style.fontWeight = "bold";
                        }
                        total.textContent = `${formatSplitTime(finishTime)}${
                            row.category === 0 ? ` (${row.rank})` : ""
                        }`;
                        total.title = row.category === 0
                            ? `Cumulative time (rank ${row.rank})`
                            : "Cumulative time";
                        finishCell.appendChild(total);
                    }
                    detailRow.appendChild(finishCell);

                    detailBody.appendChild(detailRow);
                });

                detailTable.appendChild(detailBody);
                scroll.appendChild(detailTable);
                detailSection.appendChild(scroll);

                detailTable.style.setProperty(
                    "--rank-column-width",
                    `${detailHeaderRow.cells[0].getBoundingClientRect().width}px`
                );
                detailTable.style.setProperty(
                    "--name-column-width",
                    `${detailHeaderRow.cells[1].getBoundingClientRect().width}px`
                );
            });

            courseSections.forEach(entry => {
                if (entry.classCount === 0) {
                    entry.placeholder.textContent = "No runner arrived (yet).";
                }
            });
            setSummary(participantCount, controlPunchCount);
        })
        .catch(error => {
            if (error.message == "course file not in folder")
                statusElement.textContent = `No course information.`;
            else
                statusElement.textContent = `Unable to load results: ${error.message}`;
        });

})()


