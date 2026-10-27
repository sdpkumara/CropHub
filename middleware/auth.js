const { check } = require('../utils/validation');

function requireLogin(role) {
  return (req, res, next) => {
    try {
      check(req.user, 'Please log in to continue.', 401);
      if (role) check(req.user.role === role, 'Your account cannot perform this action.', 403);
      next();
    } catch (error) {
      next(error);
    }
  };
}

module.exports = { requireLogin };
