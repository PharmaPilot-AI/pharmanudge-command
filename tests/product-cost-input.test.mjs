import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

// Exercise the native attributes from the actual shared Add/Edit cost field.
// No application server, account, mutation, or database is involved.
const source = readFileSync(new URL("../src/routes/products.tsx", import.meta.url), "utf8");
const field = source.match(/<Input\s+id="add-product-cost"[\s\S]*?\/>/)?.[0];
assert.ok(field, "shared product cost input must exist");
const type = field.match(/type="([^"]+)"/)?.[1];
const min = field.match(/min=\{([^}]+)\}/)?.[1];
const step = field.match(/step="([^"]+)"/)?.[1];
const html = `<label for="cost">Cost per base unit (₦)</label><input id="cost" type="${type}" min="${min}"${step ? ` step="${step}"` : ""}${/\brequired\b/.test(field) ? " required" : ""}>`;

function validity(values) {
  mkdirSync("/tmp/browser", { recursive: true });
  const folder = mkdtempSync("/tmp/browser/product-cost-");
  const script = `${folder}/check.py`;
  writeFileSync(script, `
import asyncio, json, sys
from playwright.async_api import async_playwright, expect
async def main():
    payload = json.load(sys.stdin)
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={"width":1280,"height":1800})
        await page.set_content(payload["html"])
        cost = page.get_by_label("Cost per base unit (₦)", exact=True)
        await expect(cost).to_be_visible()
        rows = []
        try:
            for value in payload["values"]:
                await cost.fill(value)
                await expect(cost).to_have_value(value)
                rows.append(await cost.evaluate("el => ({valid: el.checkValidity(), stepMismatch: el.validity.stepMismatch, rangeUnderflow: el.validity.rangeUnderflow, value: el.value, number: Number.isFinite(el.valueAsNumber) ? el.valueAsNumber : null})"))
            print(json.dumps(rows))
        except Exception:
            print(await page.locator("body").aria_snapshot(), file=sys.stderr)
            raise
        finally:
            await browser.close()
asyncio.run(main())
`);
  const result = spawnSync("python3", [script], { input: JSON.stringify({ html, values }), encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test("product costs accept non-negative decimals without reducing numeric precision", () => {
  const values = ["177.50", "177.12345", "0.01", "0", "178"];
  const rows = validity(values);
  for (const [index, row] of rows.entries()) {
    assert.equal(row.valid, true, values[index]);
    assert.equal(row.stepMismatch, false, values[index]);
    assert.equal(row.number, Number(values[index]), values[index]);
  }
});

test("product costs still reject negative values", () => {
  const [row] = validity(["-0.01"]);
  assert.equal(row.valid, false);
  assert.equal(row.rangeUnderflow, true);
});

test("product cost remains optional", () => {
  const [row] = validity([""]);
  assert.equal(row.valid, true);
});