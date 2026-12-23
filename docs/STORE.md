# Store: how it works

The rules below are the owner's (23 December 2026) unless marked as ours.

## Rules

| Subject | Rule |
| --- | --- |
| Exchange | Within 7 days, unused, in its packing, with the bill. No money back. Fitted parts and opened scents or car care cannot come back. |
| Exchange price | The new items cost the same or more; the customer pays the difference. The 7 days do not start again. (Ours.) |
| Faulty, wrong or not supplied | Refunded in full, by item. Only the admin refunds. |
| Delivery charge | Not returned on an exchange. |
| Counter discount | Any amount, admin only. The reason is required and saved. |
| Not collected | An unpaid order is cancelled 7 days after it was ready, or after its fitting day if that is later. The customer is told and the stock goes back on sale. |
| Fitted parts (Mods) | Paid before fitting starts. A car with an unpaid part cannot move to "in progress". |
| Gift wrap | Free, with a note. (Ours.) |
| Tax | Prices include GST. Bills show no GST until the GSTIN is set. |

## One stock count

- Each size or colour is one `inventoryItems` record (category `RETAIL`), the same collection as workshop materials.
- Placing an order **holds** stock (`heldQty`). The count (`stockQty`) goes down only when the buyer gets the goods.
- Every change to the count writes an `inventoryTxns` line. Correct a count in Admin, Stock; never in the product form.
- Code: `functions/src/lib/store-stock.ts`.

## Money

- A paid order writes one payment (`pay_{orderId}`), one numbered bill (`inv_{orderId}`) and its ledger row in the same transaction, so day close, reports and Payments include it.
- Staff take cash. The admin also records UPI and bank transfers.
- Refunds and exchanges are made on the order in Admin, not from Payments or Bills.
- Code: `functions/src/lib/store-money.ts`, `functions/src/functions/store/`.

## Opening the store

1. Deploy the backend, then promote the apps. Four functions are new: `createCounterSale`, `exchangeStoreItem`, `refundStoreOrder`, `linkStoreOrderToJob`. Check each can be reached: new functions have gone live unreachable before (see `scripts/public-callables.manifest`).
2. Set `STORE_RELEASE_ENABLED=true` for the functions and `EXPO_PUBLIC_STORE_RELEASE_ENABLED=true` for the customer app, and release both again. Until then every store screen says it is not open.
3. In Admin, Store: add products with their opening stock and set the delivery charge. Counter sales work from here on.
4. In Admin, Store: switch the store to open. Customers can order.
