#!/usr/bin/env node
"use strict";

// Deterministic extractor for the exact R188607 Client text resources.
// Resources are UTF-16LE CSV; quoted commas and embedded newlines are supported.

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const assert = require("node:assert/strict");

function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += c;
    } else if (c === '"' && field.length === 0) quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") {
      row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (quoted) throw new Error("Unterminated quoted CSV field");
  if (field.length || row.length) { row.push(field.replace(/\r$/, "")); rows.push(row); }
  return rows;
}

function decodeResource(file) {
  const buffer = fs.readFileSync(file);
  if (buffer.length < 2) throw new Error("Resource is empty: " + file);
  // ItemDesc/ItemDescEx are UTF-16LE; EmblemInfo is UTF-8 with BOM.
  let text;
  if (buffer.length >= 3 && buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF) {
    text = buffer.toString("utf8").replace(/^\uFEFF/, "");
  } else if (buffer.length >= 2 && buffer[0] === 0xFF && buffer[1] === 0xFE) {
    text = buffer.toString("utf16le").replace(/^\uFEFF/, "");
  } else {
    const sample = buffer.subarray(0, Math.min(buffer.length, 512));
    let oddNulls = 0;
    for (let i = 1; i < sample.length; i += 2) if (sample[i] === 0) oddNulls++;
    text = oddNulls > sample.length / 8 ? buffer.toString("utf16le") : buffer.toString("utf8");
    text = text.replace(/^\uFEFF/, "");
  }
  return text;
}

function readTable(file, requiredHeaders) {
  const rows = parseCsv(decodeResource(file));
  const required = requiredHeaders.map(x => x.toLowerCase());
  const headerIndex = rows.findIndex(row => {
    const values = row.map((x, i) => (i === 0 ? x.replace(/^\/\//, "") : x).trim().toLowerCase());
    return required.every(x => values.includes(x));
  });
  if (headerIndex < 0) {
    throw new Error("Could not find header (" + requiredHeaders.join(",") + ") in " + file);
  }
  const headers = rows[headerIndex].map((x, i) => (i === 0 ? x.replace(/^\/\//, "") : x).trim().replace(/^\uFEFF/, ""));
  const records = rows.slice(headerIndex + 1)
    .filter(row => row.some(value => value.trim() !== ""))
    .map(row => Object.fromEntries(headers.map((h, i) => [h, row[i] ?? ""])));
  return { headers, records, headerIndex, rowCount: records.length };
}

function number(value) {
  const n = Number(String(value ?? "").trim());
  return Number.isFinite(n) ? n : null;
}

function csvCell(value) {
  const s = value == null ? "" : String(value);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function selfTest() {
  const rows = parseCsv('_talesrunner_\r\nfdItemNum,fdName,fdNote\r\n1,"A,B","line1\nline2"\r\n2,"C""D",x\r\n');
  assert.equal(rows[1][0], "fdItemNum");
  assert.equal(rows[2][1], "A,B");
  assert.equal(rows[2][2], "line1\nline2");
  assert.equal(rows[3][1], 'C"D');

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "type155-resource-test-"));
  try {
    const baseHeaders = ["fdItemNum", ...Array.from({ length: 19 }, (_, i) => "col" + (i + 1)), "flag20"];
    const baseText = "_talesrunner_\\r\\n//" + baseHeaders.join(",") + "\\r\\n123," +
      Array.from({ length: 19 }, () => "x").join(",") + ",TRUE\\r\\n";
    const baseFile = path.join(temp, "base.txt");
    fs.writeFileSync(baseFile, Buffer.from("\\uFEFF" + baseText, "utf16le"));
    const baseTable = readTable(baseFile, ["fdItemNum", "flag20"]);
    assert.equal(baseTable.headers[20], "flag20");
    assert.equal(baseTable.records[0].flag20, "TRUE");

    const emblemFile = path.join(temp, "emblem.txt");
    fs.writeFileSync(emblemFile, Buffer.from("\\uFEFF//fdNum,fdItemNum,fdName\\r\\n1,123,Emblem\\r\\n", "utf8"));
    const emblemTable = readTable(emblemFile, ["fdNum", "fdItemNum"]);
    assert.equal(emblemTable.records[0].fdName, "Emblem");
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
  console.log("PASS Type155 CSV parser, UTF-16LE ItemDesc, UTF-8 EmblemInfo, and header-index self-test");
}

function main() {
  if (process.argv.includes("--self-test")) return selfTest();
  const root = process.argv[2] || "research-resources";
  const itemDescPath = path.join(root, "tblavataritemdesc.txt");
  const itemDescExPath = path.join(root, "tblavataritemdescex.txt");
  const emblemPath = path.join(root, "tblembleminfo.txt");

  const base = readTable(itemDescPath, ["fdItemNum", "fdType"]);
  const ex = readTable(itemDescExPath, ["fdNum", "fdVirtualItemDescNum", "fdSupplyItemDescNum"]);
  const emblems = readTable(emblemPath, ["fdNum", "fdItemNum"]);

  const baseByItem = new Map();
  for (const row of base.records) {
    const key = number(row.fdItemNum);
    if (key !== null) baseByItem.set(key, row);
  }
  const exByNum = new Map();
  const exByVirtual = new Map();
  for (const row of ex.records) {
    const num = number(row.fdNum);
    const virtual = number(row.fdVirtualItemDescNum);
    if (num !== null) {
      if (!exByNum.has(num)) exByNum.set(num, []);
      exByNum.get(num).push(row);
    }
    if (virtual !== null) {
      if (!exByVirtual.has(virtual)) exByVirtual.set(virtual, []);
      exByVirtual.get(virtual).push(row);
    }
  }

  const field20 = base.headers[20] ?? null;
  const output = [];
  const seen = new Set();
  for (const emblem of emblems.records) {
    const emblemItemNum = number(emblem.fdItemNum);
    if (emblemItemNum === null) continue;
    const matchedExRows = exByNum.get(emblemItemNum) || [];
    for (const match of matchedExRows) {
      const virtual = number(match.fdVirtualItemDescNum);
      if (virtual === null) continue;
      const parent = baseByItem.get(virtual) || null;
      if (!parent || number(parent.fdType) !== 4) continue;
      const childRows = exByVirtual.get(virtual) || [match];
      for (const childEx of childRows) {
        const supply = number(childEx.fdSupplyItemDescNum);
        const child = supply === null ? null : (baseByItem.get(supply) || null);
        const key = [emblem.fdNum, emblemItemNum, virtual, supply].join(":");
        if (seen.has(key)) continue;
        seen.add(key);
        output.push({
          emblemNum: emblem.fdNum,
          emblemType: emblem.fdType ?? "",
          emblemItemNum,
          emblemName: emblem.fdName ?? "",
          matchedExNum: number(match.fdNum),
          parentVirtualItemDescNum: virtual,
          parentBaseType: parent.fdType ?? "",
          baseField20Name: field20,
          parentField20Value: field20 ? (parent[field20] ?? "") : "",
          childExNum: number(childEx.fdNum),
          supplyItemDescNum: supply,
          childBaseFound: Boolean(child),
          childBaseType: child?.fdType ?? "",
          childField20Value: child && field20 ? (child[field20] ?? "") : "",
          childEligibleByKnownPredicate: child && field20
            ? String(child[field20]).trim() !== "TRUE"
            : null
        });
      }
    }
  }

  const outDir = path.join("artifacts", "type155-crosswalk");
  fs.mkdirSync(outDir, { recursive: true });
  const summary = {
    sourceEncoding: "auto-detected (UTF-16LE ItemDesc resources; UTF-8 EmblemInfo resource)",
    files: {
      itemDesc: path.basename(itemDescPath),
      itemDescEx: path.basename(itemDescExPath),
      emblemInfo: path.basename(emblemPath)
    },
    headers: {
      itemDesc: base.headers,
      itemDescEx: ex.headers,
      emblemInfo: emblems.headers
    },
    baseItemDescRows: base.rowCount,
    itemDescExRows: ex.rowCount,
    emblemInfoRows: emblems.rowCount,
    baseItemDescFieldIndex20: field20,
    type4EmblemChildRows: output.length,
    distinctType4Emblems: new Set(output.map(x => x.emblemNum)).size,
    childBaseRowsFound: output.filter(x => x.childBaseFound).length,
    childBaseRowsMissing: output.filter(x => !x.childBaseFound).length,
    childRowsFlaggedTrue: output.filter(x => x.childField20Value === "TRUE").length,
    records: output
  };
  fs.writeFileSync(path.join(outDir, "type155_type4_emblem_child_crosswalk.json"),
    JSON.stringify(summary, null, 2) + "\n");
  const columns = [
    "emblemNum","emblemType","emblemItemNum","emblemName","matchedExNum",
    "parentVirtualItemDescNum","parentBaseType","baseField20Name","parentField20Value",
    "childExNum","supplyItemDescNum","childBaseFound","childBaseType",
    "childField20Value","childEligibleByKnownPredicate"
  ];
  const csv = [columns.join(","), ...output.map(row => columns.map(k => csvCell(row[k])).join(","))].join("\r\n") + "\r\n";
  fs.writeFileSync(path.join(outDir, "type155_type4_emblem_child_crosswalk.csv"), csv, "utf8");
  console.log(JSON.stringify({
    itemDescHeaderField20: field20,
    baseItemDescRows: base.rowCount,
    itemDescExRows: ex.rowCount,
    emblemInfoRows: emblems.rowCount,
    type4Emblems: summary.distinctType4Emblems,
    childRows: output.length,
    childBaseRowsMissing: summary.childBaseRowsMissing,
    output: outDir
  }, null, 2));
}

try { main(); }
catch (error) { console.error(error.stack || error); process.exitCode = 1; }
