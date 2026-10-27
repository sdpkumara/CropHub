const districts = [
  'Ampara', 'Anuradhapura', 'Badulla', 'Batticaloa', 'Colombo', 'Galle',
  'Gampaha', 'Hambantota', 'Jaffna', 'Kalutara', 'Kandy', 'Kegalle',
  'Kilinochchi', 'Kurunegala', 'Mannar', 'Matale', 'Matara', 'Monaragala',
  'Mullaitivu', 'Nuwara Eliya', 'Polonnaruwa', 'Puttalam', 'Ratnapura',
  'Trincomalee', 'Vavuniya'
];
const categories = ['Vegetables', 'Fruits', 'Grains', 'Pulses', 'Other'];

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function check(condition, message, status = 400) {
  if (!condition) throw new HttpError(status, message);
}

function text(value, label, min = 1, max = 100) {
  check(typeof value === 'string', `${label} is required.`);
  const result = value.trim();
  check(result.length >= min && result.length <= max,
    `${label} must contain ${min} to ${max} characters.`);
  return result;
}

function integer(value, label, min = 1, max = 1000000) {
  check(typeof value === 'number' || typeof value === 'string', `${label} is invalid.`);
  check(String(value).trim() !== '', `${label} is required.`);
  const result = Number(value);
  check(Number.isSafeInteger(result) && result >= min && result <= max,
    `${label} must be a whole number between ${min} and ${max}.`);
  return result;
}

function price(value) {
  check(typeof value === 'number' || typeof value === 'string', 'Enter a valid price.');
  const result = String(value).trim();
  check(/^\d+(\.\d{1,2})?$/.test(result), 'Price can have at most two decimal places.');
  const cents = Math.round(Number(result) * 100);
  check(Number.isSafeInteger(cents) && cents > 0 && cents <= 100000000,
    'Price must be between Rs. 0.01 and Rs. 1,000,000 per kg.');
  return cents;
}

function district(value) {
  check(districts.includes(value), 'Select a valid district.');
  return value;
}

function transaction(db, operation) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = operation();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

module.exports = { districts, categories, HttpError, check, text, integer, price, district, transaction };
