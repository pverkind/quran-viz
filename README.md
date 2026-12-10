# Quran quotations explorer

[https://pverkind.github.io/quran-viz](https://pverkind.github.io/quran-viz)

A browser app for exploring **verbatim quotations of the Qurʾān across the [OpenITI corpus](https://openiti.org/projects/OpenITI%20Corpus.html)** : which suras, verses and phrases are quoted, how often, in which centuries, genres and texts, and in what context.

The quotations were detected by a computational process (see below); it currently only considers quotations that contain at least three "meaningful" words or at least six words in total. 
(experiments are underway to refine this method). 

A project by Karen Bauer and Peter Verkinderen.

## Using the app

**Three levels** (buttons at the top):

| Level | What you see |
|---|---|
| **sura-level** | A graph of all 114 suras. Clicking a sura shows a second graph with its verses and a table with its most cited quotations. |
| **verse-level** | A graph of all 6,236 verses. Clicking a verse shows the verse, a heat map of its words and the quotations of the verse. |
| **quotation-level** | A table of the most frequently cited quotations across the whole Qurʾān. |

**Graphs**
- Bar plots show the frequency of citations of (part of) a sura/verse using the length of a bar.
    - Hover with your mouse over a bar to see its sura/verse number, click to select it; 
    - or use the keyboard: left/right arrows move along the bars sequentially, up/down arrows move by number of citations, Enter selects.
    - on a phone: use the dropdowns and arrow buttons to select and navigate between suras and verses.
- Heat maps show the frequency of citations of a sura/verse/quotation using a color code (darker = more frequent)
- A **timeline** (citations by the date of the texts, in periods of 25 years, smoothed with LOESS) for the selected sura or verse and for a single quotation, following the approach of Maxim Romanov's [OpenITI NgramReader](https://github.com/maximromanov/ngramreader).

Every graph has an ⓘ icon that explains in plain language how to read it.

**Quotations and texts**
- Clicking a quotation lists the texts that cite it (with year, genre and a warning for uncorrected OCR texts); clicking a text lists the places in which it cites the quotation, with the quotation **in context**. 
- The ⓘ icon of a text shows its edition (from the OpenITI metadata API) and links to the text on the KITAB website.

**Filters** (card "Filters and Settings"): 
You can filter the data shown in the graphs and tables using the following filters:
* sura: show only a single sura or a range (from sura x to sura y)
* verse: show only a single verse or a range (from verse x to verse y)
* quotation length: show only quotations of a specified length. NB: this setting may currently not work as expected
* century or year: show only quotations in texts written by authors who died in a specific date range
* genre: show only quotations in texts that belong to a specific genre. NB: The genre classification is based on [Maxim Romanov's experimental classification](https://github.com/maximromanov/classifier): Texts are classified as belonging to one or more genres depending on their stylistic closeness to selected representative texts for each genre. For more about this approach, see his [Digital Humanities for Arabic and Islamic Studies](https://brill.com/display/title/74416) (Brill, 2026).
* search term: show only suras/verses/quotations that contain a specific word or phrase

The "Reset filters" button restores the defaults.

**Settings** (card "Filters and Settings"): 
* exclusion of the most frequently cited quotations: some Quranic citations became formulaic (e.g., the basmallah) and are cited very frequently in the corpus. They may obscure trends in frequency of quotations, and you may therefore want to exclude these from the graphs. You can set the number of most frequent quotations, and also manually choose which ones to include/exclude.
* first or all locations of repeated phrases: some phrases occur multiple times in the Qurʾān; you may choose to show them at all locations at which they are mentioned, or only the first time.
* include or exclude elliptical quotations: frequently authors refer to a part of the Quran in an elliptic way (e.g., *ilā ākhir al-āya*, or *ilā qawlihi*). Depending on your question, you may want to include or exclude the words that are implied rather than explicitly quoted.
* absolute or relative numbers: Absolute counts (counting every quotation of a sura/verse) skew the graph because long verses are statistically more likely to be quoted than short verses (because there are more words to quote). Relative counts (divide the absolute count by the number of words in a sura/verse) give a different perspective, but skews the graph to short suras/verses that contain a lot of formulaic language.

The "Reset all" button restores the defaults.

**Comparison mode** (card "Filters and Settings"): 
The app currently allows comparing the citations by century or genre (geography and user-defined groups are planned for future releases of the app). 

When comparing across subcorpora (groups of texts, however defined), it is important to take into account that the corpus is not evenly distributed (e.g., it contains much more ḥadīth texts than texts translated from Greek; and more texts from the fourth Islamic century than from the first). To make comparisons more fair, expressed by "citations per million words" (dividing the absolute count by the number of words in the subcorpus, and then multiplying that by one million). 

## The data

The data is generated by a [modified version](https://github.com/pverkind/quran_tagger) of Alicia González Martínez's [Qurʾān tagger](https://github.com/kabikaj/quran_tagger), run across the entire OpenITI corpus. The tagger identifies Qurʾanic quotations inside a given string. 
The scripts for tagging the Quran across the corpus, and generating the derivative data needed 
for the app to work, are [here](https://github.com/OpenITI/quran-tag). 

The data is pinned to a specific release of the OpenITI corpus, as indicated at the top of the page
and in the names of the data files.

The data needed for the app to run is spread across two folders: 

`data/`
| File | Content |
|---|---|
| `@quran_data_stats_all_<release>.tsv` | Citations per verse and year (the graphs at their first locations) |
| `@ngrams_count_<release>.csv` | One row per quotation (token range in the Qurʾān), year and genre, with the number of citations |
| `<sura>.<aya>.csv` (6,236 files) | The citations of each verse: text, place in the text, genre, year |
| `@text_sizes_<release>.csv` | The year, genre and number of words of every text (for numbers per million words) |
| `@milestone_borders_<release>.json` | Where the 300-word milestones deviate (made by `quran-tag/helpers/milestone_borders.py`; used to place a citation in its context) |

`resources/`
| File | Content |
|---|---|
| `quran-simple.txt` | The text of the Qurʾān (`sura\|aya\|text`) |
| `first_repeated_quran_ngrams.json` | Phrases that occur more than once in the Qurʾān, and where (made by `quran-tag/helpers/build_repeated_ngram_dict.py`) |
| `@text_ids.json` | Maps the numeric text ids to OpenITI version URIs |
| `@genres.json` | The genres (letter, name) for the genre filter |
| `@uncorrected_ocr.json` | Versions tagged `UNCORRECTED_OCR` in the OpenITI metadata (for the warning icon) |

`resources/OpenITI_metadata_*.csv`, `OpenITI_t10_typology_*.tsv` and `verse_names.tsv` are not read by the app: the first two are inputs of the post-processing, the last is a draft list of named verses.


## Running it locally

It is a static website (HTML, JavaScript and [D3](https://d3js.org) v7; no build step, no server code). The quotations were found by the tagger and post-processing scripts in the neighbouring `quran-tag/` folder, which produce the data files that this app reads.

The files are loaded with `d3.csv` and `d3.json`, which do not work from `file://`: serve the folder over HTTP.

```bash
cd quran-viz
python -m http.server 8000
# open http://localhost:8000
```

The first load downloads about 55 MB of data, mostly `@ngrams_count` (51 MB). The statistics file (17 MB) is only loaded when "first location" is chosen, and the small files of the verses when a verse is selected.

## Hosting it

Copy the folder to any static host (for example GitHub Pages). The `data/` folder is large (about 6,200 small files plus a few big ones): the viewer needs the files listed below, not the rest of the repository.

Two services on other sites are used:

| Service | Used for | Note |
|---|---|---|
| `raw.githubusercontent.com/OpenITI/i.mech-20` | The text of the citations in context (files of 300-word "milestones") | Public, no setup. |
| `dev-kitab-metadata-api.azurewebsites.net` | The edition of a text (the ⓘ icon after its URI) | It only answers pages on allowed origins (CORS). Your site's address must be added to the allowed origins of the API, otherwise the edition line says that it could not be loaded (with a link to the record). |

## Code

| File | Content |
|---|---|
| [index.html](index.html) | The page and all CSS |
| [js/script.js](js/script.js) | The app: loading, filters, graphs, heat map, tables, timelines, contexts |
| [js/quotations.js](js/quotations.js) | Pure functions without a page (keys of quotations, merging, counting, search, milestones and contexts). Also loaded by the tests with `require`. |
| [js/test_quotations.js](js/test_quotations.js) | Tests for `quotations.js` |
| `js/d3.v7.min.js` | D3 |

Run the tests with Node.js (18 or later):

```bash
node --test js/test_quotations.js
```

The release is set at the top of [js/script.js](js/script.js) (`const release = "2023_1_8"`). 
The data is generated by [`quran-tag/step2_post_process.py`](https://github.com/OpenITI/quran-tag/step2_post_process.py) (see the [README](https://github.com/OpenITI/quran-tag) of the quran-tag repo); copy its output into `data/` and the lookup files into `resources/`.


## Things to know

- **Dates.** A text is dated by the year of death of its author (AH), not by the year in which it was written. That is why the timeline uses periods of 25 years and smoothing.
- **Corpus size.** Early centuries have little text (century 1: about 0.46 million words), so numbers per million words are volatile there; one citation in century 1 is already 2.2 per million words.
- **Quotation length filter.** It applies to the tables and the heat map of a verse, not to the bar graphs. Its default (no limit) includes very long quotations; these are shortened in the tables ("[… N words …]").
- **Repeated phrases.** The list of phrases that occur more than once in the Qurʾān was built with a strong normalisation (all alifs and an initial wāw or fāʾ are ignored), so it groups some phrases that differ by an alif, such as قُلْ and قَالَ. For these, the order of the quotation-level table and the counts of the graphs can deviate from the counts of the verse tables. A separate treatment of cases in which the alif is optional and cases in which it distinguishes two verses is planned.

## Credits

- The app: a first version of the app was coded by Peter Verkinderen; for the second version, Claude was an incredibly useful co-creator. The app was developed in a feedback loop with Karen Bauer (IIS).
- Quotations: Peter Verkinderen adapted Alicia González Martínez's [Qurʾān tagger](https://github.com/kabikaj/quran_tagger) and wrote to [code](https://github.com/OpenITI/quran-tag) to run it on the entire OpenITI corpus.
- Corpus: [OpenITI](https://openiti.org); texts, metadata and the context files are from the OpenITI and KITAB projects. 
- Genre classification: from Maxim Romanov's [OpenITI books classifier](https://github.com/maximromanov/classifier).
- Timeline design: Maxim Romanov's [OpenITI NgramReader](https://github.com/maximromanov/ngramreader), and ultimately, Google Book's [ngram viewer](https://books.google.com/ngrams/).
- The app was developed in the framework of the KITAB Transform project, generously funded by the European Research Council (ERC, grant no. 101199672)
