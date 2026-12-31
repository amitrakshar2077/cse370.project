---
title: Relationships
part: The design
---
A **bold** entity must take part (total participation).

### Shopping

| Relationship | Ratio | Its own attributes |
| :-- | :-- | :-- |
| Customer *places* **Order** | 1 : n | |
| Customer *has* **Cart** | 1 : 1 | |
| Component *added to* Cart | n : m | quantity |
| **Order** *contains* Component | m : n | quantity, unit_price |
| Order *discounted by* Voucher | n : 1 | |
| Order *paid by* **Transaction** | 1 : 1 | |
| Order *shipped via* **Shipment** | 1 : 1 | |
| Customer *reviews* Component | m : n | rating, comment |

### Catalogue and stock

| Relationship | Ratio | Its own attributes |
| :-- | :-- | :-- |
| **Component** *belongs to* Category | n : 1 | |
| Category *subcategory of* Category | n : 1 | |
| Component *has alternatives* Component | 1 : n | |
| Component *has pin* **Pin** | 1 : n | |
| Component *price log* **PriceHistory** | 1 : n | |
| Staff *restocks* Component from Supplier | 1 : n : 1 | quantity, restock_date |

### Learning

| Relationship | Ratio | Its own attributes |
| :-- | :-- | :-- |
| Educator *writes* **Tutorial** | 1 : n | |
| Tutorial *features* Project | m : n | |
| Tutorial *covers* Component | m : n | |
| **Project** *requires* Component | m : n | quantity |
| Project *based on* Project | n : 1 | |
