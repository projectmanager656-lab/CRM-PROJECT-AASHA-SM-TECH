// Async handler wrapper to catch async errors and pass to error middleware
export const asyncHandler = (fn) => {
  return (req, res, next) => {
    return Promise.resolve(fn(req, res, next)).catch(next);
  };
};

export default asyncHandler;
