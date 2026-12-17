const GAPP_URL = 'https://script.google.com/macros/s/AKfycby7PatMGIFK4qRlvW3mP1qNtT4-21xnU07W6OBRkD8QPFc00RDQ_Te_J5mPkHt2lcXa/exec'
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


