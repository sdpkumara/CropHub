# MongoDB database design

The application uses a MongoDB database named `crophub` by default. The main collections are `users`, `crops`, `orders` and `deliveries`. Two supporting collections, `counters` and `settings`, maintain numeric identifiers and the initial import marker.

`database.js` creates collection validators and indexes before serving requests. The first start imports `data/initial-data.json` only when all four main collections are empty and no import marker exists. The original record IDs and password hashes are preserved. Subsequent reads and writes use MongoDB.

## Collections

| Collection | Fields |
| --- | --- |
| users | _id, name, email, password_hash, role, phone, district, created_at |
| crops | _id, farmer_id, name, category, district, quantity_kg, price_cents, description, created_at, updated_at |
| orders | _id, buyer_id, crop_id, quantity_kg, unit_price_cents, total_cents, status, delivery_address, delivery_district, created_at, updated_at |
| deliveries | _id, order_id, transporter_id, status, created_at, updated_at |

MongoDB `_id` values are numeric to retain existing project URLs and record relationships. A counter document allocates each new ID atomically. The API exposes `_id` as `id`; relationship fields keep their original names. Dates are UTC strings, and money uses integer cents. Phone numbers are strings to retain their leading zero.

## Relationships

- A farmer has zero or more crops. Each crop references one farmer using `farmer_id`.
- A buyer has zero or more orders. Each order references one buyer and one crop.
- An order has zero or one delivery. Accepting a Pending order creates the delivery.
- An Available delivery has a null `transporter_id`. Once claimed, it references one transporter.

These are document references, not SQL foreign keys. The API checks that referenced records exist and that users have the required role. There is no API for deleting users, orders or deliveries. A transaction prevents deleting crops that have order history, including when a new order is being placed concurrently.

## Validation and indexes

- MongoDB JSON Schema validators require fields, numeric whole quantities, valid categories, roles, districts and statuses.
- An expression validator requires `total_cents = quantity_kg × unit_price_cents`.
- Delivery validation requires a null transporter for Available jobs and a positive numeric transporter for assigned or completed jobs.
- A case-insensitive unique email index prevents duplicate accounts.
- A unique `deliveries.order_id` index prevents multiple jobs for one order.
- Indexes on `crops.farmer_id`, `orders.buyer_id`, `orders.crop_id` and `deliveries.transporter_id` support account views.
- The API adds field-length, phone, price, ownership and status-transition checks.

## Transactions

MongoDB runs as a replica set, locally with a single member or through an external deployment such as Atlas. The driver uses sessions with snapshot reads and majority writes.

- Stock reduction and order insertion commit together.
- Rejection and stock restoration commit together and can occur only once.
- Acceptance and delivery creation commit together.
- Delivery completion and order completion commit together.
- Claiming a job uses a conditional atomic update so two transporters cannot both accept it.

| Entity | Transition |
| --- | --- |
| Order | Pending → Accepted, by the listing's farmer |
| Order | Pending → Rejected, by the listing's farmer; stock is returned |
| Delivery | Available → Assigned, by one transporter |
| Delivery | Assigned → Picked up, by the assigned transporter |
| Delivery | Picked up → Delivered, by the assigned transporter |
| Order | Accepted → Delivered, automatically on delivery completion |

Steps cannot be skipped or reversed through the API. Each order stores its agreed unit price, so later listing price changes do not change earlier totals.

## Storage and inspection

The default local MongoDB process stores its WiredTiger database in `data/mongodb/`. It is stopped without deleting that directory. The launcher downloads a real MongoDB server binary on the first run; records are not stored in a JavaScript mock or browser local storage.

`npm run db:inspect` reads recent records while the application is running. MongoDB Compass can connect using the loopback URI printed by the server. Tests use separate database names and a separate MongoDB process.
