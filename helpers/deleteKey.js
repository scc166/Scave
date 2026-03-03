const deleteKey = ({ obj, keys }) => {
    if (!obj || typeof obj !== "object") return obj;
  
    const newObj = { ...obj };
    keys.forEach((key) => delete newObj[key]);
  
    return newObj;
  };
  
  module.exports = deleteKey;
  