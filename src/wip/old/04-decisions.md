---
title: Decisions so far
part: The plan
---
- **Sessions live in the database.** `user_session` is not in the diagram; the site needs it so that logging out really ends a session.
- **Stock goes up through restocks, cancelled orders and refunds where the parts came back, and down only through checkout.** Each change is saved in one transaction with what caused it.
- **Only listed suppliers can restock a part.** The form offers just the suppliers linked to it.
- **A trigger records price changes,** so no page can forget to.
- **Names follow the diagram.** The exception is `USER`, a reserved word, which became `users`. `ORDER` will be `orders` for the same reason.

> **Known gap:** the tables alone don't guarantee that a component has exactly one kind. The "new part" form and the reset script take care of it, but SQL typed straight into the database could still break it.
