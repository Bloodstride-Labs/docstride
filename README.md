# Docstride

Write editable Word documents with headings, tables and page breaks from plain text. The core is written in Blood. The native C API and the browser module use the same implementation.

[Live demo](https://bloodstride-labs.vercel.app/docstride) · [C header](docstride.h) · [Contribute](CONTRIBUTING.md) · [Discussions](https://github.com/Bloodstride-Labs/docstride/discussions)

**Try it offline** · [Create a DOCX file in memory](examples/first-run.mjs) · [Find an open starter task](https://github.com/Bloodstride-Labs/docstride/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee+-linked%3Apr+label%3A%22good+first+issue%22)

Build a dispatch note with a heading, a paragraph and a table. Pass a new filename to save it. From this checkout with Node.js 22+, run `node examples/first-run.mjs`. Expect `DOCX ready`.

**[Open the workbench · Create personalized Word letters](https://docstride.vercel.app/workbench/)**

Merge a template with JSON records. Generate one editable Word document with a page break between recipients and preview each personalized heading. Use {{field}} markers. Each value must be a single line. The first line of each letter becomes a heading. Limit 500 letters and 1 MiB of output text.

For a local preview, run `python -m http.server 8000 --bind 127.0.0.1 --directory web` from this checkout and open [the local workbench](http://127.0.0.1:8000/workbench/). Run `node tests/workbench.mjs` to exercise the sample and error cases.

## Generate an editable Word report from structured records

Turn a JSON array or Bloodframe group report into an editable Word table with a record count and repeating column headings. The optional title is plain text.

~~~sh
node tools/report.mjs examples/input.json report.docx
~~~

Run from the repository root with Node.js 22 or newer. The output path must be new. Existing files are never overwritten. The command accepts regular files up to 8 MiB. Provide 2–16 columns with the same keys on every row. Null becomes blank. Nested values, unsafe integer numbers, tabs and line breaks are rejected. Pass large identifiers as strings. The writer’s existing 1 MiB limit applies.

Import the named function `run` from `./tools/report.mjs` for programmatic use. See [the workflow tests](tests/workflow.mjs) for input and output examples.

## Quickstart

Use Node.js 22+ and the bundled WebAssembly module. No compiler is required for this example.

```sh
git clone https://github.com/Bloodstride-Labs/docstride.git
cd docstride
node tests/check.mjs
```

Save this as `example.mjs` in the checkout root and run `node example.mjs` from that directory. The file writers overwrite the example filename.

```js
import {readFile, writeFile} from 'node:fs/promises'
import {createDocstride} from './web/docstride.mjs'
const lib = await createDocstride(await readFile('./web/docstride.wasm'))
const file = lib.write("# Weekly report\nOrders shipped from two regions.\nRegion\tOrders\nEast\t24\nWest\t16\n---\n# Notes\nCheck stock on Friday.")
await writeFile('example.docx', file)
```

To run the demo locally, serve the web directory with `python -m http.server 8000 --bind 127.0.0.1 --directory web` and open <http://127.0.0.1:8000/>.

## Input contract

UTF-8 text, up to 10,000 lines. Consecutive tabbed lines form a table with a consistent width of 2 to 16 cells. Separate tables with a blank line. The first row repeats as a header on later pages.

### What gets written

This is a writer for new documents. It cannot open, modify or preserve existing files. The input must be nonempty and at most 1 MiB. Use LF or CRLF line endings. Invalid input throws before a download starts. The JavaScript adapter returns an owned Uint8Array.

The native export `ds_write` takes an input byte slice and a non-overlapping output byte slice. Pass zero output capacity to query the exact length. Allocate that many bytes and call again. Positive results are byte lengths, −1 means invalid input and −2 means insufficient output capacity. No trailing null is written. See [the C example](examples/basic.c).

Start a line with `# ` for a heading. A line containing `---` inserts a page break. Tabs split cells. There is no inline Markdown, image embedding or document import.

## Native build

Use Blood 0.0.25 with Clang 16+ and wasm-ld on PATH. The compiler is pre-alpha. On Windows use the Visual Studio C++ tools, Windows SDK and lld-link. Run from the checkout root.

```sh
cd native
blood check
blood lint
blood test
blood build docstride --emit cdylib --opt 3 --emit-header ../docstride.h -o ../docstride.so
blood build docstride --emit cdylib --opt 3 --target wasm32-unknown-unknown -o ../web/docstride.wasm
cd ..
clang -I. examples/basic.c ./docstride.so -o basic
LD_LIBRARY_PATH="$PWD" ./basic
node tests/check.mjs
```

On Windows use a .dll output and compile with `clang -I. examples/basic.c docstride.lib -o basic.exe`. Run `.\basic.exe`. The [verification workflow](.github/workflows/verify.yml) checks both targets.

[MIT license](LICENSE) · [Bloodstride Labs](https://bloodstride-labs.vercel.app/)

## Install a local release candidate

Use Node.js 22+ and npm. From this checkout run `npm pack --ignore-scripts`. In a separate project install the resulting file with `npm install --offline --ignore-scripts /path/to/package.tgz`, replacing the path with the printed tarball name. The package is marked private to prevent accidental publication. No registry release is implied.

~~~js
import {load} from '@bloodstride-labs/docstride'
const api = await load()
console.log(Object.keys(api))
~~~

The workflow subpath exports run for the file workflow. Use `python tests/package_check.py` for a clean offline installation and consumer check.

## Compose a Word report from independent tables

Save this as `records.json` and run `node tools/report.mjs records.json result.docx` with a fresh output path.

```json
{
  "sections": [
    {"title":"Overview", "paragraphs":["Daily figures"], "groups":[{"area":"East", "count":2}]},
    {"title":"Details", "pageBreakBefore":true, "groups":[{"id":"A", "units":2}]}
  ]
}
```

Each named section has its own table of 2–16 columns. Headings separate consecutive tables. Use plain paragraphs without tabs, line breaks or the reserved markers `# ` and `---`. Null cells stay blank. Reports are limited to 10,000 lines and 1 MiB of encoded source. A page break applies before a subsequent section.

## Fit wide tables on landscape pages

Add `"layout":{"orientation":"landscape","margin":720,"widths":[5000,8000]}` to a two-column entry in sections. When any entry specifies a layout, every section starts on a new page using an independent Word section. The default is A4 portrait with 1,440 twips (one inch) on each side. The uniform margin accepts 0–5,000 twips. Supply one positive width per column or omit widths to split the printable area equally. The native ds_layout writer validates the total against the printable width.

## Add navigation within a Word section

Add `"subsections":[{"title":"Method","paragraphs":["Grouped by origin."]}]` to a report section. Each subheading is a native Heading 2 paragraph with the second Word outline level and a keep-with-next rule. It inherits the section orientation and margins. In the line-based input, use two hashes followed by a space and a nonempty label. A single hash starts a first-level section.

## Select and rename fields before export

```json
{
  "fields": [
    {"key":"id", "label":"Order"},
    {"key":"qty", "label":"Units", "optional":true}
  ],
  "groups": [{"id":"001", "qty":0, "internal":"omit"}, {"id":"002"}]
}
```

Supply this object to the report command. Only the named fields reach the table in the given order. A missing required property stops export with its one-based record number. Optional missing values become blank cells. Use distinct labels that are not integer indexes. Set fields on each section when using multiple tables. Widths follow the order of the output fields. Word needs at least two columns.

## Add editable bullet lists

Supply a bullets array of nonempty strings on a report, section or subsection. Lists follow the narrative paragraphs. The native Word writer uses a numbering definition so a reader can edit the list as list items. In line input, a hyphen followed by a space and text now denotes a bullet paragraph. Existing plain narrative paragraphs with that prefix become list items. Table cells keep literal hyphens.

## Build a summary and grouped detail report

```json
{
  "groupBy":"area",
  "sum":"units",
  "groups":[{"area":"East","units":5},{"area":"West","units":null},{"area":"East","units":-5}]
}
```

Supply the object to the report command. The summary links each first-seen group to a numbered part, row count, non-null count and exact sum. East has a valid total of zero. West has no readings and a blank total. Use integer minor units for currency. Accepted amounts are safe integers, canonical signed decimal integer strings up to 30 digits or null. The summary always includes the requested group values and totals, even when a detail projection omits those fields. Each group starts on a new page with a heading, reading count, total and detail table. Optional fields and layout apply to detail tables. Existing source size and line limits still apply.

## Export a cross-tab report

Pass a pivot specification to the existing report command as part of the input JSON.

~~~json
{"groups":[{"region":"West","type":"Online","units":2},{"region":"East","type":"Store","units":0}],
 "pivot":{"row":"region","column":"type","value":"units","mode":"sum"}}
~~~

The output has one row per region, one column per type and a total on each axis. Order follows first appearance. A blank sum means no observed value. Zero is a measurement. Use count mode to count non-null observations. The browser adapter also exposes <code>api.pivot(groups, spec)</code> to inspect the table before export.

Provide up to 100,000 signed int32 or null observations, 500 row labels and 14 column labels. Use distinct nonnumeric column labels. Group is reserved for the row header and Total for margins. Existing document width and text limits still apply. In C, ds_pivot takes interleaved dense row and column IDs, amounts and validity bytes. Allocate a separate int64 output of 2 × (rows + 1) × (columns + 1) slots. Each row-major cell stores sum then count, including margin cells. Invalid shapes or indices return −1 before writing. Success returns 1.
