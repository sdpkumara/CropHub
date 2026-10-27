# CropHub
A Web-Based Agricultural Marketplace Connecting Farmers, Buyers, and Transporters.
CropHub is a mini project where farmers can advertise crops, buyers can place orders and transporters can manage deliveries.
The project uses Node.js, Express, SQLite, HTML, CSS, JavaScript and Bootstrap.

## How to run
Install Node.js 24.
Open a terminal in the CropHub folder and run:

npm install
npm start

Open http://localhost:3000 in a browser.

The database is created at data/crophub.db when the application starts for the first time.

## Demo login details
Farmer: farmer@crophub.test
Buyer: buyer@crophub.test
Transporter: transporter@crophub.test
Second farmer: farmer2@crophub.test
Password for all demo accounts: CropHub123!

New users can also register.

## Main features
- Registration, login and profile editing.
- Farmers can add, view, edit and delete their own crop listings.
- Buyers can search, filter and sort crop listings.
- Buyers can view a farmer's profile and order their crops.
- Farmers can accept or reject orders.
- Transporters can accept delivery jobs and update delivery progress.
- Users can view their orders and delivery details.

## How ordering works
1. A farmer adds a crop with a price and available quantity.
2. A buyer places an order with a quantity and delivery address.
3. The ordered quantity is reserved from the available stock.
4. The farmer accepts or rejects the order.
5. If rejected, the reserved quantity is returned to stock.
6. If accepted, a delivery job becomes available.
7. A transporter accepts the job and marks it as picked up and delivered.

The order keeps the price recorded when it was placed.
A crop with order history cannot be deleted. The farmer can set its available quantity to zero to stop further orders.

## Project files
- server.js starts the server.
- app.js sets up Express, sessions, routes and error handling.
- database.js creates the database tables and demo records.
- routes/ contains the code for accounts, crops, orders and deliveries.
- middleware/ contains login and role checks.
- utils/ contains password and input validation functions.
- public/ contains the frontend HTML, CSS, JavaScript and logo.
- data/ stores the local database.
- tests/ contains automated tests.
- docs/DATABASE.md explains the database structure.

## Database
The main tables are Users, Crops, Orders and Deliveries.
The tables are connected using foreign keys. Prices are stored as integer cents and crop quantities are stored as whole kilograms.
See docs/DATABASE.md for the database diagram and field details.

## Testing
Run the automated tests using:

npm test

The tests use temporary databases rather than the application's saved database.
The tests check crop CRUD, validation, access permissions, ordering, stock changes, deliveries and data persistence.

## Limitations
- Each order contains one crop.
- Quantities must be entered in whole kilograms.
- Payments and delivery charges are arranged outside the application.
- There is no online payment, chat or GPS tracking.
- Buyers cannot cancel orders, and pending orders do not expire automatically.
- Users need to log in again after the server restarts.
- The application is intended for a local project demonstration.