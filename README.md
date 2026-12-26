# Price Change Lab

Open index.html locally. Start with Load sample lists or both CSV templates. Run checks with: node test.js

- Compare unit prices, pack changes and annual cost impact. IDs ignore case, spaces and dashes; other punctuation is retained.
- Enter quantity breaks as min qty in packs. Order size is the usual number of packs for each list; a missing order size uses the other list's value, then 1. Enter a new-list order size when the new pack count differs. Items with no eligible tier are listed and excluded from totals.
- A blank pack uses the other list's pack, then 1. Annual units always mean individual units, not packs.
- Adjust each list by its entered freight percentage. Multiply new prices by your exchange multiplier to express them in the old list's currency. No rates or prices are looked up. All dollar labels represent that chosen comparison currency.
- Review new/missing items and an editable supplier draft containing every flagged item. Nothing is sent. Export results and warnings, print all results, or save/open JSON projects. Browser saving reports failures.

CSV accepts comma, semicolon or tab separators, quoted fields, BOMs and Windows line endings. Use dot decimals and grouped thousands. Blank required prices, duplicate fields and malformed rows produce errors. Fix warnings before relying on a partial comparison.

Limits: one usual order size per SKU per list; no order-frequency distribution or tax calculation. Unit calculations retain fractional cents; annual item amounts round to cents before summing. Calculated money above 1 trillion is rejected to protect precision. Files are limited to 5 MiB and pasted text to 5,242,880 characters. There is no fixed row or supplier-draft line cap. Tables show 100 rows per page; exports and printing retain all results. Data stays on this device unless you copy, print or save it.
