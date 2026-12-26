# Price Change Lab

Compare a supplier's old and new price lists and see what the changes cost in a year. Runs in the browser. No install, no account, no API key.

- Compares price per unit, so a smaller case at the same price shows as an increase
- Sorts by yearly dollar impact and flags increases above your limit
- Lists new items and items missing from the new list
- Drafts a note to the supplier that you edit and send yourself
- Imports CSV or pasted rows, exports the comparison, saves projects as JSON

## Run it
Download the folder and open `index.html` in a browser.

## Test it
`node test.js`

## Method
Unit price = list price ÷ pack size. Yearly impact = change in unit price × units bought per year. Items match on SKU, ignoring capitals, spaces and dashes.

## Limits
- Does not handle quantity price breaks, freight, tax or currency.
- Data stays in your browser unless you save a file. Fonts load from jsDelivr.
