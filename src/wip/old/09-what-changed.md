---
title: What changed since
part: Background
---
The biggest change: the first idea compared prices across many shops. The diagram is **one shop that sells parts itself**, so it gained customers, orders and suppliers.

| First idea | In the diagram |
| :-- | :-- |
| Shop, Listing | One store, with `SUPPLIER` and `RESTOCK` behind it |
| PriceStockChange | `PRICE_HISTORY` for prices, `RESTOCK` for deliveries |
| Guide | `PROJECT` |
| Learning materials | `TUTORIAL`, written by an educator |
| Bill of materials | `REQUIRES` |
| Step, Tool | `PROJECT_STEP`, `PROJECT_TOOL` |
| SubstituteFor | `alternative_of` in `COMPONENT` |
| BasedOn | `based_on` in `PROJECT` |
| Datasheet as an entity | A column in `COMPONENT` |

**New in the diagram**

- User accounts, with customer, staff and educator roles
- Cart, orders, vouchers, payment and shipment
- Reviews

**No longer there**

- Manufacturer (the closest thing is a supplier's brands)
- Cheapest shop, for one part or a whole BOM
- Users posting dead links and new links

**No table of their own, but a query could still work them out**

- Sorting by popularity
- The lowest price ever
- Projects you can build with the parts in stock
