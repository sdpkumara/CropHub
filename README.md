# CropHub
A web-based agricultural marketplace connecting farmers, buyers and transporters.
Farmers can publish crop listings, buyers can place orders directly and transporters can accept delivery jobs.

## Technologies used
- Frontend: HTML, CSS, JavaScript and Bootstrap.
- Backend: Node.js and Express.
- Database: SQLite using Node.js's built-in SQLite module.
- Login sessions: express-session.

The frontend sends requests to the Express API. The backend validates the requests, reads or updates the database and returns a response.

## Run the project
Requirements: Node.js 24 LTS, npm and a web browser.
Open a terminal in the CropHub folder and run:
    npm install
    npm start
Open http://localhost:3000 in a browser.

SQLite does not need to be installed separately. The application creates data/crophub.db if it does not exist.
Bootstrap and application images are served locally. Internet access is needed for the first package installation.

## Sample accounts
The initial sample accounts are:
Farmer-farmer@crophub.test
Buyer-buyer@crophub.test
Transporter-transporter@crophub.test

Password for these accounts: CropHub123!

Enter the details through the login form. New users can register their own accounts.

Sample data is added only when the users table is empty. Changing the sample records in database.js does not update an existing database.

## Main features
- Registration, login, logout and profile editing.
- Separate dashboards for farmers, buyers and transporters.
- Farmers can add, view, edit and delete their own crop listings.
- Search by crop or farmer, district and category filters, and sorting.
- Public farmer profiles showing their crop listings.
- Buyers can place orders and view their progress.
- Farmers can accept or reject orders.
- Transporters can accept jobs and update delivery progress.
- Crop icons selected by category and supported crop names.
- Validation, role checks and ownership checks.

## Order and delivery process
1. A farmer adds a crop with a price per kilogram and available quantity.
2. A buyer enters the required quantity and delivery details.
3. The application saves the order and reserves stock in one database transaction.
4. The farmer accepts or rejects the pending order.
5. Rejection returns the reserved stock. Acceptance creates a delivery job.
6. A transporter accepts the available job.
7. The assigned transporter marks it as Picked up, then Delivered.
8. The buyer's order also becomes Delivered.

Each order keeps the unit price recorded when it was placed.
A crop with order history cannot be deleted. Its available quantity can be set to zero to stop new orders.

## Project structure
- server.js starts the server.
- app.js configures Express, sessions, CSRF protection and routes.
- database.js defines the tables and initial sample records.
- routes/auth.js handles accounts and profiles.
- routes/crops.js handles crop listings.
- routes/orders.js handles orders and farmer decisions.
- routes/deliveries.js handles delivery jobs.
- middleware/auth.js checks login and account roles.
- utils/ contains validation, password hashing and transaction functions.
- public/ contains the frontend and images.
- data/ contains the saved SQLite database.
- tests/ contains automated integration tests.
- docs/DATABASE.md explains the database structure.

## Database
The main tables are users, crops, orders and deliveries.
Foreign keys connect the records. Prices are stored as integer cents and quantities are stored as whole kilograms.
Business records remain saved after restarting the server. Users must log in again because login sessions are held in server memory.

Keep a backup of data/crophub.db to preserve existing accounts, listings and orders.

## Testing
Run:
    npm test

Tests use temporary databases and do not change the application's saved database.
They cover crop CRUD, persistence, validation, registration, password hashing, access permissions, CSRF protection, stock changes, order prices, deliveries and database constraints.

## Limitations
- Each order contains one crop.
- Quantities must be whole kilograms.
- Payments and transport fees are arranged directly between the parties.
- There is no online payment, chat, GPS tracking or administrator role.
- Buyers cannot cancel orders, and pending orders do not expire automatically.
- Exact pickup addresses are arranged directly with the farmer.
- This version is intended to run locally for the academic project.