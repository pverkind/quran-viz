/*
App to explore Quran reuse in the OpenITI corpus

Issues:
  * sura and aya views: each ngram that is more than once in the Quran is displayed only once
  * suspicious colour scheme for the sub-aya levels: always light in the beginning, dark at the end...
  * 
*/

// file and folder paths:
const release = "2023_1_8";
const quranTextFp = "resources/quran-simple.txt";
const dataFolder = "data";
// the names of the suras (the name of sura 1 is the first element):
const SURA_NAMES = [
    "الفاتحة", "البقرة", "آل عمران", "النساء", "المائدة", "الأنعام", "الأعراف", "الأنفال",
    "التوبة", "يونس", "هود", "يوسف", "الرعد", "إبراهيم", "الحجر", "النحل",
    "الإسراء", "الكهف", "مريم", "طه", "الأنبياء", "الحج", "المؤمنون", "النور",
    "الفرقان", "الشعراء", "النمل", "القصص", "العنكبوت", "الروم", "لقمان", "السجدة",
    "الأحزاب", "سبأ", "فاطر", "يس", "الصافات", "ص", "الزمر", "غافر",
    "فصلت", "الشورى", "الزخرف", "الدخان", "الجاثية", "الأحقاف", "محمد", "الفتح",
    "الحجرات", "ق", "الذاريات", "الطور", "النجم", "القمر", "الرحمن", "الواقعة",
    "الحديد", "المجادلة", "الحشر", "الممتحنة", "الصف", "الجمعة", "المنافقون", "التغابن",
    "الطلاق", "التحريم", "الملك", "القلم", "الحاقة", "المعارج", "نوح", "الجن",
    "المزمل", "المدثر", "القيامة", "الإنسان", "المرسلات", "النبأ", "النازعات", "عبس",
    "التكوير", "الانفطار", "المطففين", "الانشقاق", "البروج", "الطارق", "الأعلى", "الغاشية",
    "الفجر", "البلد", "الشمس", "الليل", "الضحى", "الشرح", "التين", "العلق",
    "القدر", "البينة", "الزلزلة", "العاديات", "القارعة", "التكاثر", "العصر", "الهمزة",
    "الفيل", "قريش", "الماعون", "الكوثر", "الكافرون", "النصر", "المسد", "الإخلاص",
    "الفلق", "الناس",
];
const allStatsFp = `${dataFolder}/@quran_data_stats_all_${release}.tsv`;

// buttons:
const resetBtn = document.getElementById("resetFiltersBtn");
d3.select("#intro").html(`Explore verbatim citations of the Quran in the <a href="https://openiti.org/projects/OpenITI%20Corpus.html" target="_blank" rel="noopener">OpenITI corpus</a> (release ${release.replaceAll("_", ".")}).`);
resetBtn.addEventListener("click", event => {
    event.preventDefault();      // (the button is in the heading of the card: a click there would otherwise open or close the card)
    event.stopPropagation();
    resetFilters();
});
const resetAllBtn = document.getElementById("resetAllBtn");
resetAllBtn.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    resetAll();
});
// a click on the title of the page goes back to the start: as "Reset all", but also the sura-level bar plot, with nothing selected
document.getElementById("titleLink").addEventListener("click", event => {
    event.preventDefault();
    document.getElementById("suraVizBtn").checked = true;
    document.getElementById("barPlotBtn").checked = true;
    removeAllGraphs();             // (forgets the selected sura and verse and the table)
    setLocationSelects("", "");
    resetAll();                    // (draws the graphs again)
});
d3.selectAll('input[name="plotType"]').on("change", () => updateVisuals());
// compare by century or by genre (one of them): by genre needs other counts (see computeQdata)
d3.selectAll("#compareCentury, #compareGenre").on("change", function() {
    if (this.checked) {
        document.getElementById(this.id === "compareGenre" ? "compareCentury" : "compareGenre").checked = false;
    }
    updateCorpusToggle();
    updateData();
});
// numbers per million words of the genre or century (only when comparing)
d3.selectAll('input[name="corpus"]').on("change", corpusSizeChanged);
d3.selectAll('input[name="locations"]').on("change", () => updateData());
d3.selectAll('input[name="frequent"]').on("change", frequentModeChanged);
d3.selectAll('input[name="ellipsis"]').on("change", () => updateData());
d3.select("#searchInput").on("change", applySearch);
d3.selectAll('input[name="numbers"]').on("change", () => updateVisuals());
const suraVizBtn = document.getElementById("suraVizBtn");
suraVizBtn.addEventListener("click", buildSuraLevelViz);
const ayaVizBtn = document.getElementById("ayaVizBtn");
ayaVizBtn.addEventListener("click", buildAyaLevelViz);
const tableVizBtn =  document.getElementById("tableVizBtn");
tableVizBtn.addEventListener("click", buildTableViz);

// global variables, to be filled in asynchronously:
var maxAyaY, qdata, ngrams, statsPromise;
var ayaTextD = new Object();         // sura.aya: aya text
var ayaTokenIndexD = new Object();   // sura.aya: running aya number
var qTokensD = new Object();         // token index in Quran: [token, sura.aya.ayatokindex]
var qTokenIndexD = new Object();     // sura.aya.ayatokindex: token index in Quran
var repeatedNgramsD = new Object();  // key of the first appearance of an ngram: keys of the other appearances
var repeatedLookupD = new Object();  // key of each appearance of a repeated ngram: key of its first appearance
var repeatedNgramsReady;             // promise: the repeated ngrams have been loaded
var quranRanges;                     // first and last token index of each verse and sura (see buildRanges)
var ngramsPromise;                   // promise: the quotations of @ngrams_count have been loaded
var selectionCounter = 0;            // to ignore the result of an older selection if the user has clicked again


function setupFilters() {
    d3.selectAll("#centuryInputMin, #centuryInputMax, #yearInputMin, #yearInputMax, #suraInputMin, #suraInputMax, #ayaInputMin, #ayaInputMax, #lenInputMin, #lenInputMax")
        .on("change", function() {
            console.log(this.id+" VALUE CHANGED!");
            updateVisuals();
        });
}

function resetFilters(){
    console.log("Resetting filters")
    document.getElementById("centuryInputMin").value = 1;
    document.getElementById("centuryInputMax").value = 15;
    document.getElementById("yearInputMin").value = 1;
    document.getElementById("yearInputMax").value = 1450;
    document.getElementById("suraInputMin").value = 1;
    document.getElementById("suraInputMax").value = 114;
    document.getElementById("ayaInputMin").value = 1;
    document.getElementById("ayaInputMax").value = 286;
    document.getElementById("lenInputMin").value = 1;
    document.getElementById("lenInputMax").value = 80000;   // (more than the number of words of the Qurʾān: no limit)
    document.getElementById("searchInput").value = "";
    setAllGenres(true);
    // (the other settings that are listed with the active filters:)
    document.getElementById("includeEllipsisBtn").checked = true;
    document.getElementById("perMillionBtn").checked = false;
    d3.select("#corpusStatus").text("");
    if (document.getElementById("excludeFrequentBtn").checked) {
        document.getElementById("includeFrequentBtn").checked = true;
        d3.select("#frequentPanel").style("display", "none");
        d3.select("#frequentStatus").text("");
        excluded = new Set();
        excludedVersion++;
    }
    // the list of frequent quotations: the default number and choice, the next time that it is shown
    frequentList = null;
    frequentChoice = new Set();
    frequentCollapsed = false;

    applySearch()   // (draws the graphs again)
}

/* Reset the filters and all the settings of the card "Filters and Settings".
   (The level (sura, verse or quotation) and bar plot / heat map are not in that card: they do not change) */
function resetAll() {
    document.getElementById("compareCentury").checked = false;
    document.getElementById("compareGenre").checked = false;
    document.getElementById("absoluteBtn").checked = true;
    document.getElementById("allLocationsBtn").checked = true;
    resetFilters();   // (draws the graphs again)
}

/* Whether a setting that "Reset filters" does not change differs from its default */
function settingsChanged() {
    return comparingGroups() || !document.getElementById("absoluteBtn").checked || !document.getElementById("allLocationsBtn").checked;
}

/* Right and left arrow: the next or previous sura or verse of the graph in which a bar was clicked last;
   up and down arrow: the sura or verse with the next higher or lower number of citations; Enter: select it */
var keyContainer = null;   // the graph in which a bar was clicked last
var keyNavigators = {};    // container of a graph: {move(step), select()} (see createScatterPlot)
document.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter"].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
    }
    // (the keys keep their normal use in the fields, dropdowns, buttons and links)
    if (event.target.closest && event.target.closest("input, select, textarea, button, a, summary")) {
        return;
    }
    const navigator = keyNavigators[keyContainer];
    if (!navigator || !document.querySelector(`${keyContainer} svg`)) {
        return;
    }
    event.preventDefault();
    if (event.key === "Enter") {
        navigator.select();
    } else {
        const step = (event.key === "ArrowRight" || event.key === "ArrowUp") ? 1 : -1;
        navigator.move(step, event.key === "ArrowUp" || event.key === "ArrowDown");
    }
});
// a click outside the graphs gives the arrow keys their normal use again (scrolling the page):
document.addEventListener("click", event => {
    if (!event.target.closest("#scatter1, #scatter2")) {
        if (keyNavigators[keyContainer]) {
            keyNavigators[keyContainer].clear();
        }
        keyContainer = null;
    }
}, true);

function removeAllGraphs(){
    d3.select("#timeline").html("").style("display", "none");
    d3.selectAll("#plotToggle, #compareToggle, #numbersToggle, #locationsToggle").classed("disabled", tableVizBtn.checked);   // (bar plot or heat map: not for the table)
    updateCorpusToggle();
    d3.selectAll("#scatter1 svg, #scatter2 svg, .nodata, .graph-controls").remove();
    verseSelectors = {};
    d3.select("#ayaTextDiv").html("");
    currentAyaKey = null;
    heatmapVerse = null;
    selectedWord = null;
    verseSura = null;
    tableSelection = null;
    highlightedSura = null;
    highlightedVerse = null;
    suraLocked = false;
    heatmapLocked = false;
    selectionCounter++;   // (ignore a table that is still loading)
    closeEditionPopup();
    d3.select("#table div").remove();
}

/* Filter rows by century, year, sura and aya.
   ignore: {sura: true, aya: true}: do not use the sura / aya filter
   (the aya filter only affects the graphs of verses: not the graph of suras, nor the quotations of a verse) */
function filterArray(data, ignore = {}) {
    if (!data) {
        return [];   // (the data is still loading)
    }
    const centuryMin = +d3.select("#centuryInputMin").property("value");
    const centuryMax = +d3.select("#centuryInputMax").property("value");
    const yearMin = +d3.select("#yearInputMin").property("value");
    const yearMax = +d3.select("#yearInputMax").property("value");
    const suraMin = +d3.select("#suraInputMin").property("value");
    const suraMax = +d3.select("#suraInputMax").property("value");
    const ayaMin = +d3.select("#ayaInputMin").property("value");
    const ayaMax = +d3.select("#ayaInputMax").property("value");
    const lenMin = +d3.select("#lenInputMin").property("value");
    const lenMax = +d3.select("#lenInputMax").property("value");

    console.log("Number of rows before filtering: "+ data.length);

    const filteredData = data.filter(d =>
        d.century >= centuryMin && d.century <= centuryMax &&
        d.year >= yearMin && d.year <= yearMax &&
        (ignore.sura || (d.sura >= suraMin && d.sura <= suraMax)) &&
        (ignore.aya || (d.aya >= ayaMin && d.aya <= ayaMax))
    );
    console.log("Number of rows after filtering: "+ filteredData.length);
    return filteredData; 
}

/* The key of the data of the graphs (see computeQdata) */
function dataKey(allLocations) {
    return `${allLocations}|${search ? search.term : ""}|${excluded.size ? excludedVersion : ""}|${ignoreImplicit()}|${genreKey()}|${compareGenre()}`;
}

var genreChoice = new Set();   // the genres that are selected (letters, and "NA"): all of them at the start (see below); none: no texts
var genreOrder = [];           // the genres (letters, and "NA") in the order of the buttons (see below)
var genreNames = {};           // letter: the name of the genre ("[H] historical (tawāriḫ)": "historical")

/* The name of a genre in the graphs (the letter if the names are not known) */
function genreName(letter) {
    return letter === "NA" ? "not known" : (genreNames[letter] || letter);
}

/* Whether the graphs compare the genres: the rows of the data then have a genre (see computeQdata) */
function compareGenre() {
    return document.getElementById("compareGenre").checked;
}

/* The genre filter: a Set with the selected genres, or null if all genres are selected (no filtering at all:
   also texts with a genre that has no button are then used) */
function activeGenres() {
    return (genreOrder.length === 0 || genreChoice.size >= genreOrder.length) ? null : genreChoice;
}

function genreKey() {
    const active = activeGenres();
    return active ? "g:" + Array.from(active).sort().join("") : "";
}

/* Select all genres or none (the buttons and genreChoice; the graphs are not updated) */
function setAllGenres(selectAll) {
    genreChoice = new Set(selectAll ? genreOrder : []);
    d3.selectAll("#genreToggle input").property("checked", selectAll);
}

/* Build the genre buttons from resources/@genres.json (the toolbar stays hidden if the file is not there) */
d3.json("resources/@genres.json").then(genres => {
    const toolbar = d3.select("#genreToggle");
    const letters = Object.keys(genres).sort((a, b) => (a.charCodeAt(0) > 127) - (b.charCodeAt(0) > 127) || (a < b ? -1 : 1));
    for (const letter of [...letters, "NA"]) {
        const label = letter === "NA" ? "genre not known" : genres[letter].label;
        const id = `genre${letters.indexOf(letter)}Btn`;
        toolbar.append("input").attr("type", "checkbox").attr("id", id).attr("value", letter).property("checked", true)
            .on("change", function() {
                if (this.checked) { genreChoice.add(letter); } else { genreChoice.delete(letter); }
                updateData();
            });
        toolbar.append("label").attr("for", id).attr("title", label).text(letter);
    }
    // the buttons to select or deselect all genres (after the genres):
    toolbar.append("button").attr("type", "button").attr("class", "genre-all").text("select all").attr("title", "Select all genres")
        .on("click", () => { setAllGenres(true); updateData(); });
    toolbar.append("button").attr("type", "button").attr("class", "genre-none").text("deselect all").attr("title", "Deselect all genres: useful if you want to select only a few genres (deselect all, then click on the genres that you want)")
        .on("click", () => { setAllGenres(false); updateData(); });
    toolbar.style("display", null);
    genreOrder = [...letters, "NA"];
    genreChoice = new Set(genreOrder);   // (all genres are selected at the start)
    for (const letter of letters) {
        // (without the letter and the Arabic term between brackets)
        genreNames[letter] = genres[letter].label.replace(/^\[.+?\]\s*/, "").replace(/\s*\(.*\)\s*$/, "");
    }
    d3.select("#compareGenre").property("disabled", false);
    // the names of the genres (for a touch screen, where the tooltips of the letters cannot be seen): see #genreLegend in index.html
    const legend = d3.select("#genreLegend");
    for (const letter of genreOrder) {
        const item = legend.append("span");
        item.append("b").text(letter);
        item.append("span").text(` ${genreName(letter)}`);
    }
}).catch(() => console.warn("resources/@genres.json was not found: no genre filter."));

/* Whether the words that an ellipsis only indicates (not cited in the text) are left out of the counts */
function ignoreImplicit() {
    return document.getElementById("ignoreEllipsisBtn").checked;
}

/* Whether the graphs show the stats file (the quotations at their first location, without any other settings) */
function showsStatsFile(allLocations) {
    return !allLocations && !search && excluded.size === 0 && !ignoreImplicit() && !activeGenres() && !compareGenre();
}

/* The data of the graphs: the quotations at their first location in the Qurʾān (the stats file),
   or (if "all locations" is checked and/or there is a search term, and the data is ready) the data of computeQdata */
function currentQdata() {
    const allLocations = document.getElementById("allLocationsBtn").checked;
    if (showsStatsFile(allLocations)) {
        return qdata;
    }
    return qdataCache.get(dataKey(allLocations)) || qdata;
}

/* Count the quotations (at all their locations in the Qurʾān or only at the first location), without extra data files:
   the quotations of @ngrams_count (their first location) and the dictionary of the repeated ngrams.
   If there is a search term, only the quotations that contain the term are counted.
   Returns a promise; the rows [{century, year, sura, aya, sura_aya, count}, ...] (like the stats file) are in qdataCache */
function computeQdata(allLocations) {
    const key = dataKey(allLocations);
    const current = search;
    const excludedNow = excluded;
    const ignoreNow = ignoreImplicit();
    const genreNow = activeGenres() && new Set(activeGenres());   // (null: all genres)
    const byGenre = compareGenre();
    return Promise.all([loadNgrams(), repeatedNgramsReady]).then(([rows]) => {
        if (qdataCache.has(key)) {
            return;
        }
        let used = current ? rows.filter(d => current.contains(d.start_token, d.end_token)) : rows;
        if (genreNow) {
            used = used.filter(d => matchesGenre(d.genre, genreNow));
        }
        if (excludedNow.size) {
            used = used.filter(d => !isExcludedQuotation(excludedNow, qTokensD, repeatedLookupD, d.start_token, d.end_token));
        }
        const toRows = (counts, genre) => Array.from(counts, ([id, count]) => {
            const year = Math.floor(id / 10000);
            const sura_aya = ayaKeys[id % 10000];
            const [sura, aya] = sura_aya.split(".");
            return {century: Math.ceil(year / 100), year, sura: +sura, aya: +aya, sura_aya, count, genre};
        });
        const count = rowsToCount => countByVerse(rowsToCount, qTokensD, qTokenIndexD, repeatedNgramsD, verseOfToken, allLocations, current, ignoreNow);
        if (!byGenre) {
            qdataCache.set(key, toRows(count(used)));
        } else {
            // the rows of each genre: a text of several genres is in the rows of each of them
            // (the selected genres only, if not all are selected):
            const ofGenre = new Map();
            for (const d of used) {
                const letters = (d.genre && d.genre !== "NA") ? Array.from(d.genre) : ["NA"];
                for (const letter of letters) {
                    if (!genreNow || genreNow.has(letter)) {
                        if (!ofGenre.has(letter)) {
                            ofGenre.set(letter, []);
                        }
                        ofGenre.get(letter).push(d);
                    }
                }
            }
            qdataCache.set(key, Array.from(ofGenre, ([letter, genreRows]) => toRows(count(genreRows), letter)).flat());
        }
        while (qdataCache.size > 3) {   // (keep the data of the last settings: it is big)
            qdataCache.delete(qdataCache.keys().next().value);
        }
    });
}

/* Show a message next to the settings for the locations; a message that ends with "..." (the data is loading)
   also shows the spinner above the graphs */
function setLoading(message) {
    d3.select("#locationsStatus").text(message);
    d3.select("#graphSpinner").style("display", message.endsWith("...") ? null : "none");
}

/* The user has changed the first location / all locations, or the search term: get the data and draw the graphs */
function updateData() {
    showActiveFilters();
    const allLocations = document.getElementById("allLocationsBtn").checked;
    const status = {text: setLoading};
    const key = dataKey(allLocations);
    if (showsStatsFile(allLocations) && !qdata) {
        status.text("Loading the data of the first locations...");
        loadStats()
            .then(() => {
                if (key === dataKey(document.getElementById("allLocationsBtn").checked)) {
                    status.text("");
                    updateVisuals();
                }
            })
            .catch(error => { console.error(error); status.text("The counts could not be loaded."); });
    } else if (showsStatsFile(allLocations) || qdataCache.has(key)) {
        status.text("");
        updateVisuals();
    } else {
        status.text(search ? "Searching..." : ((excluded.size || ignoreImplicit()) && !allLocations ? "Counting..." : "Counting at all locations..."));
        computeQdata(allLocations)
            .then(() => {
                if (key === dataKey(document.getElementById("allLocationsBtn").checked)) {   // (the user has not changed the settings again)
                    status.text("");
                    updateVisuals();
                }
            })
            .catch(error => { console.error(error); status.text("The counts could not be loaded."); });
    }
}

/* The most frequently cited quotations (merged: the same quotation in different places is one quotation):
   [{key, count}, ...], the most frequent first. Returns a promise. */
function loadFrequentList() {
    return Promise.all([loadNgrams(), repeatedNgramsReady]).then(([rows]) => {
        if (!frequentList) {
            frequentAll = mergeQuotations(rows, qTokensD, repeatedLookupD);   // (sorted by frequency)
            frequentList = frequentAll.slice(0, N_FREQUENT);
            frequentChoice = new Set(frequentList.map(q => q.key));   // (all of them are excluded to begin with)
        }
        return frequentList;
    });
}

/* The user has chosen another number of frequent quotations for the list.
   The quotations that were in the list keep their checkbox; the quotations that are added are checked (excluded) */
function setFrequentCount(n) {
    n = Math.max(1, Math.min(Math.round(n) || N_FREQUENT, MAX_FREQUENT, frequentAll.length));
    const before = new Set(frequentList.map(q => q.key));
    frequentList = frequentAll.slice(0, n);
    frequentChoice = new Set(frequentList.filter(q => !before.has(q.key) || frequentChoice.has(q.key)).map(q => q.key));
    drawFrequentPanel();
}

/* The user has changed the frequent quotations that are excluded: draw everything again */
function frequentChanged() {
    const exclude = document.getElementById("excludeFrequentBtn").checked;
    excluded = exclude ? new Set(frequentChoice) : new Set();
    excludedVersion++;
    d3.select("#frequentStatus").text(exclude ? `${excluded.size} excluded` : "");
    updateData();
}

/* The list of the frequent quotations with a checkbox for each of them (a checked quotation is excluded) */
function drawFrequentPanel() {
    const panel = d3.select("#frequentPanel");
    panel.html("");
    // the card can be minimized: the heading stays (like the card with the filters and settings: a click on it opens or closes the card)
    const details = panel.append("details").attr("class", "frequent-details");
    if (!frequentCollapsed) {
        details.attr("open", "");
    }
    const summary = details.append("summary").attr("title", "Click to show or hide the list");
    summary.append("strong").text("Most frequently cited quotations");
    const note = summary.append("span").attr("class", "frequent-note");   // ("the choice has not been applied", if minimized)
    const body = details.append("div").attr("class", "frequent-body");
    details.on("toggle", () => {
        frequentCollapsed = !details.property("open");
        showNote();
    });
    const intro = body.append("p").attr("class", "frequent-intro");
    intro.append("span").text("The ");
    intro.append("input").attr("type", "number").attr("id", "frequentCountInput").attr("min", 1)
        .attr("max", Math.min(MAX_FREQUENT, frequentAll.length)).attr("value", frequentList.length).style("width", "5em")
        .attr("title", "The number of frequent quotations in the list (the most frequently cited ones)")
        .on("change", function() { setFrequentCount(+this.value); })
        // (a number field that has the focus changes its value when the mouse wheel is used above it, for example when
        // the user scrolls the page after typing a number: the number would change by one without the user noticing)
        .on("wheel", function() { this.blur(); });
    intro.append("span").text(` most frequently cited quotations. A checked quotation is excluded from the graphs and tables (click on "apply" after you have changed the choice):`);
    const buttons = body.append("p");
    // (the graphs are only drawn again after a click on the button "apply": that takes a while)
    const applyBtn = buttons.append("button").attr("type", "button").attr("id", "applyFrequentBtn").property("disabled", true)
        .on("click", () => {
            frequentChanged();
            markPending();
        });
    // the choice has not been applied if it is not the same as the quotations that are excluded now:
    const isPending = () => frequentChoice.size !== excluded.size || Array.from(frequentChoice).some(key => !excluded.has(key));
    const markPending = () => {
        applyBtn.property("disabled", !isPending());   // (greyed out if there is nothing to apply)
        showNote();
    };
    // (a minimized card does not show the button "apply": it says that the choice has not been applied)
    function showNote() {
        note.text(frequentCollapsed && isPending() ? "(the choice has not been applied: expand the card and click on apply)" : "");
    }
    const setAll = value => {
        frequentChoice = value ? new Set(frequentList.map(q => q.key)) : new Set();
        panel.selectAll("input.frequent-check").property("checked", value);
        markPending();
    };
    buttons.append("button").attr("type", "button").text("check all").on("click", () => setAll(true));
    buttons.append("button").attr("type", "button").text("uncheck all").on("click", () => setAll(false));
    applyBtn.text("apply");
    buttons.node().append(applyBtn.node());   // (the button to apply is the last one)
    const table = body.append("div").attr("class", "frequent-list").append("table").attr("dir", "rtl");
    frequentList.forEach(q => {
        const ngram = parseQuotationKey(q.key, qTokenIndexD);
        const text = quranTextFromIndices(ngram.start, ngram.end);
        const row = table.append("tr");
        row.append("td").append("input").attr("type", "checkbox").attr("class", "frequent-check")
            .property("checked", frequentChoice.has(q.key))
            .on("change", function() {
                if (this.checked) { frequentChoice.add(q.key); } else { frequentChoice.delete(q.key); }
                markPending();
            });
        row.append("td").attr("class", "arabic").attr("title", text).text(text.length > 90 ? text.slice(0, 90) + "..." : text);
        row.append("td").attr("dir", "ltr").text(q.count);
    });
    markPending();   // (the choice can differ from the excluded quotations after the number has changed)
}

/* The user has chosen to include or exclude the frequent quotations */
function frequentModeChanged() {
    const exclude = document.getElementById("excludeFrequentBtn").checked;
    const panel = d3.select("#frequentPanel");
    if (!exclude) {
        panel.style("display", "none");
        frequentChanged();
        return;
    }
    d3.select("#frequentStatus").text("Loading...");
    loadFrequentList().then(() => {
        frequentChanged();   // (before the list is drawn: the button "apply" compares the choice with the excluded quotations)
        drawFrequentPanel();
        panel.style("display", null);
    }).catch(error => { console.error(error); d3.select("#frequentStatus").text("The list could not be loaded."); });
}

/* The user has typed a search term: search it in the text of the Qurʾān */
function applySearch() {
    const term = normaliseArabic(document.getElementById("searchInput").value).replace(/\s+/g, " ").trim();
    search = term ? buildSearch(term, normTokens) : null;
    const status = d3.select("#searchStatus");
    if (!search) {
        status.text("");
    } else if (search.occurrences.length === 0) {
        status.text("not found");
    } else {
        const nVerses = new Set(search.occurrences.map(o => verseOfToken[o.first])).size;
        status.text(`${search.occurrences.length} times in ${nVerses} verses`);
    }
    updateData();
}

function updateVisuals() {
    showActiveFilters();
    // the verse (or its heat map, and the selected word) that is shown stays visible, with the new filters:
    const keep = {
        html: d3.select("#ayaTextDiv").html(),
        verse: currentAyaKey, heatmapVerse, selectedWord, locked: heatmapLocked, verseSura,
        highlightedSura, highlightedVerse, suraLocked, tableSelection
    };
    removeAllGraphs();
    if (keep.verse && !tableVizBtn.checked) {
        if (keep.heatmapVerse) {
            d3.select("#ayaTextDiv").html(keep.html);   // (until the heat map is drawn again)
        } else {
            showAya(keep.verse);   // (the text of the verse, with the words of the search term)
        }
        currentAyaKey = keep.verse;
        heatmapVerse = keep.heatmapVerse;
        selectedWord = keep.selectedWord;
        heatmapLocked = keep.locked;
    }
    if (!tableVizBtn.checked) {
        // the selected sura and verse stay highlighted in the graphs:
        highlightedSura = keep.highlightedSura;
        highlightedVerse = keep.highlightedVerse;
        suraLocked = keep.suraLocked;
    }

    const suraMin = +d3.select("#suraInputMin").property("value");
    const suraMax = +d3.select("#suraInputMax").property("value");

    if (suraVizBtn.checked) {
        // the graph of suras ignores the aya filter:
        createScatterPlot("#scatter1", filterArray(currentQdata(), {aya: true}), "sura", "count", "Suras", null, 400);
        // the verses of the sura that the user has selected (or of the only sura that the filter allows):
        const sura = (suraMin == suraMax) ? suraMin : keep.verseSura;
        if (sura && sura >= suraMin && sura <= suraMax) {
            verseSura = sura;
            createScatterPlot("#scatter2", filterArray(timelineIndex(currentQdata()).bySura.get(+sura) || []), "aya", "count", "Verses", sura, 400);
        }
    } else if (ayaVizBtn.checked){
        createScatterPlot("#scatter1", filterArray(currentQdata()), "sura_aya", "count", "All Verses", null, 800);
    } else if (tableVizBtn.checked){
        buildTableViz();
    }

    if (keep.heatmapVerse && !tableVizBtn.checked) {
        showAyaHeatMap(keep.heatmapVerse);
    }
    if (keep.tableSelection && !tableVizBtn.checked) {
        showQuotationsOf(keep.tableSelection.type, keep.tableSelection.id);   // (with the new filters)
    }
}

/* Whether the search term occurs in the quotation (d: a row of a verse file) at a place that is (partly) in the verse.
   (A search term can run on into the next verse: the graphs count it in both verses, see countByVerse) */
function termInVerse(d, suraAya) {
    const [first, last] = quranRanges.verses[suraAya];
    return search.occurrencesIn(d.qstart, d.qend).some(o => o.first <= last && o.last >= first);
}

/* Filter the rows of a verse file (the quotations of one verse): by century, year
   and the length of the whole quotation (in words) */
function filterVerseRows(rows, suraAya) {
    const lenMin = +d3.select("#lenInputMin").property("value");
    const lenMax = +d3.select("#lenInputMax").property("value");
    // (the length is the length of the whole quotation, not only of its part in this verse)
    const ignore = ignoreImplicit();
    return filterArray(rows, {sura: true, aya: true}).filter(d => d.total >= lenMin && d.total <= lenMax &&
        !(ignore && d.implicit === "1") &&   // (the words that an ellipsis only indicates)
        matchesGenre(d.genre_id, activeGenres()) &&
        (!search || termInVerse(d, suraAya)) &&
        !isExcludedQuotation(excluded, qTokensD, repeatedLookupD, d.qstart, d.qend));
}



/* Draw a graph of the number of quotations of suras or verses: a lollipop plot (a bar for each sura or verse)
   or (if the "heat map" button is checked) a heat map: a column for each sura or verse, the colour is the number of citations.
   If "compare by century" is checked, the heat map has a row for each century and the bars are stacked by century.
   container: "#scatter1" or "#scatter2"
   data: the rows of the stats file (century, year, sura, aya, count), filtered
   xVar: "sura", "aya" or "sura_aya"; yVar: "count"
   title: "Suras", "Verses" (the verses of the sura) or "All Verses"; sura: the sura of "Verses" */
function createScatterPlot(container, data, xVar, yVar, title, sura, width) {
    const dataXVar = xVar;
    addLocationControls(container, container === "#scatter2" ? "aya" : (xVar === "sura" ? "sura" : "verses"), sura);
    if (data.length === 0) {
        // (no genre selected: that is the reason that there is nothing to show)
        const noGenre = activeGenres() && genreChoice.size === 0;
        d3.select(container).append("p").attr("class", "nodata")
            .text(noGenre ? "Select at least one genre." : "No citations agree with the filters.");
        return;
    }
    // the position of a row of the stats file in the graph: the sura, the verse or the running verse number
    const posOfRow = r => container === "#scatter2" ? r.aya : (dataXVar === "sura_aya" ? ayaTokenIndexD[r.sura_aya] : r.sura);
    // relative numbers: the number of quotations per word of the sura or verse
    const relative = document.getElementById("relativeBtn").checked;
    const wordsAt = pos => container === "#scatter2" ? ayaWords[`${sura}.${pos}`]
                         : (dataXVar === "sura_aya" ? ayaWords[ayaKeys[pos - 1]] : suraWords[pos]);
    // (compare by century or by genre: the heat map has a row for each century or genre, the bars are stacked by century or genre)
    const compareByGenre = document.getElementById("compareGenre").checked;
    const comparing = compareByGenre || document.getElementById("compareCentury").checked;
    const rowKey = r => compareByGenre ? r.genre : r.century;   // (the row of a heat map or the panel of a bar plot of a row of the data)
    // numbers per million words of the genre or century (only when comparing): the factor for the rows of a genre or century
    const corpus = comparing ? corpusScaleFunction(compareByGenre) : null;
    const wordsOf = r => relative ? wordsAt(posOfRow(r)) : 1;   // (relative numbers: per word of the sura or verse)
    const valueOf = r => r.count * (corpus ? corpus(rowKey(r)) : 1) / wordsOf(r);
    // the number of citations of a group of rows (of the same genre or century, and the same sura or verse):
    // per million words: at least 1 (see atLeastOnePerMillion; the minimum is for the number per million words,
    // before it is divided by the number of words of the sura or verse)
    const totalOf = rows => corpus ? atLeastOnePerMillion(d3.sum(rows, r => r.count * corpus(rowKey(r)))) / wordsOf(rows[0])
                                   : d3.sum(rows, valueOf);
    const scaled = relative || corpus;   // (numbers with decimals)
    const fmt = scaled ? (v => d3.format(v < 1000 ? ".3~g" : ".3~s")(v)) : (v => v);
    // what the numbers are:
    const unit = (corpus ? (relative ? "citations per word, per million words" : "citations per million words")
                         : (relative ? "citations per word" : "citations"));
    // format data for the scatterplot:
    const aggregatedData = d3.flatRollup(data, v => d3.sum(v, valueOf), d => d[xVar]);
    const formattedData = Array.from(aggregatedData, ([x, y]) => ({ [xVar]: x, [yVar]: y}));
    // add relevant values to the dictionary:
    if (container === "#scatter2") {
        formattedData.forEach(d => {
            d.sura=sura;
            d.sura_aya=`${sura}.${d.aya}`;
        });
    } else if (xVar == "sura_aya") {
        formattedData.forEach(d => d.running_aya_number=ayaTokenIndexD[d.sura_aya]);
        xVar = "running_aya_number";
    }

    // build the scatter plot:
    
    const rowName = key => compareByGenre ? `genre: ${genreName(key)}` : `century ${key}`;
    const heatMap = document.getElementById("heatPlotBtn").checked;
    // the rows of a heat map or the facets of a bar plot (centuries or genres; without comparing: one row, one bar plot)
    const centuries = compareByGenre ? genreOrder.filter(g => data.some(r => r.genre === g))
        : comparing ? (data.length ? d3.range(d3.min(data, r => r.century), d3.max(data, r => r.century) + 1) : [1]) : [0];
    const panelHeight = 60;    // (compare by century: the height of the bar plot of a century and the space between them)
    const panelGap = 6;
    const height = heatMap ? (comparing ? 400 : 70)           // (a heat map with one row is not high)
                           : (comparing ? centuries.length * (panelHeight + panelGap) - panelGap : 400);
    const margin = { top: heatMap ? 20 : 10, right: 20, bottom: 50, left: heatMap ? (compareByGenre ? 150 : 40) : 60 };   // (a heat map by genre has the names of the genres)   // (the bars have long numbers on the y axis)

    // the graph must fit in the page: on a phone it is narrower than the usual 400 or 800 pixels
    // (on a wider screen the size of the graph does not change):
    let maxSvgWidth = document.getElementById("page").clientWidth - 30;   // (30: the padding and the border of the card)
    // sura level: the two graphs stay side by side on a laptop screen (they get narrower), if each can be MIN_HALF wide
    if (suraVizBtn.checked) {
        // (76: the padding of the page, the gap between the cards and room for a scroll bar that may appear)
        const half = Math.floor((document.documentElement.clientWidth - 76) / 2);
        if (half >= MIN_HALF) {
            maxSvgWidth = half - 30;
        }
    }
    const compact = maxSvgWidth < width + margin.left + margin.right;
    if (compact) {
        margin.left = heatMap ? (compareByGenre ? 100 : 30) : 46;
        margin.right = 12;
        width = Math.max(180, maxSvgWidth - margin.left - margin.right);
    }
    // a touch screen (no mouse): the bars are selected by touching the graph (see the end of this function)
    const touchMode = isTouchMode();
    
    // build the plot's canvas:
    const root = d3.select(container)
        .append("svg")
            .attr("width", width + margin.left + margin.right)
            .attr("height", height + margin.top + margin.bottom);
    const svg = root.append("g")
                .attr("transform", `translate(${margin.left},${margin.top})`);

    // a click anywhere in the graph enables hovering again (see onClick):
    root.on("click", () => {
        if (touchMode) {
            return;   // (a tap selects a bar, see the end of this function: the click that follows it must not deselect it)
        }
        setLocked(false);
        drawMarks();
        hint.style("display", "none");
    });

    // a tooltip (inside the graph), shown when the mouse is over a bar: the sura or verse of the bar
    const hint = svg.append("text")
        .attr("class", "hint")
        .attr("font-size", 12)
        .attr("fill", "#333")
        .style("display", "none")
        .style("pointer-events", "none")
        // (a white outline, to be able to read the text on top of the lines of the graph:)
        .style("paint-order", "stroke")
        .style("stroke", "white")
        .style("stroke-width", "4px");
    // action (optional): the text of a second line, for example clickHint
    function showTooltip(d, action) {
        const [cx, cy] = position(d);
        const name = isSuraPlot ? `Sura ${d.sura}: ${SURA_NAMES[d.sura - 1]}`
            : `${heat && columnWidthInVerses > 1 ? "Verses around" : "Verse"} ${d.sura_aya}`;
        hint.text(null).style("display", null).attr("text-anchor", "start");
        const lines = action ? [name, action] : [name];
        const spans = lines.map((line, i) => hint.append("tspan").attr("dy", i ? 15 : 0).text(line));
        spans[0].attr("font-weight", "bold");
        // put the tooltip next to the top of the bar, within the graph:
        const textWidth = Math.max(...spans.map(span => span.node().getComputedTextLength()));
        const x0 = Math.max(0, cx + 8 + textWidth > width ? cx - 8 - textWidth : cx + 8);
        const y0 = cy < 15 * lines.length + 10 ? cy + 20 : cy - 8 - 15 * (lines.length - 1);
        hint.attr("y", y0);
        spans.forEach(span => span.attr("x", x0));
        hint.attr("x", x0);
    }
    
    const isSuraPlot = (title === "Suras");
    // the second line of the tooltip of a bar that is not selected: what a click does
    const clickHint = isSuraPlot ? "Click to show this sura's verses" : "Click to see a heat map of the verse";

    // the first and the last position on the x axis: all suras or verses that the graph can show (also if
    // they have no quotations, for example with a search term), within the sura and aya filters:
    const [axisFirst, axisLast] = (() => {
        const input = id => +d3.select(`#${id}`).property("value");
        const inside = (first, last, min, max) => [Math.max(first, min), Math.min(last, max)];
        let range;
        if (container === "#scatter2") {
            range = inside(1, ayasInSura[sura], input("ayaInputMin"), input("ayaInputMax"));
        } else if (dataXVar === "sura_aya") {
            const [suraMin, suraMax] = inside(1, 114, input("suraInputMin"), input("suraInputMax"));
            range = [ayaTokenIndexD[`${suraMin}.1`], ayaTokenIndexD[`${suraMax}.${ayasInSura[suraMax]}`]];
        } else {
            range = inside(1, 114, input("suraInputMin"), input("suraInputMax"));
        }
        // (if the filters do not make sense: the positions of the data)
        return (range[0] <= range[1]) ? range : [d3.min(formattedData, d => d[xVar]), d3.max(formattedData, d => d[xVar])];
    })();

    const heat = heatMap;
    let x, y;               // the scales of the bars
    let position;           // [x, y] where the hint is shown: the top of a bar, or the top of a column of a heat map
    let binOf = null;       // heat map: the column of a position (sura number, verse number, running verse number)
    let columnWidth;        // heat map: the width of a column
    let columnWidthInVerses = 1;   // heat map: the number of suras or verses in a column

    let barData = formattedData;     // the data of the bars (compare by century: the bars of each century)
    let yPos = d => y(d[yVar]);      // the y position of the top of a bar
    let yBase = () => y(0);          // the y position of the bottom of a bar

    if (!heat) {
        // build the x scale:
        x = d3.scaleLinear()
            .domain([axisFirst - 1, axisLast])//.nice()
            .range([0, width]);

        // make sure X axis ticks are only integers:
        const xAxisTicks = x.ticks(compact ? Math.max(2, Math.floor(width / 70)) : 10)   // (fewer ticks on a small screen)
            .filter(tick => Number.isInteger(tick));
        svg.append("g")
            .attr("transform", `translate(0,${height})`)
            .call(d3.axisBottom(x)
              .tickValues(xAxisTicks)
              .tickFormat(d3.format('d'))
            );

        if (!comparing) {
            y = d3.scaleLinear()
                .domain([0, d3.max(formattedData, d => d[yVar])])//.nice()
                .range([height, 0]);
            svg.append("g")
                .call(d3.axisLeft(y).tickFormat(compact && !scaled ? d3.format("~s") : null));   // (short numbers on a small screen: 1.2M)

            // the vertical lines of the lollipops:
            svg.selectAll("myline")
                .data(formattedData)
                .enter()
                .append("line")
                  .attr("class", "bar")
                  .attr("x1", d => x(d[xVar]))
                  .attr("x2", d => x(d[xVar]))
                  .attr("y1", d => y(d[yVar]))
                  .attr("y2", y(0))
                  .attr("stroke", "blue")
        } else {
            // a bar plot for each century, above each other (the same y scale: the plots can be compared)
            const byCentury = d3.rollup(data, totalOf, rowKey, posOfRow);
            const maxCount = d3.max(Array.from(byCentury.values(), m => d3.max(m.values()))) || 1;
            y = d3.scaleLinear().domain([0, maxCount]).range([panelHeight, 0]);
            const barOf = new Map(formattedData.map(d => [d[xVar], d]));
            const panelTop = i => i * (panelHeight + panelGap);
            barData = [];
            centuries.forEach((century, i) => {
                const panel = svg.append("g").attr("transform", `translate(0,${panelTop(i)})`);
                panel.append("rect").attr("width", width).attr("height", panelHeight).attr("fill", i % 2 ? "#fff" : "#f5f8fb");
                panel.append("g").call(d3.axisLeft(y).ticks(3).tickFormat(scaled ? fmt : d3.format("~s")));
                panel.append("text").attr("x", 4).attr("y", 11).attr("font-size", 10).attr("fill", "#555").text(rowName(century));
                for (const [pos, count] of byCentury.get(century) || []) {
                    barData.push({...barOf.get(pos), [yVar]: count, panel: i, century});
                    panel.append("line").datum(barOf.get(pos)).attr("class", "bar")
                        .attr("x1", x(pos)).attr("x2", x(pos))
                        .attr("y1", y(count)).attr("y2", y(0))
                        .attr("stroke", "blue");
                }
            });
            yPos = d => panelTop(d.panel) + y(d[yVar]);
            yBase = d => panelTop(d.panel) + y(0);
        }
        // the label of the y axis:
        svg.append("text").attr("transform", "rotate(-90)").attr("x", -height / 2).attr("y", -margin.left + 12)
            .attr("text-anchor", "middle").attr("font-size", 11).attr("fill", "#555")
            .text(unit);
        position = d => [x(d[xVar]), yPos(d)];
    } else {
        // a heat map: a column for each sura or verse (a column for several verses if there are more than pixels),
        // a row for each century, the colour is the number of quotations
        const pos0 = axisFirst;
        const pos1 = axisLast;
        const binSize = Math.max(1, Math.ceil((pos1 - pos0 + 1) / width));
        const nBins = Math.floor((pos1 - pos0) / binSize) + 1;
        columnWidth = width / nBins;
        columnWidthInVerses = binSize;
        binOf = pos => Math.floor((pos - pos0) / binSize);
        // (relative numbers: the number of words of the suras or verses of a column)
        const wordsOfColumn = b => d3.sum(d3.range(pos0 + b * binSize, Math.min(pos1, pos0 + (b + 1) * binSize - 1) + 1), wordsAt);

        // the sura or verse that represents a column: the one with the most quotations
        const reps = new Map();
        formattedData.forEach(d => {
            const b = binOf(d[xVar]);
            if (!reps.has(b) || d[yVar] > reps.get(b)[yVar]) reps.set(b, d);
        });
        const columns = Array.from(reps, ([b, d]) => ({...d, colId: b}));

        // the number of quotations per column and century:
        // (only the centuries of the filtered data: the y axis follows the century and year filters)
        // (without "compare by century" there is one row)
        const rowOf = comparing ? rowKey : (() => 0);
        const cells = [];
        for (const [b, byCentury] of d3.rollup(data, v => d3.sum(v, r => r.count), r => binOf(posOfRow(r)), rowOf)) {
            for (const [century, count] of byCentury) {
                // (per million words: at least 1; a genre or century without texts has no cell)
                const perMillion = corpus ? atLeastOnePerMillion(count * corpus(century)) : count;
                if (corpus && perMillion === 0) {
                    continue;
                }
                cells.push({colId: b, century, count: perMillion / (relative ? wordsOfColumn(b) : 1), rep: reps.get(b)});
            }
        }
        const maxCount = d3.max(cells, c => c.count) || 1;
        // (the lightest colour is for the cell with the fewest citations, not for 0: otherwise there is little difference
        // between the cells, which all have many more citations; if all cells are the same: from 0)
        const minCount = d3.min(cells, c => c.count) < maxCount ? d3.min(cells, c => c.count) : 0;
        // (a few suras and verses have many more quotations than the rest: the colour scale is logarithmic)
        const color = d3.scaleSequentialSymlog(d3.interpolateYlOrRd).domain([minCount, maxCount]);

        const xs = d3.scaleLinear().domain([pos0 - 0.5, pos0 - 0.5 + nBins * binSize]).range([0, width]);
        const yb = d3.scaleBand().domain(centuries).range([0, height]);
        svg.append("g").attr("transform", `translate(0,${height})`)
            .call(d3.axisBottom(xs).tickValues(xs.ticks(compact ? Math.max(2, Math.floor(width / 70)) : 10).filter(Number.isInteger)).tickFormat(d3.format("d")));
        if (comparing) {
            const yAxisGroup = svg.append("g").call(d3.axisLeft(yb).tickFormat(compareByGenre ? genreName : (k => k)));
            if (compact) {
                yAxisGroup.attr("font-size", 9);   // (the names of the genres are long)
            }
            if (!(compact && compareByGenre)) {   // (on a small screen the names of the genres say it already)
                svg.append("text").attr("transform", "rotate(-90)").attr("x", -height / 2).attr("y", compareByGenre ? -margin.left + 12 : -30)
                    .attr("text-anchor", "middle").attr("font-size", 11).attr("fill", "#555").text(compareByGenre ? "genre" : "century");
            }
        }

        const label = d => {
            if (isSuraPlot) return `sura ${d.sura} ${SURA_NAMES[d.sura - 1]}`;
            return (binSize > 1 ? "verses around " : "verse ") + d.sura_aya;
        };
        svg.append("rect").attr("width", width).attr("height", height).attr("fill", "#f3f3f3");
        svg.selectAll(".cell").data(cells).enter().append("rect")
            .attr("class", "cell")
            .attr("x", c => c.colId * columnWidth)
            .attr("y", c => yb(c.century))
            .attr("width", Math.max(columnWidth, 1))
            .attr("height", yb.bandwidth())
            .attr("fill", c => color(c.count))
            .style("pointer-events", "none")
            .append("title").text(c => `${label(c.rep)}${comparing ? `, ${rowName(c.century)}` : ""}: ${fmt(c.count)} ${unit}`);

        // a legend in the top margin: the colour scale:
        const gradient = root.append("defs").append("linearGradient").attr("id", `legend-${container.slice(1)}`);
        d3.range(0, 1.01, 0.1).forEach(t => gradient.append("stop")
            .attr("offset", `${t * 100}%`).attr("stop-color", d3.interpolateYlOrRd(t)));
        const legendWidth = 70;
        svg.append("rect").attr("x", width - legendWidth - 30).attr("y", -15).attr("width", legendWidth).attr("height", 8)
            .attr("fill", `url(#legend-${container.slice(1)})`);
        svg.append("text").attr("x", width - legendWidth - 34).attr("y", -8).attr("text-anchor", "end").attr("font-size", 10).text(fmt(minCount));
        svg.append("text").attr("x", width - 26).attr("y", -8).attr("font-size", 10).text(fmt(maxCount));

        // the columns: invisible areas on top of the cells to hover over and click on
        svg.selectAll(".hitcol").data(columns).enter().append("rect")
            .attr("class", "hitcol")
            .attr("x", d => d.colId * columnWidth)
            .attr("y", 0)
            .attr("width", Math.max(columnWidth, 1))
            .attr("height", height)
            .style("fill", "transparent")
            .style("cursor", "pointer");
        position = d => [d.colId * columnWidth + columnWidth / 2, 12];
    }

    // (for the buttons "previous" and "next" verse: mark the sura or verse in this graph, see goToVerse)
    verseSelectors[container] = suraAya => {
        const [s, a] = suraAya.split(".").map(Number);
        let pos;
        if (isSuraPlot) {
            pos = s;
        } else if (container === "#scatter2") {
            pos = (s === sura) ? a : null;
        } else {
            pos = ayaTokenIndexD[suraAya];
        }
        const d = pos === null ? undefined
            : heat ? svg.selectAll(".hitcol").data().find(c => c.colId === binOf(pos))
                   : barData.find(e => e[xVar] === pos);
        if (d) {
            highlight(d);
        } else if (!isSuraPlot) {
            highlightedVerse = suraAya;   // (nothing to mark: the verse has no data)
        }
    };

    // The mouse handlers are shared by the dots and by the (wide, invisible) lines of the bars,
    // so that a bar can be selected by hovering over it or clicking on it, not only its top.
    // Hovering is disabled after a click on a bar (until the user clicks in the graph):
    function isLocked() { return isSuraPlot ? suraLocked : heatmapLocked; }
    function setLocked(value) { if (isSuraPlot) { suraLocked = value; } else { heatmapLocked = value; } }

    // the circle of a bar (only the circles of this graph: the other graph has its own selected bar):
    const sameBar = (e, d) => isSuraPlot ? e.sura === d.sura : e.sura_aya === d.sura_aya;
    const dotOf = d => svg.selectAll(heat ? ".hitcol" : ".dot").filter(e => heat ? e.colId === d.colId : sameBar(e, d));
    // the mark of the bar under the mouse or the arrow keys: a hollow orange circle (heat map: an orange outline)
    // (transparent, not "none": the inside of the circle still reacts to the mouse)
    function showHollow(selection) {
        selection.style("fill", "transparent").style("stroke", "darkorange").style("stroke-width", "2px").style("opacity", 1);
    }
    // the mark of the highlighted bar: red if it is selected (clicked on), hollow if the mouse has only been over it
    function showSelected(selection) {
        if (!isLocked()) {
            showHollow(selection);
        } else if (heat) {
            selection.style("fill", "rgba(255, 0, 0, 0.12)").style("stroke", "red");
        } else {
            selection.style("fill", "red").style("opacity", 0.5);
        }
    }
    let cursor = null;   // the bar that the arrow keys have moved to (not selected yet)
    function removeMarks() {
        if (heat) {
            svg.selectAll(".hitcol").style("fill", "transparent").style("stroke", "none");
        } else {
            svg.selectAll(".dot").style("fill", "blue").style("opacity", 0).style("stroke", "none");
        }
    }
    function highlight(d) {
        cursor = null;
        removeMarks();
        showSelected(dotOf(d));
        if (isSuraPlot) { highlightedSura = d.sura; } else { highlightedVerse = d.sura_aya; }
    }

    function onMouseOver(event, d) {
        if (isLocked()) {
            // (a bar has been clicked: hovering does not change the selection; the bar gets the second marker and the tooltip)
            cursor = barsInOrder().find(e => heat ? e.colId === d.colId : e[xVar] === d[xVar]) || null;
            drawMarks();
            const isSelected = isSuraPlot ? highlightedSura === d.sura : highlightedVerse === d.sura_aya;
            showTooltip(d, isSelected ? null : clickHint);
            return;
        }
        hoverOverBar(d);
    }

    // the mouse leaves a bar: the tooltip and the second marker disappear
    function onMouseOut() {
        hint.style("display", "none");
        keyNavigators[container].clear();
    }

    function onClick(event, d) {
        event.stopPropagation();   // (a click elsewhere in the graph enables hovering again)
        showTooltip(d, false);
        if (isLocked() && (isSuraPlot ? highlightedSura === d.sura : highlightedVerse === d.sura_aya)) {
            // a click on the selected bar deselects it (and enables hovering again):
            setLocked(false);
            hoverOverBar(d);
            return;
        }
        keyContainer = container;   // (the arrow keys move along the bars of this graph)
        // (a click on another bar selects that bar; the verses of a newly selected sura can be hovered over)
        if (isSuraPlot) {
            heatmapLocked = false;
        }
        highlight(d);
        if (isSuraPlot) {
            setLocationSelects(d.sura, "");
        } else {
            const [s, a] = d.sura_aya.split(".");
            setLocationSelects(+s, +a);
        }
        if (title === "Suras") {
            // clicking on a sura shows its verses and the quotations of the sura in the table:
            hoverOverBar(d);
            setLocked(true);
            highlight(d);
            showTooltip(d);   // (without clickHint: the bar is selected now)
            showQuotationsOf("sura", d.sura);
        } else {
            // clicking on a bar of a verse shows the heat map of the verse
            // and disables hovering (until the user clicks in a graph):
            setLocked(true);
            highlight(d);
            showAyaHeatMap(d.sura_aya);
            showQuotationsOf("verse", d.sura_aya);
        }
    }

    // what happens when the mouse is over a bar (or a click enables hovering again):
    function hoverOverBar(d) {
        highlight(d);
        if (title === "Suras") {
            d3.select("#ayaTextDiv").html("");
            currentAyaKey = null;
            filterScatter2(d);
        } else {
            // show the text of the verse (the heat map is shown when the bar is clicked):
            showAya(d.sura_aya);
        }
        showTooltip(d, touchMode ? null : clickHint);
    }

    // the arrow keys and Enter (see the keydown listener below), after a click on a bar of this graph:
    // the arrows show the previous or next bar (like the mouse over it), Enter selects it (like a click)
    const barsInOrder = () => heat
        ? svg.selectAll(".hitcol").data().slice().sort((a, b) => a.colId - b.colId)
        : Array.from(d3.rollup(barData, v => v[0], d => d[xVar]).values()).sort((a, b) => a[xVar] - b[xVar]);
    const indexOfHighlighted = bars => {
        const selected = isSuraPlot ? highlightedSura : highlightedVerse;
        if (selected === null) {
            return -1;
        }
        if (!heat) {
            return bars.findIndex(d => (isSuraPlot ? d.sura : d.sura_aya) == selected);
        }
        // (heat map: the column that contains the sura or verse)
        const pos = isSuraPlot ? selected
            : container !== "#scatter2" ? ayaTokenIndexD[selected]
            : +selected.split(".")[1];
        return bars.findIndex(d => d.colId === binOf(pos));
    };
    // the bars from the fewest to the most citations (the same number: the first one in the Qurʾān is the higher one);
    // (the totals: when comparing, a bar of barData has the number of one century or genre only)
    const totalAt = new Map(formattedData.map(d => [d[xVar], d[yVar]]));
    const barsByCount = () => barsInOrder().sort((a, b) => totalAt.get(a[xVar]) - totalAt.get(b[xVar]) || b[xVar] - a[xVar]);
    // the marks: the selected bar (red) and the bar of the mouse or the arrow keys (a hollow orange circle or outline)
    function drawMarks() {
        removeMarks();
        const bars = barsInOrder();
        const selected = bars[indexOfHighlighted(bars)];
        if (selected) {
            showSelected(dotOf(selected));
        }
        if (cursor && cursor !== selected) {
            showHollow(dotOf(cursor));
        }
    }
    // (like the mouse over a bar while another one is selected: only the marker and the tooltip move; the verse graph,
    // the verse and the tables do not change until Enter)
    keyNavigators[container] = {
        // byCount: step through the bars in the order of their numbers of citations instead of their order in the graph
        move(step, byCount) {
            const bars = byCount ? barsByCount() : barsInOrder();
            const i = cursor ? bars.indexOf(cursor) : indexOfHighlighted(bars);
            const d = i < 0 ? undefined : bars[i + step];
            if (d) {
                cursor = d;
                drawMarks();
                showTooltip(d, "Press Enter to select");
            }
        },
        select() {
            const bars = barsInOrder();
            const d = cursor || bars[indexOfHighlighted(bars)];
            if (!d) {
                return;
            }
            if (isLocked() && bars.indexOf(d) === indexOfHighlighted(bars)) {
                this.clear();   // (it is selected already)
                showTooltip(d, false);
            } else {
                onClick({stopPropagation() {}}, d);
            }
        },
        clear() {
            if (cursor) {
                cursor = null;
                drawMarks();
                hint.style("display", "none");
            }
        }
    };

    if (heat) {
        svg.selectAll(".hitcol")
            .on("mouseover", onMouseOver)
            .on("mouseout", onMouseOut)
            .on("click", onClick);
    } else {
        // the wide, invisible lines on top of the visible lines of the bars:
        svg.selectAll(".hitline")
            .data(barData)
            .enter()
            .append("line")
                .attr("class", "hitline")
                .attr("x1", d => x(d[xVar]))
                .attr("x2", d => x(d[xVar]))
                .attr("y1", yPos)
                .attr("y2", yBase)
                .attr("stroke", "transparent")
                .attr("stroke-width", 10)
                .style("pointer-events", "stroke")
                .style("cursor", "pointer")
                .on("mouseover", onMouseOver)
                .on("mouseout", onMouseOut)
                .on("click", onClick);

        // then the circles:
        svg.selectAll(".dot")
            .data(barData)
            .enter()
            .append("circle")
                .attr("class", "dot")
                .attr("cx", d => x(d[xVar]))
                .attr("cy", yPos)
                .attr("r", 5)
                .style("fill", "blue")
                .style("opacity", 0)
                .style("cursor", "pointer")
                .on("mouseover", onMouseOver)
                .on("mouseout", onMouseOut)
                .on("click", onClick);
    }

    // On a touch screen: touch a bar to select it, or touch the graph and move the finger along it to go through the bars
    // (the nearest bar is shown), and lift the finger to select the bar (like a click on the bar).
    // The page can still be scrolled up and down (touch-action: pan-y).
    if (touchMode) {
        svg.selectAll(".hitcol, .hitline, .dot").style("pointer-events", "none");
        root.style("touch-action", "pan-y");
        // (the bars of each panel, from left to right; a heat map has no bars)
        const sortedBars = heat ? new Map() : new Map(Array.from(d3.group(barData, d => d.panel || 0),
            ([panel, bars]) => [panel, bars.slice().sort((a, b) => x(a[xVar]) - x(b[xVar]))]));
        const columns = heat ? svg.selectAll(".hitcol").data() : [];
        // the bar (or column of the heat map) that is nearest to a point (coordinates in the graph):
        const nearest = ([px, py]) => {
            if (heat) {
                return columns.reduce((best, c) => (!best || Math.abs((c.colId + 0.5) * columnWidth - px) < Math.abs((best.colId + 0.5) * columnWidth - px)) ? c : best, null);
            }
            const panel = comparing ? Math.max(0, Math.min(centuries.length - 1, Math.floor(py / (panelHeight + panelGap)))) : 0;
            const bars = sortedBars.get(panel) || [];
            if (bars.length === 0) {
                return null;
            }
            const i = d3.bisector(b => x(b[xVar])).left(bars, px);
            const before = bars[Math.max(0, i - 1)];
            const after = bars[Math.min(bars.length - 1, i)];
            return Math.abs(x(before[xVar]) - px) <= Math.abs(x(after[xVar]) - px) ? before : after;
        };
        const pointOf = event => d3.pointer(event, svg.node());
        let start = null;      // where the finger touched the graph
        let moved = false;     // the finger has moved along the graph: the bars are shown while it moves
        let current = null;
        root.on("pointerdown.scrub", event => {
            if (event.pointerType === "mouse") { return; }
            start = pointOf(event);
            moved = false;
            current = null;
        });
        root.on("pointermove.scrub", event => {
            if (!start || event.pointerType === "mouse") { return; }
            const point = pointOf(event);
            if (!moved && Math.abs(point[0] - start[0]) <= 6) { return; }
            moved = true;
            const d = nearest(point);
            if (d && d !== current) {
                current = d;
                hoverOverBar(d);
            }
        });
        root.on("pointerup.scrub", event => {
            if (!start || event.pointerType === "mouse") { return; }
            start = null;
            const d = nearest(pointOf(event));
            if (d) {
                hint.style("display", "none");
                setLocked(false);
                onClick({stopPropagation() {}}, d);
            }
        });
        root.on("pointercancel.scrub", () => { start = null; });
    }

    // the sura or verse that was selected before the graph was drawn again stays highlighted:
    const selected = isSuraPlot ? highlightedSura : highlightedVerse;
    if (selected !== null) {
        if (heat) {
            // (the column that contains the sura or verse)
            let selectedPosition = null;
            if (isSuraPlot) {
                selectedPosition = selected;
            } else if (container === "#scatter2") {
                const [selectedSura, selectedAya] = selected.split(".");
                selectedPosition = (selectedSura == sura) ? +selectedAya : null;
            } else {
                selectedPosition = ayaTokenIndexD[selected];
            }
            if (selectedPosition !== null) {
                showSelected(svg.selectAll(".hitcol").filter(d => d.colId === binOf(selectedPosition)));
            }
        } else {
            showSelected(svg.selectAll(".dot").filter(d => (isSuraPlot ? d.sura : d.sura_aya) == selected));
        }
    }

    // the label of the x axis (it says what the graph shows: the suras, the verses of a sura or all verses):
    if (title == "Verses") {
        title = `Verses in sura ${sura} - ${SURA_NAMES[sura - 1]}`;
    }
    svg.append("text")
        .attr("x", width / 2)
        .attr("y", height + 40)
        .attr("text-anchor", "middle")
        .attr("font-size", 12)
        .attr("fill", "#555")
        .text(unit !== "citations" && heat ? `${title} (${unit})` : title);   // (the y axis label of the bar plots says it already)

    colorSelectedSura();

    // draw the hint on top of the lines and dots:
    hint.raise();

    if (container === "#scatter1") {
        updateContentWidth();
    }
}

/* Whether the screen is a touch screen (the main pointer is a finger: no mouse over the bars), or the address has ?touch=1 (to try it out) */
function isTouchMode() {
    return new URLSearchParams(location.search).get("touch") === "1" || window.matchMedia("(pointer: coarse)").matches;
}

// the graphs are drawn again when the width of the window changes (a phone that is turned, a window that is made smaller or larger),
// but not if the window is wider than the widest graph (the graphs do not change then):
const WIDEST_GRAPH_PAGE = 1300;
const MIN_HALF = 400;   // the narrowest card of a graph if the two graphs of the sura level are side by side
var lastPageWidth = Math.min(document.documentElement.clientWidth, WIDEST_GRAPH_PAGE);
var resizeTimer = null;
window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        const width = Math.min(document.documentElement.clientWidth, WIDEST_GRAPH_PAGE);
        if (width !== lastPageWidth) {
            lastPageWidth = width;
            if (!tableVizBtn.checked && document.querySelector("#scatter1 svg")) {
                updateVisuals();
            }
        }
    }, 250);
});

/* The page (and so the cards below the graphs: the filters, the verse and the tables) is as wide as the graphs, and centered:
   in the sura-level view the two graphs and the space between them (the second graph is shown when the mouse is over a sura),
   in the verse-level view the graph of all verses; in the table view the page has its maximum width.
   (The width is in the css variable --content-width: see #page in index.html.) */
function updateContentWidth() {
    const card = document.getElementById("scatter1");
    let width = null;
    if (!tableVizBtn.checked && card.offsetWidth) {
        const gap = parseFloat(getComputedStyle(document.getElementById("graphs")).columnGap) || 16;
        // (the exact width, rounded up: with display scaling (for example 150%) a card is not a whole number of pixels,
        // and a page that is a fraction of a pixel too narrow puts the second graph on a new row)
        const cardWidth = Math.ceil(card.getBoundingClientRect().width) + 1;
        width = suraVizBtn.checked ? 2 * cardWidth + gap : cardWidth;
    }
    if (width) {
        document.documentElement.style.setProperty("--content-width", `${Math.ceil(width)}px`);
    } else {
        document.documentElement.style.removeProperty("--content-width");
    }
}

/* In the graph of all verses: the lines of the verses of the selected sura (see locationSura) are red */
function colorSelectedSura() {
    const sura = +locationSura;
    d3.selectAll("#scatter1 line.bar").attr("stroke", d =>
        (sura && d && d.sura_aya && +d.sura_aya.split(".")[0] === sura) ? "red" : "blue");
}


/* Show the verses of a sura (that the mouse is over, or that the user has clicked on) in the second graph.
   If it is another sura than the one that was shown, the aya filter is reset to its default (all verses).
   (NB: not to the number of verses of the sura: the aya filter also applies to the graph of all verses,
   where it would hide all the verses with a higher number in all other suras.) */
function filterScatter2(clickedDotD) {
    d3.selectAll("#scatter2 svg, #scatter2 .nodata, #scatter2 .graph-controls").remove();   // (the graph and the message that there is no data)
    if (verseSura !== clickedDotD.sura) {
        for (const id of ["ayaInputMin", "ayaInputMax"]) {
            const input = document.getElementById(id);
            input.value = input.defaultValue;
        }
        verseSura = clickedDotD.sura;
        highlightedVerse = null;
    }
    const filteredData = filterArray(timelineIndex(currentQdata()).bySura.get(+clickedDotD.sura) || []);
    createScatterPlot("#scatter2", filteredData, "aya", "count", "Verses", clickedDotD.sura, 400);
}

function buildSuraLevelViz(){
    removeAllGraphs()
    setLocationSelects("", "");
    createScatterPlot("#scatter1", filterArray(currentQdata(), {aya: true}), "sura", "count", "Suras", null, 400);
}

function buildAyaLevelViz() {
    removeAllGraphs()
    setLocationSelects("", "");
    createScatterPlot("#scatter1", filterArray(currentQdata()), "sura_aya", "count", "All Verses", null, 800);
}

function filterNgrams(data) {
    const centuryMin = +d3.select("#centuryInputMin").property("value");
    const centuryMax = +d3.select("#centuryInputMax").property("value");
    const yearMin = +d3.select("#yearInputMin").property("value");
    const yearMax = +d3.select("#yearInputMax").property("value");
    //const suraMin = +d3.select("#suraInputMin").property("value");
    //const suraMax = +d3.select("#suraInputMax").property("value");
    //const ayaMin = +d3.select("#ayaInputMin").property("value");
    //const ayaMax = +d3.select("#ayaInputMax").property("value");
    const lenMin = +d3.select("#lenInputMin").property("value");
    const lenMax = +d3.select("#lenInputMax").property("value");

    console.log("Number of rows before filtering: "+ data.length);

    const genres = activeGenres();
    const filteredData = data.filter(d =>
        d.century >= centuryMin && d.century <= centuryMax &&
        d.year >= yearMin && d.year <= yearMax &&
        d.len >= lenMin && d.len <= lenMax &&
        (!search || search.contains(d.start_token, d.end_token)) &&
        matchesGenre(d.genre, genres)
    );

    console.log("Number of rows after filtering: "+ filteredData.length);
    return filteredData;

}

/* The words of the search term in a part of the Qurʾān (token indexes start to end): a Set of token indexes
   (null if there is no search term) */
function searchHits(start, end) {
    if (!search) {
        return null;
    }
    const hits = new Set();
    for (const o of search.occurrencesIn(start, end)) {
        for (let i = o.first; i <= o.last; i++) hits.add(i);
    }
    return hits;
}

/* A word of a quotation as html: the words of the search term are bold and italic
   (the word that is selected in the heat map is bold only: see quotationHtml) */
function markedWord(word, isHit, isSelected) {
    let text = isHit ? `<i>${word}</i>` : word;
    return (isHit || isSelected) ? `<b>${text}</b>` : text;
}

/* A very long quotation is shortened in the tables: only its first and last words, and the words around the first place
   of the search term or the selected word, with the number of words that are left out.
   words: the words of the quotation as html; marked: the indexes (in words) of the words that must stay visible */
const MAX_QUOTATION_WORDS = 300;
const SHOWN_AT_ENDS = 40;
function shortenQuotation(words, marked = []) {
    if (words.length <= MAX_QUOTATION_WORDS) {
        return words.join(" ");
    }
    const keep = i => i < SHOWN_AT_ENDS || i >= words.length - SHOWN_AT_ENDS || (marked.length && Math.abs(i - marked[0]) <= 8);
    const parts = [];
    let left = 0;   // the number of words that have been left out since the last word that is shown
    words.forEach((word, i) => {
        if (!keep(i)) {
            left += 1;
            return;
        }
        if (left) {
            parts.push(`<span class="left-out" dir="ltr">[… ${left} words …]</span>`);
            left = 0;
        }
        parts.push(word);
    });
    return parts.join(" ");
}

/* The text of a quotation (token indexes start to end) as html, with the words of the search term in bold and italic */
function quotationTextHtml(start, end) {
    const hits = searchHits(start, end);
    const words = [];
    for (let i = start; i <= end; i++) {
        words.push(markedWord(qTokensD[i][0], hits && hits.has(i), false));
    }
    return shortenQuotation(words, hits ? Array.from(hits, i => i - start).sort((a, b) => a - b) : []);
}

/* The verses of a quotation as html, for the panel below a quotation of the quotation-level table:
   each verse on a line (with its number); the verse(s) of the quotation are in black, with the words of the quotation highlighted;
   the verses that have been added before or after them are grey (the words of the search term are bold and italic).
   ranges: [{start, end}, ...]: the places of the quotation (token indexes of the first and the last word in the Qurʾān)
   firstVerse, lastVerse: the indexes (in ayaKeys) of the first and the last verse to show
   mainFirst, mainLast: the indexes of the first and the last verse of the quotation (the verses that are not grey) */
function quotationInVersesHtml(ranges, firstVerse, lastVerse, mainFirst, mainLast) {
    let html = "";
    for (let v = firstVerse; v <= lastVerse; v++) {
        const [first, last] = quranRanges.verses[ayaKeys[v]];
        const hits = searchHits(first, last);
        const grey = v < mainFirst || v > mainLast;   // (an added verse)
        const words = [];
        for (let i = first; i <= last; i++) {
            const word = markedWord(qTokensD[i][0], hits && hits.has(i), false);
            words.push(ranges.some(r => i >= r.start && i <= r.end) ? `<span class="in-quotation">${word}</span>` : word);
        }
        html += `<span class="verse-line"${grey ? ' style="color: #999"' : ""}><span class="verse-label" dir="ltr">${ayaKeys[v]}</span> ${words.join(" ")}</span>`;
    }
    return html;
}

/* The panel below a quotation of the quotation-level table: the quotation in the verse (or verses) in which it occurs,
   with buttons to add the previous or the next verse. A quotation that occurs in several verses is shown in each of them
   (the first MAX_CONTEXTS at first: a button shows the others).
   cell: a d3 selection of the cell of the panel; q: the quotation (key: see mergeQuotations); close: a function that closes the panel */
const MAX_CONTEXTS = 5;
function showQuotationContext(cell, q, close) {
    // the places of the quotation, grouped by verse (the same verse can have the quotation twice):
    const groups = new Map();
    for (const a of appearancesOf(q.key, repeatedNgramsD, qTokenIndexD)) {
        const label = verseLabel(a);
        if (!groups.has(label)) {
            groups.set(label, {first: verseOfToken[a.start], last: verseOfToken[a.end], ranges: []});
        }
        groups.get(label).ranges.push({start: a.start, end: a.end});
    }
    const all = Array.from(groups.values());
    let shown = Math.min(MAX_CONTEXTS, all.length);
    const panel = cell.append("div").attr("class", "context-panel");
    const header = panel.append("div").attr("class", "context-header").attr("dir", "ltr");
    header.append("span").text(all.length === 1 ? "The quotation in its verse:" : `The quotation in the ${all.length} verses in which it occurs:`);
    header.append("button").attr("type", "button").text("close").on("click", event => { event.stopPropagation(); close(); });
    const list = panel.append("div");
    const more = panel.append("div").attr("class", "verse-controls").attr("dir", "ltr");
    const drawAll = () => {
        list.html("");
        all.slice(0, shown).forEach(group => drawGroup(list.append("div").attr("class", "context-group"), group));
        more.html("");
        if (shown < all.length) {
            more.append("button").attr("type", "button").text(`show ${Math.min(MAX_CONTEXTS, all.length - shown)} more (${all.length - shown} not shown)`)
                .on("click", event => { event.stopPropagation(); shown = Math.min(all.length, shown + MAX_CONTEXTS); drawAll(); });
        }
    };
    // one verse (or the verses of a quotation of several verses), with the buttons to add the previous or the next verse:
    const drawGroup = (box, group) => {
        let before = 0;
        let after = 0;
        const text = box.append("div").attr("class", "quotation-text").attr("dir", "rtl");
        const controls = box.append("div").attr("class", "verse-controls").attr("dir", "ltr");
        const draw = () => {
            text.html(quotationInVersesHtml(group.ranges, group.first - before, group.last + after, group.first, group.last));
            controls.html("");
            const button = (label, title, onClick) => controls.append("button").attr("type", "button").attr("title", title).html(label)
                .on("click", event => { event.stopPropagation(); onClick(); draw(); });
            // (the verses are above each other: the previous verse is added above the text, the next verse below it)
            button("&uarr; previous verse", "Add the previous verse above", () => { before += 1; }).property("disabled", group.first - before <= 0);
            button("&darr; next verse", "Add the next verse below", () => { after += 1; }).property("disabled", group.last + after >= ayaKeys.length - 1);
        };
        draw();
    };
    drawAll();
}

/* The text of a verse as html, with the words of the search term in bold and italic */
function verseTextHtml(suraAya) {
    const [first, last] = quranRanges.verses[suraAya];
    return quotationTextHtml(first, last);
}

function quranTextFromIndices(start, end){
    let qstr = "";
    for (let i=start; i<end+1; i++){
        qstr += qTokensD[i][0] + " ";
    }
    return qstr.trimEnd();
}

/* The verse(s) of a quotation, as html: the first appearance of the quotation in the Qurʾān
   and the number of other verses in which it occurs.
   key: key of the first appearance of the quotation (see quotations.js) */
/* The verse(s) of an appearance of a quotation: "3.26", or "3.26-3.27" if the quotation goes beyond the verse
   a: {start, end}: the token indexes of the first and the last word in the Qurʾān (see appearancesOf) */
function verseLabel(a) {
    const first = ayaKeys[verseOfToken[a.start]];
    const last = ayaKeys[verseOfToken[a.end]];
    return first === last ? first : `${first}-${last}`;
}

/* The verses of a quotation as html (in the table of all quotations): the first appearance in the Qurʾān,
   and the number of other verses in which it occurs (with a pop-up with the list of these verses)
   key: key of the first appearance of the quotation (see quotations.js) */
function getAllSuras(key){
    const labels = [...new Set(appearancesOf(key, repeatedNgramsD, qTokenIndexD).map(verseLabel))];
    return versesHtml(labels, "other");
}

/* The first verse (with the text of the verse as a tooltip) and a small text with a pop-up with the other verses
   labels: the verses (see verseLabel); word: "other" or "more here" (see moreVersesHtml) */
function versesHtml(labels, word) {
    const first = labels[0];
    let html = `<span class="ttanchor" title="${ayaTextD[first.split("-")[0]]}">${first}</span>`;
    if (labels.length > 1) {
        html += "<br>" + moreVersesHtml(labels.slice(1), word);
    }
    return html;
}

/* "(and 3 other verses)": a small text with a pop-up with the list of the verses (when the mouse is over the text)
   verses: the verses ("<sura>.<aya>"); word: "other" or "more here" */
function moreVersesHtml(verses, word) {
    const label = `and ${verses.length} ${word === "other" ? (verses.length === 1 ? "other verse" : "other verses") : "more here"}`;
    return `<span class="more" dir="ltr">(${label})<span class="popup">${verses.join(", ")}</span></span>`;
}

/* The verses of the appearances of a quotation that are in a part of the Qurʾān (a sura or a verse), as html.
   appearances: see filterQuotationsByRange */
function getVersesInPart(appearances){
    return versesHtml([...new Set(appearances.map(verseLabel))], "more here");
}

/* Merge the rows of the same quotation at different locations in the Quran
   (e.g. the basmala at the start of sura 1 and at the start of sura 2), and sum up the counts:
   [{key: key of the first appearance of the quotation, count: count}, ...] sorted by the number of citations */
// the result is kept until the data or a filter changes: merging more than two million rows takes a second or more,
// and it is needed for every sura, verse or quotation that the user selects
var mergedCache = {data: null, key: null, search: null, merged: null};
function mergeFilteredNgrams(data){
    const value = id => document.getElementById(id).value;
    const genres = activeGenres();
    const key = ["centuryInputMin", "centuryInputMax", "yearInputMin", "yearInputMax", "lenInputMin", "lenInputMax"].map(value).join("|") +
        `|${genres ? Array.from(genres).sort().join("") : ""}|${excludedVersion}|${excluded.size}`;
    if (mergedCache.data === data && mergedCache.key === key && mergedCache.search === search) {
        return mergedCache.merged;
    }
    const merged = mergeQuotations(filterNgrams(data), qTokensD, repeatedLookupD);
    const result = excluded.size ? merged.filter(q => !excluded.has(q.key)) : merged;   // (without the excluded quotations)
    mergedCache = {data, key, search, merged: result};
    return result;
}

/* Show the top 300 quotations in the table.
   quotations: [{key, count, appearances (optional)}, ...]
   caption: html of the caption (use ${n} for the number of quotations)
   verseHtml: function that returns the html of the verse(s) of a quotation
   textHtml (optional): function that returns the html of the text of a quotation (default: the words) */
/* The text of a quotation of a sura or verse as html: the words that are not in the sura or verse are grey
   q: {key, appearances} (see filterQuotationsByRange); range: [first, last]: the first and last token index of the sura or verse */
function quotationHtmlInRange(q, range) {
    const ngram = parseQuotationKey(q.key, qTokenIndexD);
    const where = q.appearances[0];   // (the place of the quotation in the sura or verse: the words of the quotation are the same in each place)
    const hits = searchHits(ngram.start, ngram.end);
    const words = [];
    let firstInside = -1;
    for (let i = 0; i <= ngram.end - ngram.start; i++) {
        const word = markedWord(qTokensD[ngram.start + i][0], hits && hits.has(ngram.start + i), false);
        const position = where.start + i;
        const outside = position < range[0] || position > range[1];
        if (!outside && firstInside < 0) firstInside = i;
        words.push(outside ? `<span style="color: #999">${word}</span>` : word);
    }
    // (a quotation of thousands of words, most of them outside the sura, is shortened: laying out 300 of them took many seconds)
    return shortenQuotation(words, firstInside >= 0 ? [firstInside] : []);
}

function renderQuotationTable(quotations, caption, verseHtml, textHtml){
    // keep only the top 300 quotations
    // and convert the keys into the text of the quotation, the verse(s) and the frequency:
    const top = quotations.slice(0,300).map(q => {
        const ngram = parseQuotationKey(q.key, qTokenIndexD);
        return [verseHtml(q), textHtml ? textHtml(q) : quotationTextHtml(ngram.start, ngram.end), q.count];
    });
    // (the table is right to left: from the right, the columns are the verse, the quotation and the frequency)
    let table = '<table class="stack" dir="rtl"><tr><th>Verse</th><th>Quoted Quran text</th><th>citations</th></tr>';
    const labels = ["verse", "", "citations"];   // (for the layout on a narrow screen)
    top.forEach(arr => {
        table += "<tr>";
        arr.forEach((el, i) => table += `<td${i === 1 ? ' class="arabic"' : ""} data-label="${labels[i]}">${el}</td>`);   // (the second column is the quotation)
        table += "</tr>";
    });
    table += "</table>";
    d3.select("#table").html(`<div><p>${caption.replace("${n}", quotations.length)}</p>${table}</div>`);
}

function buildTable(data){
    console.log("Filtering data for the quotation-level table")
    const merged = mergeFilteredNgrams(data);
    showQuotationLevelTable(merged);
}

/* The rows of the citations of a quotation (at its first location in the Qurʾān): the rows of the verse file of its first
   verse (with the whole quotations, see loadResolvedAyaData) that agree with the filters and have this quotation.
   q: {key, ...} (see mergeQuotations)
   Returns a promise of {suraAya, rows (all the rows of the verse that agree with the filters), qstart, qend, citations (the rows of this quotation)} */
function loadQuotationRows(q) {
    const {start, end} = parseQuotationKey(q.key, qTokenIndexD);
    const suraAya = ayaKeys[verseOfToken[start]];
    const [sura, aya] = suraAya.split(".");
    return loadResolvedAyaData(sura, aya).then(rows => {
        const filtered = filterVerseRows(rows, suraAya);
        return {suraAya, rows: filtered, qstart: start, qend: end,
                citations: filtered.filter(d => d.qstart === start && d.qend === end)};
    });
}

/* The number of quotations that the table of the quotation-level view shows at first, and that are added by the button
   "show more" (the user can change it) */
var tableStep = 20;
const MAX_TABLE_QUOTATIONS = 1000;   // the table never has more quotations than this

/* The table of the quotation-level view: the most frequently cited quotations, with the number of citations and
   the number of texts (these are counted when the row comes into view: they need the file of the verse of the quotation).
   The table shows `tableStep` quotations; the button "show more" adds the next ones.
   A click on a quotation shows the texts in which it is cited (and from there the citations in their context),
   like the table of the quotations of a verse (see showQuotationTable).
   merged: [{key, count}, ...] sorted by the number of citations (see mergeFilteredNgrams)
   options (the table of the quotations of a sura uses the same table): intro: the beginning of the caption (default: the view of
   all quotations); note: the end of the caption; verseHtml(q) and textHtml(q): the html of the verse cell and of the quotation cell */
function showQuotationLevelTable(merged, options = {}) {
    const selection = ++selectionCounter;
    const top = merged.slice(0, MAX_TABLE_QUOTATIONS);
    d3.select("#table").html('<div id="quotationLevel" dir="ltr"><p class="tableCaption"></p>' +
        '<table class="stack" dir="rtl"><tr><th>Verse</th><th>Quoted Quran text</th><th>citations</th><th>texts</th></tr></table>' +
        '<p class="tableMore"></p></div>');
    const table = d3.select("#quotationLevel table");
    let shown = 0;

    // the number of citations and texts of a quotation, when its row comes into view:
    const observer = new IntersectionObserver(entries => {
        entries.filter(e => e.isIntersecting).forEach(e => {
            observer.unobserve(e.target);
            const row = d3.select(e.target);
            loadQuotationRows(top[+e.target.dataset.i]).then(info => {
                if (selection !== selectionCounter) {
                    return;   // (another table has been drawn in the meantime)
                }
                row.select(".nCitations").text(info.citations.length);
                row.select(".nTexts").text(new Set(info.citations.map(d => d.text_id)).size);
            }).catch(error => {
                console.error(error);
                row.select(".nTexts").text("?");
            });
        });
    }, {rootMargin: "300px"});

    // the caption and the buttons to show more quotations:
    const update = () => {
        d3.select("#quotationLevel .tableCaption").text(options.intro
            ? `${options.intro}: displaying the ${shown} most frequently cited quotations (out of ${merged.length} that agree with the filters; ` +
              `citations: the number of times the quotation is cited in the corpus, wherever it occurs in the Qurʾān; ` +
              `click on a quotation to see the texts in which it is cited${options.note || ""}):`
            : `Displaying the ${shown} most frequently cited quotations (out of ${merged.length} that agree with the filters; ` +
              `the same quotation in different verses is counted as one; click on a quotation to see the texts in which it is cited):`);
        const more = d3.select("#quotationLevel .tableMore");
        more.html("");
        if (shown < top.length) {
            more.append("button").attr("type", "button").attr("id", "showMoreBtn").text("show the next")
                .on("click", () => addRows(tableStep));
            more.append("input").attr("type", "number").attr("id", "tableStepInput").attr("min", 1).attr("max", 500)
                .attr("value", tableStep).style("width", "4.5em").style("margin", "0 6px")
                .attr("title", "The number of quotations to show")
                .on("change", function() { tableStep = Math.max(1, Math.min(500, Math.round(+this.value) || 20)); this.value = tableStep; })
                // (a number field with the focus changes its value when the mouse wheel is used above it: see drawFrequentPanel)
                .on("wheel", function() { this.blur(); });
            more.append("span").text("quotations");
        }
    };

    // add the next `n` quotations to the table:
    const addRows = n => {
        const to = Math.min(shown + n, top.length);
        for (let i = shown; i < to; i++) {
            const q = top[i];
            const ngram = parseQuotationKey(q.key, qTokenIndexD);
            const row = table.append("tr").attr("class", "quotationRow").attr("data-i", i).style("cursor", "pointer");
            row.append("td").attr("class", "verseCell").attr("data-label", "verse").html(options.verseHtml ? options.verseHtml(q) : getAllSuras(q.key));
            row.append("td").attr("class", "arabic").html(options.textHtml ? options.textHtml(q) : quotationTextHtml(ngram.start, ngram.end));
            row.append("td").attr("class", "nCitations").attr("data-label", "citations").text(q.count);
            row.append("td").attr("class", "nTexts").attr("data-label", "texts").text("...");
            observer.observe(row.node());
        }
        shown = to;
        update();
    };

    // the row that follows a quotation and has a class (the panel with the verses and the panel with the texts: see below)
    const rowAfter = (row, className) => {
        for (let next = row.nextElementSibling; next && !next.classList.contains("quotationRow"); next = next.nextElementSibling) {
            if (next.classList.contains(className)) {
                return next;
            }
        }
        return null;
    };

    table.on("click", event => {
        const row = event.target.closest("tr.quotationRow");
        // a click on the verse number or on "(and x other verses)" opens or closes the panel with the quotation in its verse(s):
        if (row && event.target.closest(".verseCell .ttanchor, .verseCell .more")) {
            const open = rowAfter(row, "contextRow");
            if (open) {
                open.remove();
                return;
            }
            const panelRow = d3.select(row.parentNode.insertBefore(document.createElement("tr"), row.nextSibling)).attr("class", "contextRow");
            showQuotationContext(panelRow.append("td").attr("colspan", 4), top[+row.dataset.i], () => panelRow.remove());
            return;
        }
        if (!row) {
            return;   // (a click in the texts below a quotation: see showTextsOfQuotation)
        }
        // the texts are shown in a row right below the quotation; a second click on the quotation closes it:
        const wasOpen = !!rowAfter(row, "textsRow");
        table.selectAll("tr.textsRow").remove();
        table.selectAll("tr.quotationRow").style("background-color", null);
        if (wasOpen) {
            return;
        }
        d3.select(row).style("background-color", "#e5e5e5");
        const after = rowAfter(row, "contextRow") || row;   // (the texts are below the panel with the verses, if it is open)
        const cell = d3.select(row.parentNode.insertBefore(document.createElement("tr"), after.nextSibling))
            .attr("class", "textsRow")
            .append("td").attr("colspan", 4).attr("dir", "ltr");
        cell.html("<p>Loading...</p>");
        loadQuotationRows(top[+row.dataset.i]).then(info => {
            showTextsOfQuotation(info.suraAya, info.rows, {qstart: info.qstart, qend: info.qend, count: info.citations.length}, cell);
        }).catch(error => {
            console.error(error);
            cell.html("<p>The texts of this quotation could not be loaded.</p>");
        });
    });
    addRows(tableStep);
}

/* Show the table of the quotations that occur in a sura or a verse (after a click in the sura-level or verse-level graph)
   type: "sura" or "verse"
   id: the number of the sura ("2") or the verse ("2.255") */
function showQuotationsOf(type, id){
    tableSelection = {type, id};
    showSelectionTimeline(type, id);
    const thisSelection = ++selectionCounter;
    if (type === "verse") {
        // the quotations of a verse: the same table as for a word of the heat map (with the texts that cite a quotation)
        const [sura, aya] = id.split(".");
        d3.select("#table").html(`<div><p>Loading the quotations of verse ${id}...</p></div>`);
        loadResolvedAyaData(sura, aya).then(rows => {
            if (thisSelection !== selectionCounter) {
                return;   // the user has clicked on something else in the meantime
            }
            d3.select("#table").html('<div id="verseQuotations" dir="ltr"></div>');
            showQuotationTable(id, filterVerseRows(rows, id), null, "#verseQuotations");
        }).catch(error => {
            console.error(error);
            if (thisSelection === selectionCounter) {
                d3.select("#table").html(`<div><p>The quotations of verse ${id} could not be loaded.</p></div>`);
            }
        });
        return;
    }
    const range = (type === "sura") ? quranRanges.suras[id] : quranRanges.verses[id];
    const name = (type === "sura") ? `sura ${id}` : `verse ${id}`;
    d3.select("#table").html(`<div><p>Loading the quotations of ${name}...</p></div>`);
    Promise.all([ngramsPromise || loadNgrams(), repeatedNgramsReady]).then(([data]) => new Promise(resolve => {
        // (merging the quotations can take seconds if a filter has changed: first let the page show the timeline)
        setTimeout(() => resolve(data), 0);
    })).then(data => {
        if (thisSelection !== selectionCounter) {
            return;   // the user has clicked on something else in the meantime
        }
        const merged = mergeFilteredNgrams(data);
        const inPart = filterQuotationsByRange(merged, repeatedNgramsD, qTokenIndexD, range[0], range[1]);
        showQuotationLevelTable(inPart, {
            intro: `Quotations of ${name}`,
            note: `; words in grey are outside the ${type}`,
            verseHtml: q => getVersesInPart(q.appearances),
            textHtml: q => quotationHtmlInRange(q, range)
        });
    }).catch(error => {
        console.error(error);
        if (thisSelection === selectionCounter) {
            d3.select("#table").html(`<div><p>The quotations of ${name} could not be loaded.</p></div>`);
        }
    });
}

/* ---- Timelines: the number of citations by the date of the texts, like the OpenITI NgramReader (Maxim Romanov) ----
   The date of a text is the death date of its author (AH), not the date of the text: the citing was done in the decades before.
   Therefore the texts are grouped in periods of 25 years (a period is called by its last year: 100 is 76-100 AH), and the numbers
   of the periods are smoothed with LOESS (local quadratic regression with tricube weights, like R's loess): each smoothed point is
   fitted on the nearest periods; the "span" is the fraction of the periods that is used (0.2 at the start, as in the NgramReader).
   A period without text has no rate (no bar, a gap if the numbers are not smoothed); in the smoothing it counts as 0, like in the NgramReader. */
const TIMELINE_PERIOD = 25;                        // years
const TIMELINE_FIRST_PERIOD = 0;                 // the periods that are shown (as in the NgramReader): 100 (76-100 AH) to 1400 AH
const TIMELINE_LAST_PERIOD = 1450;
const TIMELINE_SPANS = [[0, "none"], [0.15, "light"], [0.2, "medium"], [0.3, "strong"]];   // [span, name]
var timelineHelpOpen = false;                      // the explanation of the graph is shown
const TIMELINE_HELP = `
    <p><b>How to read this graph</b></p>
    <ul>
      <li><b>What it shows:</b> how often the Qurʾān text (this sura, verse or quotation) is quoted by texts from different periods of Islamic history. Each grey bar is a period of 25 years.</li>
      <li><b>Which year?</b> A text is dated by the year in which its author died, not by when it was written. Authors quoted the Qurʾān throughout their lives, so a bar really stands for the decades before that date.</li>
      <li><b>"Per million words":</b> later centuries have far more surviving text than early ones, so a plain count would mostly show how much text there is. Here the number of citations is divided by the amount of text in the period (shown per million words), so that a high bar means that the text is quoted <i>more often</i>, not that there is more text. Switch it off to see the plain number of citations.</li>
      <li><b>The blue line</b> averages each period with the periods around it, to show the overall trend instead of all the ups and downs of the individual bars. One tall bar can be a coincidence, for example one long book that quotes the passage many times. The setting "smoothing" makes the line smoother (strong) or turns it off (none).</li>
      <li><b>Be careful with the earliest periods</b> (before about 200 AH): very little text has survived from then, so a tall bar may rest on just one or two books. Hover over a bar to see how many words of text it is based on.</li>
      <li><b>Filters:</b> the graph follows the genre, century and year filters (and the search term) in "Filters and Settings".</li>
    </ul>`;
var timelineSpan = 0.2;                            // the smoothing: the fraction of the periods of each fit (0: none)
var timelinePerMillion = true;                     // citations per million words (otherwise: citations per period)

/* Whether a period is one of the periods that are shown */
function inTimelineRange(period) {
    return period >= TIMELINE_FIRST_PERIOD && period <= TIMELINE_LAST_PERIOD;
}

/* The first and the last period that are shown: all of them, or, if the year and century filters are set, the periods of those years */
function timelineRange() {
    const value = id => +document.getElementById(id).value;
    const [yearMin, yearMax, centuryMin, centuryMax] = ["yearInputMin", "yearInputMax", "centuryInputMin", "centuryInputMax"].map(value);
    const from = Math.max(yearMin, (centuryMin - 1) * 100 + 1);
    const to = Math.min(yearMax, centuryMax * 100);
    if (![from, to].every(Number.isFinite) || from > to) {
        return [TIMELINE_FIRST_PERIOD, TIMELINE_LAST_PERIOD];
    }
    return [from <= 1 ? TIMELINE_FIRST_PERIOD : Math.max(TIMELINE_FIRST_PERIOD, periodOf(from)),
            Math.min(TIMELINE_LAST_PERIOD, periodOf(to))];
}

/* The period of a year: the last year of the period (1-25: 25, 26-50: 50, ...) */
function periodOf(year) {
    return Math.max(1, Math.ceil(year / TIMELINE_PERIOD)) * TIMELINE_PERIOD;
}

/* Smooth a series with LOESS: a local quadratic regression, each point fitted on the q = floor(n * span) nearest points
   with tricube weights (1 - (distance / distance of the farthest of the q points) ^ 3) ^ 3.
   points: [{x, y}, ...] sorted by x. Returns the smoothed y values (not below 0). Without enough points: the values themselves. */
function loessSmooth(points, span, fullCount) {
    const n = points.length;
    // (the number of points of a fit does not shrink if the filters show fewer periods: it is a share of all the periods)
    const q = Math.min(n, Math.floor(Math.max(n, fullCount || 0) * span));
    if (!span || q < 4) {
        return points.map(p => p.y);
    }
    return points.map(point => {
        const nearest = points.map(p => ({x: p.x, y: p.y, d: Math.abs(p.x - point.x)})).sort((a, b) => a.d - b.d).slice(0, q);
        const h = nearest[q - 1].d || 1;
        // the weighted sums for the normal equations of a + b*u + c*u^2 (u: the distance from the point; the fit at u = 0 is a):
        const s = new Array(5).fill(0);   // sums of w * u^k
        const t = new Array(3).fill(0);   // sums of w * u^k * y
        for (const p of nearest) {
            const r = p.d / h;
            const w = r < 1 ? Math.pow(1 - r * r * r, 3) : 0;
            const u = p.x - point.x;
            for (let k = 0; k < 5; k++) s[k] += w * Math.pow(u, k);
            for (let k = 0; k < 3; k++) t[k] += w * Math.pow(u, k) * p.y;
        }
        // solve the 3x3 system (Cramer's rule); without a solution (for example fewer than 3 points with a weight): the weighted mean
        const det = (a, b, c, d, e, f, g, h2, i) => a * (e * i - f * h2) - b * (d * i - f * g) + c * (d * h2 - e * g);
        const D = det(s[0], s[1], s[2], s[1], s[2], s[3], s[2], s[3], s[4]);
        const fit = Math.abs(D) > 1e-9 * Math.max(1, Math.abs(s[0] * s[2] * s[4]))
            ? det(t[0], s[1], s[2], t[1], s[2], s[3], t[2], s[3], s[4]) / D
            : (s[0] ? t[0] / s[0] : point.y);
        return Math.max(0, fit);
    });
}

/* The number of words of the texts of each period (Map: period -> words) that agree with the century, year and genre filters
   (the result is kept until the filters change) */
var wordsPerPeriodCache = {key: null, words: null};
function wordsPerPeriod() {
    const value = id => +document.getElementById(id).value;
    const [yearMin, yearMax, centuryMin, centuryMax] = ["yearInputMin", "yearInputMax", "centuryInputMin", "centuryInputMax"].map(value);
    const genres = activeGenres();
    const key = [yearMin, yearMax, centuryMin, centuryMax, genres ? Array.from(genres).sort().join("") : "", textSizes ? textSizes.length : 0].join("|");
    if (wordsPerPeriodCache.key === key) {
        return wordsPerPeriodCache.words;
    }
    const words = new Map();
    for (const t of textSizes || []) {
        if (t.year >= yearMin && t.year <= yearMax && t.century >= centuryMin && t.century <= centuryMax && t.words > 0
            && inTimelineRange(periodOf(t.year)) && matchesGenre(t.genre, genres)) {
            words.set(periodOf(t.year), (words.get(periodOf(t.year)) || 0) + t.words);
        }
    }
    wordsPerPeriodCache = {key, words};
    return words;
}

/* The points of a timeline.
   counts: Map: year -> number of citations; words: Map: period -> number of words of the texts, or null for citations per period
   Returns {periods: [{period, value (not smoothed: NaN if there is no text in the period), smooth (smoothed), words}]}
   With words: the value is citations per million words (relative frequency, like the NgramReader, but per million words) */
function timelinePoints(counts, words, span) {
    const cites = new Map();
    counts.forEach((n, year) => {
        if (year >= 1 && inTimelineRange(periodOf(year))) cites.set(periodOf(year), (cites.get(periodOf(year)) || 0) + n);
    });
    const periods = [];
    const [firstPeriod, lastPeriod] = timelineRange();
    for (let period = firstPeriod; period <= lastPeriod; period += TIMELINE_PERIOD) {
        const n = cites.get(period) || 0;
        const w = words ? (words.get(period) || 0) : null;
        periods.push({period, cites: n, words: w, value: words ? (w ? 1e6 * n / w : NaN) : n});
    }
    // (a period without a rate counts as 0 in the smoothing, as in the NgramReader)
    const smooth = loessSmooth(periods.map(p => ({x: p.period, y: Number.isFinite(p.value) ? p.value : 0})), span,
                         (TIMELINE_LAST_PERIOD - TIMELINE_FIRST_PERIOD) / TIMELINE_PERIOD + 1);
    periods.forEach((p, i) => { p.smooth = smooth[i]; });
    return {periods};
}

/* Draw a timeline in an element (a d3 selection), with the controls for the smoothing and for the numbers per million words.
   title: what the numbers are of ("sura 2"); counts: Map: year -> number of citations */
function drawTimeline(element, title, counts) {
    element.html("");
    const head = element.append("div").attr("class", "timeline-head").attr("dir", "ltr");
    const heading = head.append("span");
    heading.append("strong").text(`Citations of ${title} over time`);
    // the info icon: how to read the graph (the text stays open or closed when the graph is drawn again)
    heading.append("button").attr("type", "button").attr("class", "info-icon").attr("title", "How to read this graph")
        .attr("aria-label", "How to read this graph").attr("aria-expanded", timelineHelpOpen).text("i")
        .on("click", () => { timelineHelpOpen = !timelineHelpOpen; drawTimeline(element, title, counts); });
    if (timelineHelpOpen) {
        element.append("div").attr("class", "timeline-help").attr("dir", "ltr").html(TIMELINE_HELP);
    }
    const controls = head.append("span").attr("class", "timeline-controls");
    const smoothing = controls.append("label").attr("title", "The texts are dated by the death of their author: the numbers of the periods of 25 years are smoothed with LOESS (local regression) over the nearest periods, as in the OpenITI NgramReader (the span is the share of the periods that is used: 15%, 20% or 30%)");
    smoothing.append("span").text("smoothing: ");
    const select = smoothing.append("select");
    for (const [span, name] of TIMELINE_SPANS) {
        select.append("option").attr("value", span).property("selected", span === timelineSpan).text(span ? `${name} (${span * 100}%)` : name);
    }
    const perMillion = controls.append("label").attr("title", "Divide the citations by the number of words of all the texts of the period (that agree with the century, year and genre filters)");
    const box = perMillion.append("input").attr("type", "checkbox").property("checked", timelinePerMillion);
    perMillion.append("span").text(" per million words");
    select.on("change", function() { timelineSpan = +this.value; drawTimeline(element, title, counts); });
    box.on("change", function() { timelinePerMillion = this.checked; drawTimeline(element, title, counts); });

    const body = element.append("div");
    const draw = () => {
        body.html("");
        if (timelinePerMillion && !textSizes) {
            body.append("p").text("Loading the sizes of the texts...");
            loadTextSizes().then(() => draw()).catch(() => {
                timelinePerMillion = false;
                draw();
            });
            return;
        }
        const words = timelinePerMillion ? wordsPerPeriod() : null;
        const {periods} = timelinePoints(counts, words, timelineSpan);
        const shown = periods;
        if (counts.size === 0 || !periods.some(p => p.cites > 0)) {
            body.append("p").text("No citations agree with the filters.");
            return;
        }
        const unit = timelinePerMillion ? "citations per million words" : `citations per ${TIMELINE_PERIOD} years`;
        const pageWidth = document.getElementById("page").clientWidth - 30;
        const margin = {top: 12, right: 16, bottom: 40, left: pageWidth < 500 ? 46 : 60};
        const width = Math.max(200, Math.min(pageWidth, 900) - margin.left - margin.right);
        const height = 220;
        const [firstPeriod, lastPeriod] = timelineRange();
        const first = firstPeriod - TIMELINE_PERIOD;
        const x = d3.scaleLinear().domain([first, lastPeriod]).range([0, width]);
        const barWidth = Math.max(1, x(first + TIMELINE_PERIOD) - x(first) - 2);
        const top = d3.max(shown, p => Math.max(Number.isFinite(p.value) ? p.value : 0, p.smooth || 0)) || 1;
        const y = d3.scaleLinear().domain([0, top]).nice().range([height, 0]);
        const svg = body.append("svg").attr("width", width + margin.left + margin.right).attr("height", height + margin.top + margin.bottom)
            .append("g").attr("transform", `translate(${margin.left},${margin.top})`);
        svg.append("g").attr("transform", `translate(0,${height})`).call(d3.axisBottom(x).ticks(Math.max(3, Math.floor(width / 70))).tickFormat(d3.format("d")));
        // (plain numbers: 0.8, 200, 1,500; the SI format would write 0.8 as "800m" and 1,500 as "1.5k")
        svg.append("g").call(d3.axisLeft(y).ticks(5).tickFormat(v => d3.format(",.2~f")(v)));
        svg.append("text").attr("x", width / 2).attr("y", height + 34).attr("text-anchor", "middle").attr("font-size", 12).attr("fill", "#555")
            .text("year of the text (AH: death of the author), periods of 25 years");
        svg.append("text").attr("transform", "rotate(-90)").attr("x", -height / 2).attr("y", -margin.left + 12).attr("text-anchor", "middle")
            .attr("font-size", 11).attr("fill", "#555").text(unit);
        // a bar for each period (light grey if it is smoothed, and for the periods with too little text), behind the curve:
        svg.selectAll(".period").data(shown.filter(p => Number.isFinite(p.value))).enter().append("rect").attr("class", "period")
            .attr("x", d => x(d.period - TIMELINE_PERIOD) + 1).attr("width", barWidth)
            .attr("y", d => y(d.value)).attr("height", d => y(0) - y(d.value))
            .attr("fill", timelineSpan ? "#d5dce3" : "#2c5b87");
        if (timelineSpan) {
            const line = d3.line().x(d => x(d.period - TIMELINE_PERIOD / 2)).y(d => y(d.smooth));
            svg.append("path").datum(shown).attr("d", line).attr("fill", "none").attr("stroke", "#2c5b87").attr("stroke-width", 2);
        }
        // the tooltips: one for the bar of the period under the mouse (or the finger) and one for the curve, if the pointer
        // is near it (the bar is marked with a darker colour, the curve with a dot)
        const rule = svg.append("line").attr("y1", 0).attr("y2", height).attr("stroke", "#888").attr("stroke-dasharray", "3 3").style("display", "none");
        const barMark = svg.append("rect").attr("fill", "#2c5b87").attr("opacity", 0.35).style("display", "none").style("pointer-events", "none");
        const dot = svg.append("circle").attr("r", 4).attr("fill", "#2c5b87").style("display", "none").style("pointer-events", "none");
        const readout = svg.append("text").attr("x", 6).attr("y", 12).attr("font-size", 12).attr("fill", "#333")
            .style("paint-order", "stroke").style("stroke", "white").style("stroke-width", "4px");
        // (numbers in plain digits, without scientific notation: 2,260 / 12.5 / 0.37)
        const fmt = v => v > 0 && v < 0.01 ? "<0.01" : d3.format(v >= 100 ? ",.0f" : v >= 10 ? ",.1~f" : ",.2~f")(v);
        const count = n => `${d3.format(",")(n)} ${n === 1 ? "citation" : "citations"}`;
        const showLines = lines => {
            readout.text(null);
            lines.forEach((line, i) => readout.append("tspan").attr("x", 6).attr("dy", i ? 16 : 0).text(line));
        };
        // the bar: what the bar shows (without the smoothing). noun: "sura", "verse" or "quotation"
        const noun = title.startsWith("sura") ? "sura" : title.startsWith("verse") ? "verse" : "quotation";
        const barLines = (period, p) => {
            const who = `Authors who died between ${period - TIMELINE_PERIOD + 1} and ${period} AH`;
            if (!timelinePerMillion) {
                return [`${who} cite this ${noun} ${p.cites === 1 ? "once" : `${d3.format(",")(p.cites)} times`}.`];
            }
            if (!p.words) {
                return [`The corpus has no text by authors who died between ${period - TIMELINE_PERIOD + 1} and ${period} AH.`];
            }
            return [`${who} cite this ${noun} ${fmt(p.value)} times per million words`,
                    `(${count(p.cites)} in ${d3.format(",")(p.words)} words of text).`];
        };
        // the curve: the text of the bar, and the smoothed number with the reason for the smoothing
        const curveLines = (period, p) => [...barLines(period, p),
            `Smoothed curve: ${fmt(p.smooth)}, the average of this period and its neighbours,`,
            "to show lasting changes rather than chance differences between periods."];
        svg.append("rect").attr("width", width).attr("height", height).attr("fill", "transparent").style("touch-action", "pan-y")
            .on("pointermove pointerdown", event => {
                const [px, py] = d3.pointer(event);
                const period = periodOf(Math.ceil(x.invert(px)));
                const p = shown.find(d => d.period === period);
                const centre = x(period - TIMELINE_PERIOD / 2);
                rule.attr("x1", centre).attr("x2", centre).style("display", null);
                if (!p) {
                    showLines([]);
                    barMark.style("display", "none");
                    dot.style("display", "none");
                    return;
                }
                // near the curve (within 10 pixels, only if there is a curve): the tooltip of the curve; otherwise that of the bar
                if (timelineSpan && Math.abs(py - y(p.smooth)) <= 10) {
                    dot.attr("cx", centre).attr("cy", y(p.smooth)).style("display", null);
                    barMark.style("display", "none");
                    showLines(curveLines(period, p));
                } else {
                    dot.style("display", "none");
                    const top = Number.isFinite(p.value) ? y(p.value) : y(0);
                    barMark.attr("x", x(period - TIMELINE_PERIOD) + 1).attr("width", barWidth).attr("y", top).attr("height", y(0) - top).style("display", null);
                    showLines(barLines(period, p));
                }
            })
            .on("pointerleave", () => { rule.style("display", "none"); barMark.style("display", "none"); dot.style("display", "none"); readout.text(""); });
    };
    draw();
}

/* The rows of the data of the graphs (see currentQdata) by sura and by verse: made once for each version of the data
   (it has more than a million rows: a scan for every click would take too long) */
var timelineIndexes = new WeakMap();
function timelineIndex(rows) {
    if (!timelineIndexes.has(rows)) {
        const bySura = new Map();
        const byVerse = new Map();
        for (const d of rows) {
            if (!bySura.has(d.sura)) bySura.set(d.sura, []);
            bySura.get(d.sura).push(d);
            if (!byVerse.has(d.sura_aya)) byVerse.set(d.sura_aya, []);
            byVerse.get(d.sura_aya).push(d);
        }
        timelineIndexes.set(rows, {bySura, byVerse});
    }
    return timelineIndexes.get(rows);
}

/* The timeline of the selected sura or verse (below the graphs): the citations that agree with the century and year filters
   (and the genre filter: see currentQdata). It is drawn after the click that selected the sura or verse has been handled. */
var timelineTimer = null;
function showSelectionTimeline(type, id) {
    clearTimeout(timelineTimer);
    // (the card keeps its height while it loads: if it shrank, the page below it would jump, and the graphs would move away from the mouse)
    const card = d3.select("#timeline");
    const oldHeight = card.style("display") === "none" ? 0 : card.node().offsetHeight;
    card.style("display", null).style("min-height", oldHeight ? `${oldHeight}px` : null).html('<p class="timeline-note">Loading the timeline...</p>');
    timelineTimer = setTimeout(() => {
        const index = timelineIndex(currentQdata());
        const rows = (type === "sura" ? index.bySura.get(+id) : index.byVerse.get(id)) || [];
        const value = name => +document.getElementById(name).value;
        const [centuryMin, centuryMax, yearMin, yearMax] = ["centuryInputMin", "centuryInputMax", "yearInputMin", "yearInputMax"].map(value);
        const counts = new Map();
        for (const d of rows) {
            if (d.century >= centuryMin && d.century <= centuryMax && d.year >= yearMin && d.year <= yearMax) {
                counts.set(d.year, (counts.get(d.year) || 0) + d.count);
            }
        }
        // (the selection has changed in the meantime: removeAllGraphs has hidden the card)
        if (tableSelection && tableSelection.type === type && String(tableSelection.id) === String(id)) {
            drawTimeline(d3.select("#timeline"), type === "sura" ? `sura ${id} ${SURA_NAMES[id - 1]}` : `verse ${id}`, counts);
        }
        card.style("min-height", null);
    }, 0);
}

/*Display a table displaying the top X ngrams*/
function buildTableViz(){
    removeAllGraphs()
    setLocationSelects("", "");
    updateContentWidth();      // (the table is as wide as the page)
    // (the table needs the repeated ngrams to merge the same quotation at different locations)
    Promise.resolve(repeatedNgramsReady).then(() => loadNgramsAndBuildTable());
}

/* Load (once) the quotations of the whole Qurʾān (@ngrams_count) */
function loadNgrams(){
    if (!ngramsPromise) {
        const fp =  `${dataFolder}/@ngrams_count_${release}.csv`;
        ngramsPromise = d3.csv(fp).then(data => {
            data.forEach(d => {
                d.start_token = +d.start_token;
                d.end_token = +d.end_token;
                d.count = +d.count;
                d.year = +d.year;
                d.century = Math.ceil(d.year/100);
                d.len = d.end_token - d.start_token + 1;   // (the number of words)
            })
            ngrams = data;
            return data;
        });
        ngramsPromise.catch(() => { ngramsPromise = undefined; });   // (so that it can be tried again)
    }
    return ngramsPromise;
}

function loadNgramsAndBuildTable(){
    loadNgrams().then(buildTable);
}

/* The number of words that a row of a verse file (data/<sura>.<aya>.csv) covers is
   ngram_length + NGRAM_LENGTH_OFFSET. ngram_length is the number of words (data generated in 2026 or later; in older data
   it was the number of words minus one, which corresponds to an offset of 1). */
const NGRAM_LENGTH_OFFSET = 0;

var ayaDataCache = new Map();   // "sura.aya": promise of the rows of the file of that verse
var currentAyaKey = null;       // the verse that is shown below the plot
var verseOfToken = [];            // token index in the Qurʾān: index of its verse (in ayaKeys)
var qdataCache = new Map();       // like qdata, but for other settings: all locations and/or the search (see computeQdata)
var frequentList = null;          // the most frequent quotations: [{key, count}, ...] (see loadFrequentList)
var frequentChoice = new Set();   // the keys of the frequent quotations that the user has checked (to exclude)
var excluded = new Set();         // the keys of the quotations that are excluded now (frequentChoice, if "exclude" is checked)
var excludedVersion = 0;          // changes when the excluded quotations change (for the cache of the data)
const N_FREQUENT = 100;           // the number of frequent quotations in the list (the user can change it)
const MAX_FREQUENT = 2000;        // the largest number of frequent quotations in the list
var frequentAll = [];             // all quotations, sorted by frequency (frequentList is the start of it)
var frequentCollapsed = false;    // true: the card with the list of frequent quotations is minimized
var normTokens = [];              // token index in the Qurʾān: the normalised word (for the search)
var search = null;                // the search (see applySearch and buildSearch): null if there is no search term
var ayaWords = new Object();      // sura.aya: number of words of the verse
var suraWords = new Object();     // sura: number of words of the sura
var ayasInSura = new Object();  // sura: number of verses in the sura
var highlightedSura = null;     // the sura whose circle is red in the graph of suras
var highlightedVerse = null;    // the verse ("sura.aya") whose circle is red in the graph of verses
var suraLocked = false;         // True after a click on a bar of the graph of suras (hovering is disabled)
var tableSelection = null;      // {type, id} of the sura or verse of which the quotations are in the table (see showQuotationsOf)
var verseSura = null;           // the sura of which the verses are shown in the second graph (sura-level view)
var heatmapVerse = null;        // the verse of which the heat map is shown
var selectedWord = null;        // the word of that verse that the user has clicked on (number of the word in the verse)
var heatmapLocked = false;      // True after a click on a dot: hovering is disabled until the user clicks in a graph

/* Load (once) the quotations of a verse: data/<sura>.<aya>.csv */
function loadAyaData(sura, aya) {
    const key = `${sura}.${aya}`;
    if (!ayaDataCache.has(key)) {
        const promise = d3.csv(`${dataFolder}/${key}.csv`).then(rows => {
            rows.forEach(d => {
                d.ngram_start = +d.ngram_start;
                d.ngram_length = +d.ngram_length;
                d.century = +d.century;
                d.year = +d.year;
                d.sura = +sura;
                d.aya = +aya;
            });
            return rows;
        });
        promise.catch(() => ayaDataCache.delete(key));   // (so that it can be tried again)
        ayaDataCache.set(key, promise);
    }
    return ayaDataCache.get(key);
}

var ayaKeys = [];                       // all verses ("sura.aya") in the order of the Qurʾān
var resolvedAyaDataCache = new Map();   // "sura.aya": promise of the rows of the verse with the whole quotations

/* Load (once) the quotations of a verse, with the whole quotation of each row (qstart, qend, total):
   a quotation of several verses has a row in the file of each of its verses (see resolveWholeQuotations) */
function loadResolvedAyaData(sura, aya) {
    const key = `${sura}.${aya}`;
    if (!resolvedAyaDataCache.has(key)) {
        const promise = loadAyaData(sura, aya).then(rows => resolveWholeQuotations(key, rows, {
            loadRows: v => loadAyaData(...v.split(".")),
            neighbour: (v, dir) => ayaKeys[ayaTokenIndexD[v] - 1 + dir] || null,
            nWords: v => ayaTextD[v].split(" ").length,
            firstToken: v => quranRanges.verses[v][0],
            lengthOffset: NGRAM_LENGTH_OFFSET,
        }));
        promise.catch(() => resolvedAyaDataCache.delete(key));   // (so that it can be tried again)
        resolvedAyaDataCache.set(key, promise);
    }
    return resolvedAyaDataCache.get(key);
}

/* Show the text of a verse (when the mouse is over the dot at the top of its bar) */
function showAya(suraAya) {
    if (currentAyaKey === suraAya) {
        return;   // (it is shown already; this keeps the heat map if the mouse enters the same dot again)
    }
    currentAyaKey = suraAya;
    heatmapVerse = null;
    selectedWord = null;
    d3.select("#ayaTextDiv").html(
        verseBlockHtml(suraAya, `<p>${suraAya}: ${verseTextHtml(suraAya)}</p>`) +
        `<p dir="ltr" id="heatmapStatus"></p>`);
}

var verseSelectors = {};   // graph ("#scatter1", "#scatter2"): function that marks a sura or verse in the graph

/* The verse in the middle, with the buttons for the previous and the next verse and the text of those verses (grey) */
function verseBlockHtml(suraAya, currentHtml) {
    const i = ayaTokenIndexD[suraAya] - 1;
    const prev = ayaKeys[i - 1];
    const next = ayaKeys[i + 1];
    const neighbour = key => key ? `<p style="color: #999">${key}: ${ayaTextD[key]}</p>` : "";
    // (the text is right to left: the arrow to the right means previous, the arrow to the left means next)
    const button = (id, label, key) => `<button id="${id}" dir="ltr" data-verse="${key || ""}"${key ? "" : " disabled"}>${label}</button>`;
    return `<p dir="rtl">${button("prevVerseBtn", "Previous verse &rarr;", prev)} ` +
           `${button("nextVerseBtn", "&larr; Next verse", next)}</p>` +
           neighbour(prev) + currentHtml + neighbour(next);
}

/* Go to a verse (the buttons for the previous and the next verse): like a click on the verse in the graph */
function goToVerse(suraAya) {
    const sura = +suraAya.split(".")[0];
    if (suraVizBtn.checked && verseSura !== sura) {
        filterScatter2({sura});   // (the verses of the sura of the new verse)
    }
    heatmapLocked = true;
    setLocationSelects(sura, +suraAya.split(".")[1]);
    Object.values(verseSelectors).forEach(select => select(suraAya));
    showAyaHeatMap(suraAya);
    showQuotationsOf("verse", suraAya);
}

var locationSura = "";   // the sura that is selected (by a click on a bar or by the dropdowns): a number, or "" (none)
var locationAya = "";    // the verse (number in the sura) that is selected: a number, or "" (none)

/* The dropdowns and the buttons for the previous and next sura or verse, at the top of the card of a graph
   (same effect as a click on a bar).
   kind: "sura" (the graph of suras: a sura dropdown), "aya" (the verses of a sura: a verse dropdown) or
   "verses" (the graph of all verses: both).
   sura: the sura of the graph of kind "aya" */
var graphHelpOpen = false;   // the explanation of the graphs is shown

/* The explanation of a graph in plain words, for the current settings (bars or heat map, compare, numbers, locations, search).
   kind: "sura" (the graph of suras), "aya" (the verses of the selected sura) or "verses" (all verses) */
function graphHelpHtml(kind) {
    const heat = document.getElementById("heatPlotBtn").checked;
    const byGenre = compareGenre();
    const byCentury = document.getElementById("compareCentury").checked;
    const unit = kind === "sura" ? "sura" : "verse";
    const mark = heat ? "column" : "bar";
    const items = [];
    items.push(`<li><b>What it shows:</b> ${kind === "aya" ? "each " + mark + " is a verse of the selected sura" :
        kind === "verses" ? "each " + mark + " is a verse, in the order of the Qurʾān (sura 1 on the left)" : "each " + mark + " is a sura, in the order of the Qurʾān"}. ` +
        `${heat ? "The colour" : "The height"} is the number of <i>citations</i>: the number of times that words of this ${unit} are quoted word for word in the texts of the corpus. ` +
        `${unit === "verse" ? "A quotation that runs over several verses counts for each of them. " : ""}` +
        `A very short quotation (a few words) also counts, so some well-known phrases are cited very often.</li>`);
    if (heat) {
        items.push(`<li><b>Heat map:</b> the darker the colour, the more citations. ` +
            `${byGenre ? "Each row is a genre of text." : byCentury ? "Each row is a century (AH) of the texts that cite." : "There is one row: all texts together (tick \"century\" or \"genre\" under Compare by, to split it)."} ` +
            `The colour scale is not linear (a few ${unit}s are cited far more than the others, and this keeps the differences between the other ones visible): the legend above the graph shows the lightest and the darkest value.</li>`);
    } else if (byGenre || byCentury) {
        items.push(`<li><b>Panels:</b> there is a panel for each ${byGenre ? "genre" : "century (AH)"} of the texts that cite; all panels have the same scale, so that you can compare them.</li>`);
    }
    if (perMillionWords() && comparingGroups()) {
        items.push(`<li><b>Adjusted for subcorpus size:</b> there are more texts in some ${byGenre ? "genres" : "centuries"} than in others, so the numbers are divided by the number of words of all the texts of that ${byGenre ? "genre" : "century"} (and shown per million words). A number that would be below 1 is shown as 1.</li>`);
    }
    if (document.getElementById("relativeBtn").checked) {
        items.push(`<li><b>Relative numbers:</b> the citations are divided by the number of words of the ${unit}, so that long ${unit}s do not look more cited only because they are longer.</li>`);
    }
    items.push(`<li><b>Repeated phrases:</b> some phrases occur in several places in the Qurʾān (for example the basmala). ` +
        `${document.getElementById("allLocationsBtn").checked ? "Here a citation of such a phrase is counted at every place where it occurs." : "Here a citation of such a phrase is counted only at the first place where it occurs in the Qurʾān."} ` +
        `(You can change this with "Count citations at" in the filters and settings.)</li>`);
    if (search) {
        items.push(`<li><b>Search:</b> only the quotations that contain the search term are counted.</li>`);
    }
    items.push(`<li><b>Filters:</b> the graph follows the filters (genre, century, year, ...) in "Filters and Settings", except the length of the quotation.</li>`);
    items.push(`<li><b>Using the graph:</b> move the mouse over a ${mark} to see its ${unit} number; click on it to select it. ` +
        `${kind === "sura" ? "A click shows the verses of the sura in a graph below/besides it, a timeline and list of its citations across the corpus." :
        "A click shows the verse, a heat map of its words (the darker, the more quotations contain the word), and a timeline and list of its citations across the corpus."} ` +
        `You can also use the drop-down lists, or the keyboard: left and right arrow to move along the ${mark}s sequentially, up and down arrow to go to ${mark} with the next higher or lower number of citations, and Enter to select it. ` +
        `A second click on the selected ${mark} deselects it.</li>`);
    return `<p><b>How to read this graph</b></p><ul>${items.join("")}</ul>`;
}

/* Show or hide the explanation in the graphs (the controls of each graph have it) */
function refreshGraphHelp() {
    d3.selectAll(".graph-controls").each(function() {
        const box = d3.select(this);
        box.select(".graph-help").remove();
        box.select(".info-icon").attr("aria-expanded", graphHelpOpen);
        if (graphHelpOpen) {
            box.append("div").attr("class", "graph-help").attr("dir", "ltr").html(graphHelpHtml(box.attr("data-kind")));
        }
    });
}

function addLocationControls(container, kind, sura) {
    const box = d3.select(container).insert("div", ":first-child")
        .attr("class", "graph-controls").attr("data-kind", kind).attr("data-sura", sura || "");
    const step = (cls, label, title, onClick) => box.append("button").attr("type", "button").attr("class", cls)
        .attr("title", title).html(label).on("click", onClick);
    if (kind !== "aya") {
        box.append("span").text("Select a sura:");
        step("suraPrev", "&lt;", "Previous sura", () => goToSura(+locationSura - 1));
        box.append("select").attr("class", "suraSelect").attr("title", "Select a sura: the same as a click on its bar")
            .on("change", function() {
                if (this.value) { goToSura(+this.value); }
            })
            .selectAll("option").data(["", ...d3.range(1, 115)]).enter().append("option")
                .attr("value", d => d).text(d => d ? `${d}. ${SURA_NAMES[d - 1]}` : "-");
        step("suraNext", "&gt;", "Next sura", () => goToSura(+locationSura + 1));
    }
    if (kind !== "sura") {
        if (kind === "verses") { box.append("span").attr("class", "gap"); }
        box.append("span").text("Select a verse:");
        step("ayaPrev", "&lt;", "Previous verse", () => goToVerse(neighbourVerse(box, -1)));
        box.append("select").attr("class", "ayaSelect").attr("title", "Select a verse: the same as a click on its bar")
            .on("change", function() {
                const s = controlsSura(box);
                if (s && this.value) { goToVerse(`${s}.${this.value}`); }
            });
        step("ayaNext", "&gt;", "Next verse", () => goToVerse(neighbourVerse(box, +1)));
    }
    box.append("button").attr("type", "button").attr("class", "info-icon").attr("title", "How to read this graph")
        .attr("aria-label", "How to read this graph").text("i")
        .on("click", () => { graphHelpOpen = !graphHelpOpen; refreshGraphHelp(); });
    refreshLocationControls(box);
    if (graphHelpOpen) {
        refreshGraphHelp();
    }
}

/* The sura of the verses of the controls of a graph: the sura of the graph of verses of a sura, or the selected sura */
function controlsSura(box) {
    return +box.attr("data-sura") || +locationSura || 0;
}

/* The verse ("sura.aya") before or after the verse in the dropdown (the first verse of the sura if none is selected) */
function neighbourVerse(box, direction) {
    const s = controlsSura(box);
    const aya = box.select(".ayaSelect").property("value");
    if (!aya) {
        return direction > 0 ? `${s}.1` : null;
    }
    return ayaKeys[ayaTokenIndexD[`${s}.${aya}`] - 1 + direction] || null;
}

/* Show the selected sura and verse in the dropdowns of a graph, and enable the buttons that can be used */
function refreshLocationControls(box) {
    const suraSelect = box.select(".suraSelect");
    if (!suraSelect.empty()) {
        suraSelect.property("value", locationSura);
        box.select(".suraPrev").property("disabled", !(+locationSura > 1));
        box.select(".suraNext").property("disabled", +locationSura >= 114);
    }
    const ayaSelect = box.select(".ayaSelect");
    if (!ayaSelect.empty()) {
        const s = controlsSura(box);
        if (ayaSelect.attr("data-sura") !== String(s)) {   // (the verses of another sura)
            ayaSelect.selectAll("option").remove();
            ayaSelect.selectAll("option").data(["", ...d3.range(1, (s ? ayasInSura[s] : 0) + 1)]).enter()
                .append("option").attr("value", d => d).text(d => d || "-");
            ayaSelect.attr("data-sura", s);
        }
        ayaSelect.property("value", (+locationSura === s || !+locationSura) ? locationAya : "");
        box.select(".ayaPrev").property("disabled", !neighbourVerse(box, -1));
        box.select(".ayaNext").property("disabled", !neighbourVerse(box, +1));
    }
}

/* Show a sura and a verse in the dropdowns of the graphs (the empty string: nothing selected; the graphs do not change) */
function setLocationSelects(sura, aya) {
    locationSura = sura;
    locationAya = aya;
    colorSelectedSura();
    d3.selectAll(".graph-controls").each(function() { refreshLocationControls(d3.select(this)); });
}

/* Select a sura (the dropdown): like a click on the bar of the sura in the graph of suras;
   in the graph of verses (which has no bars for suras): the first verse of the sura */
function goToSura(sura) {
    if (!suraVizBtn.checked) {
        goToVerse(`${sura}.1`);
        return;
    }
    setLocationSelects(sura, "");
    d3.select("#ayaTextDiv").html("");
    currentAyaKey = null;
    heatmapVerse = null;
    selectedWord = null;
    filterScatter2({sura});    // (the verses of the sura)
    suraLocked = true;
    if (verseSelectors["#scatter1"]) {
        verseSelectors["#scatter1"](`${sura}.1`);   // (marks the bar of the sura)
    }
    showQuotationsOf("sura", String(sura));
}

d3.select("#ayaTextDiv").on("click.verseButtons", event => {
    const button = event.target.closest("#prevVerseBtn, #nextVerseBtn");
    if (button && button.dataset.verse) {
        goToVerse(button.dataset.verse);
    }
});

/* Show the verse with each word coloured by the number of quotations that contain the word

   (Earlier observation: the last part of a verse seemed to be reused more often than the beginning.
   To be checked in the data: the cause can be the data, not the code.) */
function showAyaHeatMap(suraAya) {
    const [sura, aya] = suraAya.split(".");
    showAya(suraAya);   // (does nothing if the verse is shown already)
    d3.select("#heatmapStatus").text("Loading the heat map...");
    loadResolvedAyaData(sura, aya).then(rows => {
        if (currentAyaKey !== suraAya) {
            return;   // the mouse has moved to another verse in the meantime
        }
        const filteredRows = filterVerseRows(rows, suraAya);
        d3.select("#ayaTextDiv").html(formatAyaHeatMap(suraAya, filteredRows));
        heatmapVerse = suraAya;
        // select a word: show the quotations that contain the word
        const selectWord = word => {
            selectedWord = word;
            d3.selectAll("#ayaTextDiv span[data-word]").style("outline", null);
            d3.select(`#ayaTextDiv span[data-word="${word}"]`).style("outline", "2px solid black");
            showQuotationsOfWord(suraAya, filteredRows, word);
        };
        d3.selectAll("#ayaTextDiv span[data-word]").on("click", function() {
            // (a second click on the selected word closes the table of its quotations)
            if (selectedWord === +this.dataset.word) {
                unselectWord();
            } else {
                selectWord(+this.dataset.word);
            }
        });
        if (selectedWord && !d3.select("#wordDetails").empty() && !d3.select(`#ayaTextDiv span[data-word="${selectedWord}"]`).empty()) {
            selectWord(selectedWord);   // (the filters have changed: the same word stays selected)
        }
    }).catch(error => {
        console.error(error);
        if (currentAyaKey === suraAya) {
            d3.select("#heatmapStatus").text("The heat map is not available (click in the graph, and then on the dot to try again).");
        }
    });
}

/* Close the table of the quotations of the word that was clicked in the heat map of a verse */
function unselectWord() {
    selectedWord = null;
    d3.selectAll("#ayaTextDiv span[data-word]").style("outline", null);
    d3.select("#wordDetails").html("");
}
// a click elsewhere does the same; not a click in that table (or the pop-up of one of its texts), on a word, or on the
// filters and settings (with other filters, the same word stays selected)
document.addEventListener("click", event => {
    if (selectedWord && !event.target.closest("#wordDetails, #ayaTextDiv span[data-word], .edition-popup, #controls, .toolbars, #frequentPanel")) {
        unselectWord();
    }
}, true);

/* The sizes of the texts (number of words): [{year, century, genre, words}, ...] (data/@text_sizes_<release>.csv);
   they are loaded when the user asks for numbers per million words (see corpusSizeChanged) */
var textSizes = null;
var textSizesPromise;
function loadTextSizes() {
    if (!textSizesPromise) {
        textSizesPromise = d3.csv(`${dataFolder}/@text_sizes_${release}.csv`).then(rows => {
            textSizes = rows.map(r => ({year: +r.year, century: Math.ceil(+r.year / 100), genre: r.genre,
                                        words: r.n_words === "" ? NaN : +r.n_words}));
            return textSizes;
        });
        textSizesPromise.catch(() => { textSizesPromise = undefined; });   // (so that it can be tried again)
    }
    return textSizesPromise;
}

/* Whether the numbers are per million words of the genre or century (the checkbox "adjust for subcorpus size") */
function perMillionWords() {
    return document.getElementById("perMillionBtn").checked;
}

/* Whether the graphs compare the centuries or the genres */
function comparingGroups() {
    return document.getElementById("compareCentury").checked || document.getElementById("compareGenre").checked;
}

/* The buttons for the corpus size can only be used if the graphs compare centuries or genres (and are not the table) */
function updateCorpusToggle() {
    d3.select("#corpusToggle").classed("disabled", !comparingGroups() || tableVizBtn.checked);
}

/* The user has (un)checked "adjust for subcorpus size" (show the numbers per million words of the genre or century) */
function corpusSizeChanged() {
    const status = d3.select("#corpusStatus");
    if (!perMillionWords()) {
        status.text("");
        updateVisuals();
        return;
    }
    status.text("Loading...");
    loadTextSizes().then(() => {
        status.text("");
        updateVisuals();
    }).catch(error => {
        console.error(error);
        status.text("The sizes of the texts could not be loaded.");
        document.getElementById("perMillionBtn").checked = false;
    });
}

/* The factor that turns the number of citations of a genre or century into the number per million words:
   a function of the genre letter (or "NA"), or of the century if byGenre is false: 1000000 / the number of words of the texts
   of the genre or century that agree with the filters (see corpusSizes), or 0 if there are no such texts.
   Returns null if the numbers are not per million words (or the sizes of the texts have not been loaded) */
function corpusScaleFunction(byGenre) {
    if (!perMillionWords() || !textSizes) {
        return null;
    }
    const value = id => +d3.select(`#${id}`).property("value");
    const sizes = corpusSizes(textSizes, byGenre, {
        centuryMin: value("centuryInputMin"), centuryMax: value("centuryInputMax"),
        yearMin: value("yearInputMin"), yearMax: value("yearInputMax"), genres: activeGenres()});
    return key => sizes.get(key) ? 1e6 / sizes.get(key) : 0;
}

/* The names of the texts (version URIs of the OpenITI corpus) by the text_id of the verse files */
var textIdsPromise;
function loadTextIds() {
    if (!textIdsPromise) {
        textIdsPromise = d3.json("resources/@text_ids.json");
        textIdsPromise.catch(() => { textIdsPromise = undefined; });   // (so that it can be tried again)
    }
    return textIdsPromise;
}

// the versions that are uncorrected OCR (the tag UNCORRECTED_OCR in the OpenITI metadata: see step2_post_process.py)
const OCR_WARNING = "Uncorrected OCR text. Text quality may be low. This text is not meant for human readers";
var uncorrectedOcrPromise;
function loadUncorrectedOcr() {
    if (!uncorrectedOcrPromise) {
        uncorrectedOcrPromise = d3.json("resources/@uncorrected_ocr.json").then(uris => new Set(uris))
            .catch(() => {
                console.warn("resources/@uncorrected_ocr.json was not found: no warnings for uncorrected OCR.");
                return new Set();
            });
    }
    return uncorrectedOcrPromise;
}

/* The version URI without the extension of the file (for example .mARkdown) */
function withoutExtension(textUri) {
    return textUri.replace(/\.(mARkdown|completed|inProgress)$/, "");
}

/* The whole quotation (see quotationsAtWord) as html: the words that are not in the verse are grey,
   the word that the user has selected (its token index in the Qurʾān) is bold,
   the words of the search term are bold and italic */
function quotationHtml(suraAya, q, selectedToken) {
    const [first, last] = quranRanges.verses[suraAya];
    const hits = searchHits(q.qstart, q.qend);
    const words = [];
    const marked = [];
    for (let i = q.qstart; i <= q.qend; i++) {
        const text = markedWord(qTokensD[i][0], hits && hits.has(i), i === selectedToken);
        words.push((i < first || i > last) ? `<span style="color: #999">${text}</span>` : text);
        if (i === selectedToken || (hits && hits.has(i))) {
            marked.push(i - q.qstart);
        }
    }
    // (the selected word before the words of the search term; without both: the words in this verse)
    if (selectedToken !== null && selectedToken !== undefined) {
        marked.unshift(selectedToken - q.qstart);
    } else if (!marked.length) {
        marked.push(Math.max(0, first - q.qstart));
    }
    return shortenQuotation(words, marked);
}

/* "1 text", "2 texts" */
function plural(n, one, many) {
    return `${n} ${n === 1 ? one : many}`;
}

/* Show the quotations of a verse that contain a word (after a click on the word in the heat map),
   with the number of citations (the number of times that the quotation is cited in the corpus).
   A click on a quotation shows the texts in which it is cited. */
function showQuotationsOfWord(suraAya, rows, word) {
    showQuotationTable(suraAya, rows, word, "#wordDetails");
}

/* The table of the quotations of a verse that contain a word, or of all its quotations (word is null), in an element */
function showQuotationTable(suraAya, rows, word, target) {
    const quotations = quotationsAtWord(rows, word, NGRAM_LENGTH_OFFSET);
    const words = ayaTextD[suraAya].split(" ");
    // the citations of the verse that contain the word (a citation is one place in a text that cites a quotation):
    const covering = word === null ? rows
        : rows.filter(d => d.ngram_start <= word && word <= d.ngram_start + d.ngram_length + NGRAM_LENGTH_OFFSET - 1);
    const nTexts = new Set(covering.map(d => d.text_id)).size;
    const what = word === null ? "" : ` ${quotations.length === 1 ? "contains" : "contain"} the word <span dir="rtl">${words[word - 1]}</span>,`;
    let html = `<p>${plural(quotations.length, "different quotation", "different quotations")} of verse ${suraAya}${what} ` +
               `cited ${plural(covering.length, "time", "times")} in ${plural(nTexts, "text", "texts")} ` +
               `(words in grey are in the neighbouring verses; click on a quotation to see the texts in which it is cited):</p>`;
    html += '<table class="stack" dir="rtl"><tr><th>Quoted Quran text</th><th>citations</th><th>texts</th></tr>';
    quotations.slice(0, word === null ? 300 : undefined).forEach((q, i) => {
        const selectedToken = word === null ? null : quranRanges.verses[suraAya][0] + word - 1;
        html += `<tr class="quotationRow" data-i="${i}" style="cursor: pointer">` +
                `<td class="arabic">${quotationHtml(suraAya, q, selectedToken)}</td><td data-label="citations">${q.count}</td><td data-label="texts">${q.nTexts}</td></tr>`;
    });
    html += '</table>';
    d3.select(target).html(html);
    d3.selectAll(`${target} tr.quotationRow`).on("click", function() {
        // the texts are shown in a row right below the quotation; a second click on the quotation closes it:
        const wasOpen = this.nextElementSibling && this.nextElementSibling.classList.contains("textsRow");
        d3.selectAll(`${target} tr.textsRow`).remove();
        d3.selectAll(`${target} tr.quotationRow`).style("background-color", null);
        if (wasOpen) {
            return;
        }
        d3.select(this).style("background-color", "#e5e5e5");
        const cell = d3.select(this.parentNode.insertBefore(document.createElement("tr"), this.nextSibling))
            .attr("class", "textsRow")
            .append("td").attr("colspan", 3).attr("dir", "ltr");
        showTextsOfQuotation(suraAya, rows, quotations[+this.dataset.i], cell);
    });
}

/* The filters that are not at their default value, as text: "1-300 AH, 2-300 words" (empty if there are none) */
function describeActiveFilters() {
    // [id of the input fields, text before the range, text after the range]
    const filters = [
        ["century", "century ", ""],
        ["year", "", " AH"],
        ["len", "", " words"],
    ];
    const parts = [];
    for (const [id, before, after] of filters) {
        const min = document.getElementById(`${id}InputMin`);
        const max = document.getElementById(`${id}InputMax`);
        if (min.value !== min.defaultValue || max.value !== max.defaultValue) {
            parts.push(`${before}${min.value}-${max.value}${after}`);
        }
    }
    if (activeGenres()) {
        // (if most genres are selected: the genres that are not)
        const unselected = genreOrder.filter(g => !genreChoice.has(g));
        parts.push(genreChoice.size === 0 ? "no genre"
            : unselected.length < genreChoice.size ? `all genres except ${unselected.join(", ")}`
            : `genre ${Array.from(genreChoice).join(" or ")}`);
    }
    if (search) {
        parts.push(`search "${document.getElementById("searchInput").value.trim()}"`);
    }
    return parts.join(", ");
}

/* The filters and settings that are not at their default value, as text (for the heading of the collapsed card):
   the filters of describeActiveFilters, the sura and aya filters, the excluded frequent quotations and the implied words */
function describeActiveSettings() {
    const parts = [];
    const range = (id, before) => {
        const min = document.getElementById(`${id}InputMin`);
        const max = document.getElementById(`${id}InputMax`);
        if (min.value !== min.defaultValue || max.value !== max.defaultValue) {
            parts.push(`${before} ${min.value}-${max.value}`);
        }
    };
    range("sura", "sura");
    range("aya", "aya");
    const others = describeActiveFilters();
    if (others) {
        parts.push(others);
    }
    if (excluded.size) {
        parts.push(`${excluded.size} frequent quotations excluded`);
    }
    if (ignoreImplicit()) {
        parts.push("implied words ignored");
    }
    if (perMillionWords() && comparingGroups()) {
        parts.push("adjusted for subcorpus size");
    }
    return parts.join(", ");
}

/* Show the active filters next to the heading of the card with the filters (it is only visible if the card is collapsed);
   the button "Reset filters" in the heading can only be used if there are active filters */
function showActiveFilters() {
    const text = describeActiveSettings();
    d3.select("#activeFiltersText").text(text ? `(active: ${text})` : "");
    d3.select("#resetFiltersBtn").property("disabled", !text);
    d3.select("#resetAllBtn").property("disabled", !text && !settingsChanged());
}

// the number of words that are shown before and after a citation:
const CONTEXT_WORDS = 40;
var milestoneFiles = new Map();   // url of a file of the i.mech-20 repository: promise of its text

/* The text of a file of the i.mech-20 repository (each file is loaded once) */
function fetchMilestoneFile(url) {
    if (!milestoneFiles.has(url)) {
        const promise = fetch(url).then(response => {
            if (!response.ok) {
                throw new Error(`${url}: ${response.status}`);
            }
            return response.text();
        });
        promise.catch(() => milestoneFiles.delete(url));   // (so that it can be tried again)
        milestoneFiles.set(url, promise);
    }
    return milestoneFiles.get(url);
}

/* The places where the milestones of each text deviate from 300 tokens (see quotations.js, borderShift):
   a promise of the content of @milestone_borders_<release>.json, or of undefined if there is no such file
   (then the position of a citation in the milestones is estimated) */
var milestoneBordersPromise;
function loadMilestoneBorders() {
    if (!milestoneBordersPromise) {
        milestoneBordersPromise = d3.json(`${dataFolder}/@milestone_borders_${release}.json`).catch(error => {
            console.warn("The milestone borders could not be loaded: the place of the citations is estimated.", error);
            return undefined;
        });
    }
    return milestoneBordersPromise;
}

/* Show a citation in its context (the words before and after it) in an element:
   textUri: the version URI of the text; citation: {start, end}, the first and the last token of the citation in the text;
   q: the quotation (qstart and qend: its words in the Qurʾān, used to check that the right words are shown)
   nWords: the number of words to show before and after the citation (the button "more context" adds CONTEXT_WORDS)
   moreHost: the element (next to the link "show in context") that gets the button "more context"
   link (optional): the link "show in context": the page number is added to its text */
function showCitationContext(textUri, citation, q, element, nWords = CONTEXT_WORDS, moreHost = element, link = null) {
    element.html("Loading the text...");
    if (moreHost !== element) {
        moreHost.html("");
    }
    const quranWords = [];
    for (let i = q.qstart; i <= q.qend; i++) {
        quranWords.push(qTokensD[i][0]);
    }
    const textId = textIdOfUri(textUri);
    loadMilestoneBorders().then(borders => {
        // (a text that is not in the file has milestones of 300 tokens; without the file they are estimated)
        const shifts = borders ? (borders.data[textId] || []) : undefined;
        return loadCitationContext(release, textId, citation.start, citation.end, nWords, nWords,
                                   fetchMilestoneFile, quranWords, shifts);
    }).then(context => {
        if (!context) {
            element.html("This place was not found in the text of the milestones.");
            return;
        }
        const paragraph = formatContextHtml;   // (headings, page numbers and line breaks)
        let html = `<div dir="rtl" class="arabic citation-context">${paragraph(context.before)}` +
                   `<mark>${paragraph(context.quote)}</mark>${paragraph(context.after)}</div>`;
        if (!context.matchesQuran) {
            html += '<p dir="ltr" style="color: #a00">Warning: the words of the Qurʾān are not (all) in the highlighted words. ' +
                    'The text of the milestones may differ from the text that was analysed.</p>';
        }
        element.html(html);
        if (link) {
            loadMilestoneBorders()
                .then(borders => loadPages(release, textId, context, citation.end, fetchMilestoneFile,
                                           borders ? (borders.data[textId] || []) : undefined))
                .then(pages => {
                    const page = describePages(pages);
                    if (page) {
                        link.text(`${page} (${wordsLabel(citation)}): show in context`);
                    }
                });
        }
        moreHost.append("button").attr("type", "button").attr("title", `show ${CONTEXT_WORDS} more words before and after the citation`)
            .style("font-size", "12px").style("padding", "1px 8px").text("more context")
            .style("margin-left", "10px")
            .on("click", () => showCitationContext(textUri, citation, q, element, nWords + CONTEXT_WORDS, moreHost, link));
    }).catch(error => {
        console.error(error);
        element.html("The text could not be loaded (click again to try again).");
    });
}

// the OpenITI metadata API (for the edition of a text); it only accepts requests from the pages of kitab-project.org
const METADATA_API = "https://kitab-metadata-api.azurewebsites.net";
var versionMetadata = new Map();   // url of the record of a version: promise of its data

/* The pop-up with the edition of a text, below the info icon after its URI. A second click on the icon, a click
   elsewhere or the Escape key closes it */
function closeEditionPopup() {
    d3.selectAll(".edition-popup").remove();
}
function toggleEditionPopup(icon, textUri) {
    const open = document.querySelector(".edition-popup");
    const wasOpen = !!open && d3.select(open).datum() === icon;
    closeEditionPopup();
    if (wasOpen) {
        return;
    }
    const popup = d3.select("body").append("div").datum(icon).attr("class", "edition-popup").attr("dir", "ltr");
    const box = icon.getBoundingClientRect();
    const width = Math.min(320, document.documentElement.clientWidth - 16);
    popup.style("width", `${width}px`)
        .style("left", `${window.scrollX + Math.max(8, Math.min(box.left, document.documentElement.clientWidth - width - 8))}px`)
        .style("top", `${window.scrollY + box.bottom + 4}px`);
    showEdition(textUri, popup.append("div"));
    // the text on the KITAB website (the version URI without the extension of the file, for example .mARkdown):
    const versionUri = withoutExtension(textUri);
    popup.append("div").append("a")
        .attr("href", `https://kitab-project.org/explore/#/${release.replaceAll("_", ".")}/?search=${encodeURIComponent(versionUri)}`)
        .attr("target", "_blank").attr("rel", "noopener").text("View on the KITAB website");
}
document.addEventListener("click", event => {
    if (!event.target.closest(".edition-popup, .edition-icon")) {
        closeEditionPopup();
    }
}, true);
document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeEditionPopup();
    }
});

/* Show the edition from which the text of a version comes (from the OpenITI metadata API) in an element (a d3 selection).
   textUri: the version URI, for example 0537AbuHafsNasafi.TaysirFiTafsir.Meshkat00057178-ara1 */
function showEdition(textUri, element) {
    const versionId = (textUri.split(".")[2] || "").split("-")[0];
    if (!versionId) {
        return;
    }
    const url = `${METADATA_API}/${release.replaceAll("_", ".")}/version/${encodeURIComponent(versionId)}/`;
    if (!versionMetadata.has(url)) {
        const promise = fetch(url).then(response => {
            if (!response.ok) {
                throw new Error(`${url}: ${response.status}`);
            }
            return response.json();
        });
        promise.catch(() => versionMetadata.delete(url));   // (so that it can be tried again)
        versionMetadata.set(url, promise);
    }
    const link = (parent, href, text) => parent.append("a").attr("href", href).attr("target", "_blank").attr("rel", "noopener").text(text);
    element.text("Edition: loading...");
    versionMetadata.get(url).then(data => {
        const edition = data.edition || {};
        element.html("");
        element.append("strong").text("Edition");
        // (ed_info can have several versions of the information, separated by " :: ": each on its own line)
        const lines = String(edition.ed_info || "").split(" :: ").map(line => line.trim()).filter(Boolean);
        for (const line of lines.length ? lines : ["no information"]) {
            element.append("div").attr("dir", "auto").text(line);
        }
        const links = [["pdf_url", "PDF"], ["worldcat_url", "WorldCat"]].filter(([name]) => /^https?:/.test(edition[name] || ""));
        if (links.length) {
            const row = element.append("div");
            links.forEach(([name, label], i) => {
                if (i) {
                    row.append("span").text(" · ");
                }
                link(row, edition[name], label);
            });
        }
    }).catch(error => {
        console.warn(error);
        element.text("Edition: could not be loaded (");
        link(element, url, "see the metadata record");
        element.append("span").text(")");
    });
}

/* The place of a citation in a text, as words: "words 12-15" */
function wordsLabel(citation) {
    return `words ${citation.start + 1}-${citation.end + 1}`;
}

/* Show the places in a text that cite a quotation, each with a link to its context, in the table cell */
function showCitationsOfText(textUri, citations, q, cell) {
    if (!textUri) {
        cell.html("<p>The name of the text is not known.</p>");
        return;
    }
    cell.html("");
    cell.append("p").text(`${plural(citations.length, "place", "places")} in the text (words are counted from the start of the text):`);
    citations.forEach(c => {
        const item = cell.append("div").style("margin-bottom", "8px");
        const link = item.append("a").attr("href", "#").style("cursor", "pointer")
            .text(`${wordsLabel(c)}: show in context`);
        const warning = item.append("span");   // (uncorrected OCR: the warning is after the link)
        const more = item.append("span");   // (the button "more context" is next to the link)
        const context = item.append("div");
        loadUncorrectedOcr().then(uncorrectedOcr => {
            if (uncorrectedOcr.has(withoutExtension(textUri))) {
                warning.attr("class", "ocr-warning").attr("role", "img").attr("title", OCR_WARNING)
                    .attr("aria-label", OCR_WARNING).text("⚠︎")
                    // (a click or tap shows the text of the tooltip)
                    .on("click", () => {
                        const shown = item.select(".ocr-text");
                        if (shown.empty()) {
                            item.insert("div", () => context.node()).attr("class", "ocr-text").text(OCR_WARNING);
                        } else {
                            shown.remove();
                        }
                    });
            }
        });
        const show = () => showCitationContext(textUri, c, q, context, CONTEXT_WORDS, more, link);
        link.on("click", event => {
            event.preventDefault();
            show();
        });
        if (citations.length === 1) {
            show();   // (one place: no need to click)
        }
    });
}

/* Show the texts in which a quotation of a verse is cited (earliest first) in the table cell */
function showTextsOfQuotation(suraAya, rows, q, div) {
    const texts = textsOfQuotation(rows, q.qstart, q.qend);
    const genreOfText = new Map(rows.map(d => [d.text_id, d.genre_id]));
    // the cell with the letters of the genres of a text (their names are in the tooltip)
    const genreCell = textId => {
        const genre = genreOfText.get(textId);
        const letters = (genre && genre !== "NA") ? Array.from(genre) : [];
        return `<td data-label="genre" title="${letters.map(genreName).join(", ")}">${letters.join(", ") || "-"}</td>`;
    };
    div.html("<p>Loading...</p>");
    Promise.all([loadTextIds(), loadUncorrectedOcr()]).then(([textIds, uncorrectedOcr]) => {
        const filters = describeActiveFilters();
        const ocrWarning = textUri => uncorrectedOcr.has(withoutExtension(textUri))
            ? ` <span class="ocr-warning" role="img" title="${OCR_WARNING}" aria-label="${OCR_WARNING}">&#9888;&#xFE0E;</span>` : "";
        let html = `<div class="quotation-timeline"></div><p>Cited ${q.count} ${q.count === 1 ? "time" : "times"} in ${texts.length} ${texts.length === 1 ? "text" : "texts"}` +
                   `${filters ? ` (filters: ${filters})` : ""}:</p>`;
        html += '<table class="stack" dir="ltr"><tr><th>year (AH)</th><th>text</th><th>genre</th><th>citations</th></tr>';
        texts.forEach(t => {
            html += `<tr class="textRow" data-text="${t.textId}" style="cursor: pointer" title="Click to see the citations in their context">` +
                    `<td data-label="year (AH)">${t.year}</td><td class="textName">${textIds[t.textId] ? `${textIds[t.textId]}${ocrWarning(textIds[t.textId])} <button type="button" class="edition-icon" title="Edition of this text" aria-label="Edition of this text">i</button>` : "text " + t.textId}</td>${genreCell(t.textId)}<td data-label="citations">${t.count}</td></tr>`;
        });
        html += "</table>";
        div.html(html);
        // (the citations of the quotation over time)
        const perYear = new Map();
        texts.forEach(t => perYear.set(+t.year, (perYear.get(+t.year) || 0) + t.count));
        drawTimeline(div.select(".quotation-timeline"), "this quotation", perYear);
        // (a click or tap on the warning shows its text, like the tooltip)
        div.selectAll(".ocr-warning").on("click", function(event) {
            event.stopPropagation();
            const next = this.nextSibling && this.parentNode.querySelector(".ocr-text");
            if (next) {
                next.remove();
            } else {
                d3.select(this.parentNode).append("div").attr("class", "ocr-text").text(OCR_WARNING);
            }
        });
        div.selectAll(".edition-icon").on("click", function(event) {
            event.stopPropagation();   // (not a click on the row)
            toggleEditionPopup(this, textIds[this.closest("tr").dataset.text]);
        });
        div.selectAll("tr.textRow").on("click", function() {
            // the citations are shown in a row right below the text; a second click on the text closes it:
            const wasOpen = this.nextElementSibling && this.nextElementSibling.classList.contains("citationsRow");
            div.selectAll("tr.citationsRow").remove();
            div.selectAll("tr.textRow").style("background-color", null);
            if (wasOpen) {
                return;
            }
            d3.select(this).style("background-color", "#e5e5e5");
            const textId = this.dataset.text;
            const cell = d3.select(this.parentNode.insertBefore(document.createElement("tr"), this.nextSibling))
                .attr("class", "citationsRow")
                .append("td").attr("colspan", 4).attr("dir", "ltr");
            showCitationsOfText(textIds[textId], citationsOfText(rows, q.qstart, q.qend, textId), q, cell);
        });
    }).catch(error => {
        console.error(error);
        div.html("<p>The names of the texts could not be loaded.</p>");
    });
}

/* The html of a verse in which each word is coloured by the number of quotations that contain the word
   (only the quotations that agree with the filters). */
/* The tooltip of a word of the heat map */
function wordTitle(count, nQuotations) {
    return `this word is part of ${plural(count, "citation", "citations")} of this verse ` +
           `(${plural(nQuotations, "different quotation", "different quotations")}). Click it to see the quotations.`;
}

/* The text colour (black or white) with the most contrast on a background colour (a css colour):
   the colour with the highest WCAG contrast ratio (see https://www.w3.org/TR/WCAG21/#dfn-contrast-ratio) */
function textColorFor(background) {
    const {r, g, b} = d3.rgb(background);
    const linear = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const luminance = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
    // (contrast with white: 1.05 / (luminance + 0.05); with black: (luminance + 0.05) / 0.05)
    return 1.05 / (luminance + 0.05) > (luminance + 0.05) / 0.05 ? "white" : "black";
}

function formatAyaHeatMap(suraAya, rows) {
    const ayaTokens = ayaTextD[suraAya].split(" ");
    const hits = searchHits(...quranRanges.verses[suraAya]);   // (the words of the search term: bold and italic)
    const firstToken = quranRanges.verses[suraAya][0];
    const counts = tokenCounts(rows, ayaTokens.length, NGRAM_LENGTH_OFFSET);
    const max = d3.max(counts);
    const min = d3.min(counts.filter(c => c > 0));   // (the words that are not cited have no colour)
    if (max === 0) {
        return verseBlockHtml(suraAya, `<p>${suraAya}: ${verseTextHtml(suraAya)}</p>`) + `<p dir="ltr">${activeGenres() && genreChoice.size === 0 ? "Select at least one genre." : "There are no citations of this verse that agree with the filters."}</p>`;
    }
    const colorScale = (min === max)
        ? () => "orange"
        : d3.scaleLinear()
            .domain([min, (min + max) / 2, max])
            .range(["lightyellow", "orange", "purple"]);
    let current = `<p>${suraAya}: `;
    ayaTokens.forEach((token, i) => {
        const word = markedWord(token, hits && hits.has(firstToken + i), false);
        if (counts[i] === 0) {
            current += `<span title="this word is not part of any citation of this verse" style="direction: ltr">${word} </span>`;   // (not clickable)
            return;
        }
        const background = colorScale(counts[i]);
        current += `<span data-word="${i + 1}" title="${wordTitle(counts[i], quotationsAtWord(rows, i + 1, NGRAM_LENGTH_OFFSET).length)}" style="direction: ltr; cursor: pointer; background-color: ${background}; color: ${textColorFor(background)}">${word} </span>`;
    });
    current += "</p>";
    let html = verseBlockHtml(suraAya, current);
    html += `<p dir="ltr">Colour represents the number of citations that contain the word ` +
            `(lightest: ${min}, darkest: ${max}; hover over a word to see the exact number).</p>` +
            `<p dir="ltr">Click on a word to see all quotations that contain it.</p>` +
            `<div id="wordDetails" dir="ltr"></div>`;
    return html;
}

function calculateLargestCount(qdata) {
    //const dataByAya = d3.flatRollup(qdata, v => d3.sum(v, d => d.count), d => d.sura, d => d.aya);
    //const countsByAya = Array.from(dataByAya, ([_sura, _aya, count]) => count);
    const dataByAya = d3.flatRollup(qdata, v => d3.sum(v, d => d.count), d => d.sura_aya);
    //console.log(dataByAya);
    const countsByAya = Array.from(dataByAya, ([_sura_aya, count]) => count);
    //console.log(countsByAya);
    maxAyaY = d3.max(countsByAya); 
    return maxAyaY;
}


// build the filters:
setupFilters();

/* Load (once) the stats file: the quotations at their first location in the Qurʾān.
   It is only needed for the "first location" graphs, so it is loaded when the user asks for them. */
function loadStats() {
    if (!statsPromise) {
        statsPromise = d3.dsv("\t", allStatsFp).then(function(data) {
            //header: century	year	sura	aya	count

            // make sure the relevant data are formatted as numbers
            // and add a column to identify each aya:
            data.forEach(d => {
                d.sura = +d.sura;
                d.aya = +d.aya;
                d.count = +d.count;
                d.century = +d.century;
                d.year = +d.year;
                d.sura_aya = `${d.sura}.${d.aya}`;
            });
            qdata = data;
            // the number of times the most frequently reused aya is used
            maxAyaY = calculateLargestCount(qdata);
            return data;
        });
        statsPromise.catch(() => { statsPromise = undefined; });   // (so that it can be tried again)
    }
    return statsPromise;
}

// start the big downloads at the same time (the parsing of each of them starts when it has arrived):
const quranTextPromise = d3.text(quranTextFp);
const repeatedJsonPromise = d3.json("resources/first_repeated_quran_ngrams.json");
if (document.getElementById("allLocationsBtn").checked) {
    loadNgrams();   // (all locations is the default: the counts are made of the ngrams)
} else {
    loadStats();
}
setLoading("Loading the data...");

{
    quranTextPromise.then(function(qtext) {
        // add a header:
        qtext = "sura|aya|aya_text\n" + qtext;
        // remove the metadata footer:
        qtext = qtext.replace(/[\n\r]+#.*/g, "").trimEnd();
        // replace the pipe delimiter by tab:
        qtext = qtext.replace(/\|/g, "\t");
        // create a dataframe:
        qtext = d3.tsvParse(qtext);
        
        /*qtext.forEach((d, index) => {
            d.sura = +d.sura;
            d.aya = +d.aya;
            d.sura_aya = `${d.sura}.${d.aya}`;
            ayaTokenIndexD[`${d.sura}.${d.aya}`] = index+1;
        });*/
        // build lookup dictionaries:
        let qtoken = 0;
        for (let i=0; i<qtext.length; i++){
            let d = qtext[i];
            let suraAya = `${d.sura}.${d.aya}`
            ayaTokenIndexD[suraAya] = i+1;
            ayaKeys.push(suraAya);
            ayaWords[suraAya] = d.aya_text.split(" ").length;
            suraWords[d.sura] = (suraWords[d.sura] || 0) + ayaWords[suraAya];
            ayasInSura[d.sura] = Math.max(ayasInSura[d.sura] || 0, +d.aya);
            ayaTextD[suraAya] = d.aya_text;
            let ayaTokens = d.aya_text.split(" ");
            for (let j=0; j<ayaTokens.length; j++) {
                qTokensD[qtoken] = [ayaTokens[j], `${suraAya}.${j + 1}`];
                qTokenIndexD[`${suraAya}.${j + 1}`] = qtoken;
                verseOfToken.push(i);
                normTokens.push(normaliseArabic(ayaTokens[j]));
                qtoken += 1
            }
        }
        quranRanges = buildRanges(qTokensD);
        

        repeatedNgramsReady = repeatedJsonPromise.then(data => {
            repeatedNgramsD = data["data"];
            repeatedLookupD = buildRepeatedLookup(repeatedNgramsD);
        });
        // "all locations" is the default: the graphs are drawn when the counts are ready
        updateData();

    }).catch(error => {
        console.error(error);
        setLoading("The data could not be loaded.");
    });
}
