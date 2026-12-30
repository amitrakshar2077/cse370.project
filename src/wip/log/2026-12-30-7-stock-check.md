---
title: Stock reduction checked, cart fix
---

- Placing an order takes its parts out of stock, in the same transaction as the order and payment
- Not enough stock: the order is refused and nothing changes
- Cancelling puts the parts back; a refund does so only if staff tick that they can be sold again
- Fixed: "Add to cart" sometimes failed when several customers used their carts at the same moment. MariaDB asks to run such a change again, and now the site does
