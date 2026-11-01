# CropHub

CropHub is an agricultural marketplace connecting farmers, buyers and transporters. Farmers publish crop listings, buyers order directly, and transporters complete delivery jobs.

## Technologies

| Part | Technology | Purpose |
| --- | --- | --- |
| Frontend | React, JavaScript, HTML, CSS, Bootstrap | Components, forms, navigation, dashboards and responsive layout |
| Backend | Express on Node.js | REST API, authentication, validation, permissions and business rules |
| Database | MongoDB with the official Node.js driver | Persistent users, crop listings, orders and deliveries |
| Sessions | express-session | Cookie-based login sessions and CSRF protection |
| Build | esbuild | Bundles the React JSX source into browser JavaScript |

The React frontend calls the Express API using fetch. Express validates the request and reads or writes MongoDB. The backend and frontend are served from the same address.

## Run locally

Requirements: Node.js 24 LTS, npm, a modern 64-bit operating system and a web browser. Internet access is needed for the first dependency installation and the first MongoDB binary download.

From the project folder:

```sh
npm install
npm start
```

Wait for `CropHub is running at http://localhost:3000`, then open that address. React is built automatically before the server starts.

When no `MONGODB_URI` is set, the application starts a real local MongoDB process through `mongodb-memory-server-core`. It uses the WiredTiger disk storage engine and saves records in `data/mongodb/`. Despite the launcher's name, this configuration is persistent, not an in-memory mock. MongoDB listens on the local loopback interface, normally port 27018, as a single-member replica set so transactions work. The terminal prints its connection URI for MongoDB Compass.

The first start downloads the MongoDB server binary and may take several minutes. Keep the terminal open while using the website. Stop with Ctrl+C; the MongoDB files remain on disk. Do not delete `data/mongodb/` if you want to keep records created after installation. Keep a backup with the app stopped.

## Existing project records

On the first start of an empty database, `data/initial-data.json` imports the saved project records: 6 users, 10 crops, 5 orders and 3 deliveries. Existing numeric IDs, dates, password hashes and order prices are retained. The import runs in a transaction and is not repeated over an existing database.

Sample account logins:

| Role | Email |
| --- | --- |
| Farmer | farmer@crophub.test |
| Buyer | buyer@crophub.test |
| Transporter | transporter@crophub.test |
| Second farmer | farmer2@crophub.test |

Password for these sample accounts: `CropHub123!`. New accounts can be created through registration. The login page has no demo account panel.

The initial-data file is not a live database or a backup of future changes. After import, all application reads and writes use MongoDB.

## Use an external MongoDB database

This is optional. The default local setup needs no connection string.

Copy `.env.example` to `.env` and set `MONGODB_URI` to a MongoDB Atlas connection string or a local replica-set URI. Set `MONGODB_DB=crophub`, or choose a separate database name. MongoDB Atlas requires a database user and network access for the computer running CropHub.

A standalone MongoDB instance without a replica set is rejected because order and stock updates require multi-document transactions. Credentials in `.env` must not be committed. Do not point the project at a database that holds unrelated application records.

Optional environment variables:

- `PORT`: website port, default 3000.
- `MONGODB_PORT`: managed local MongoDB port, default 27018.
- `MONGODB_DB`: database name, default crophub.
- `SESSION_SECRET`: private cookie signing key. Sessions are still stored in server memory.
- `SEED_DEMO=false`: start an empty database without importing the packaged records.

## Main features

- Registration, login, logout and profile editing.
- Separate farmer, buyer and transporter dashboards.
- Full crop CRUD with farmer ownership checks.
- Search by crop or farmer, district/category filters and sorting.
- Public farmer pages with listings.
- Buyer ordering with stock reservation and saved agreed prices.
- Farmer acceptance or rejection, with stock restored on rejection.
- Delivery claiming and progress updates by the assigned transporter.
- Crop illustrations, category fallback images and responsive layouts.
- Client and server validation, salted password hashes and CSRF protection.

## Order and delivery process

1. A farmer publishes a crop with available whole kilograms and a price per kg.
2. A buyer enters quantity and delivery details.
3. A MongoDB transaction reserves stock and creates the order together.
4. The farmer accepts or rejects the pending order.
5. Rejection returns reserved stock. Acceptance creates one delivery job.
6. One transporter claims the job, then marks it Picked up and Delivered.
7. Completing the delivery also changes the buyer's order to Delivered.

Orders retain their agreed unit price. Listings with any order history cannot be deleted; set stock to zero to stop new orders. Money is stored as integer cents.

## Project structure

- `client/src/main.jsx`: React entry point.
- `client/src/App.jsx`: application layout, navigation and page routing.
- `client/src/context.jsx`: session state, API calls and shared hooks.
- `client/src/pages/`: marketplace, account, dashboard, crop and transaction components.
- `client/src/components/`: reusable forms, cards, tables and action buttons.
- `server.js`: application and local database startup/shutdown.
- `app.js`: Express middleware, sessions, CSRF, API routes and static files.
- `database.js`: MongoDB connection, validators, indexes, transactions and initial import.
- `routes/`: account, crop, order and delivery endpoints.
- `middleware/` and `utils/`: permissions, validation and password hashing.
- `public/`: HTML shell, CSS, images and generated React bundle.
- `scripts/build.js`: React build.
- `scripts/inspect-database.js`: read-only MongoDB record inspection.
- `data/initial-data.json`: first-run project records.
- `data/mongodb/`: generated persistent local MongoDB files, excluded from Git.
- `tests/application.test.js`: integration tests against an isolated real MongoDB replica set.
- `docs/DATABASE.md`: collections, references, validators and status rules.

## Tests and database evidence

```sh
npm test
```

The 11 tests cover CRUD, persistence after a database process restart, validation, accounts, password hashing, access control, CSRF, order prices, stock changes, deliveries, MongoDB validators/indexes, concurrent ordering and initial import. Tests create separate temporary databases and do not change your application records.

With CropHub running, open a second terminal in the project folder:

```sh
npm run db:inspect
```

This prints recent crops, orders and deliveries directly from MongoDB. Alternatively, connect MongoDB Compass using the local URI shown at startup. Database files and the initial import file are outside the public web directory.

After changing React source, run `npm run build` and refresh, or restart using `npm start`. `npm run dev` builds once and watches backend changes; it does not provide frontend hot reload.

## Limitations

- One crop per order; quantities are whole kilograms.
- Payments, transport fees and exact pickup arrangements are agreed directly.
- No online payment, chat, GPS tracking, administrator role or buyer cancellation.
- Pending orders do not expire automatically.
- Login sessions end when the Node.js server restarts; business records remain saved.
- MongoDB document validators do not provide SQL foreign keys. API checks and transactions maintain references; direct manual database edits must preserve them.
- The managed local database is intended for this local academic demonstration. Use a secured external MongoDB deployment and a persistent session store for public hosting.
