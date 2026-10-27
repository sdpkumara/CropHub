# Database design

The SQLite file is `data/crophub.db`. It is created automatically on first start. The `database.js` file contains the actual SQL schema.

```mermaid
erDiagram
    USERS ||--o{ CROPS : lists
    USERS ||--o{ ORDERS : places
    USERS o|--o{ DELIVERIES : transports
    CROPS ||--o{ ORDERS : receives
    ORDERS ||--o| DELIVERIES : has
    USERS {
        INTEGER id PK
        TEXT name
        TEXT email UK
        TEXT password_hash
        TEXT role
        TEXT phone
        TEXT district
        TEXT created_at
    }
    CROPS {
        INTEGER id PK
        INTEGER farmer_id FK
        TEXT name
        TEXT category
        TEXT district
        INTEGER quantity_kg
        INTEGER price_cents
        TEXT description
        TEXT created_at
        TEXT updated_at
    }
    ORDERS {
        INTEGER id PK
        INTEGER buyer_id FK
        INTEGER crop_id FK
        INTEGER quantity_kg
        INTEGER unit_price_cents
        INTEGER total_cents
        TEXT status
        TEXT delivery_address
        TEXT delivery_district
        TEXT created_at
        TEXT updated_at
    }
    DELIVERIES {
        INTEGER id PK
        INTEGER order_id FK,UK
        INTEGER transporter_id FK
        TEXT status
        TEXT created_at
        TEXT updated_at
    }
```

## Relationships

- One farmer can have many crop listings. A crop belongs to one farmer.
- One buyer can place many orders. Each order is for one crop.
- An order has no delivery job while Pending or Rejected. Acceptance creates exactly one delivery job.
- An available delivery job has no transporter. After assignment it belongs to one transporter. A transporter can have many jobs.
- Role checks are enforced by the application; foreign keys enforce that the referenced users and crops exist.

## Design choices

- Emails are unique without regard to letter case.
- Phone numbers use TEXT so their leading zero is retained.
- Money uses INTEGER cents: Rs. 180.50 is stored as 18050. This avoids floating-point money calculations.
- Quantities use INTEGER whole kilograms. Order quantity must be positive; available quantity can be zero.
- An order stores its agreed unit price and total. Editing the listing price does not alter previous order prices.
- The order's buyer, crop, delivery address and agreed price represent that transaction. Farmer and crop display names are read from their current profiles/listings.
- CHECK constraints restrict roles, categories, statuses and monetary values.
- UNIQUE `deliveries.order_id` prevents duplicate delivery jobs for one order.
- Foreign keys use RESTRICT to protect related history. Crop deletion checks give a helpful error before a foreign-key violation would occur.
- Transactions keep stock reservation and order creation together. The same approach is used for rejection/stock restoration and delivery completion.
- Indexes support the common foreign-key lookups used by dashboards.

## Status rules

| Entity | Allowed transition |
| --- | --- |
| Order | Pending to Accepted, by the crop's farmer. |
| Order | Pending to Rejected, by the crop's farmer; stock is restored. |
| Delivery | Available to Assigned, by one transporter. |
| Delivery | Assigned to Picked up, by the assigned transporter. |
| Delivery | Picked up to Delivered, by the assigned transporter. |
| Order | Accepted to Delivered, automatically when its delivery completes. |

Status steps cannot be reversed or skipped through the API.
