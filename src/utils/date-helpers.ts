export const getTimezone = () => 'Asia/Ho_Chi_Minh';

export const getNow = () => new Date();

export const formatDateForHumans = (date: Date): string => {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: getTimezone(),
    dateStyle: 'full',
    timeStyle: 'long',
  }).format(date);
};

export const getStartOfDay = (date: Date = new Date()) => {
  const str = date.toLocaleString('en-US', { timeZone: getTimezone() });
  const d = new Date(str);
  d.setHours(0, 0, 0, 0);
  return d;
};

export const getEndOfDay = (date: Date = new Date()) => {
  const str = date.toLocaleString('en-US', { timeZone: getTimezone() });
  const d = new Date(str);
  d.setHours(23, 59, 59, 999);
  return d;
};

export const getStartOfWeek = (date: Date = new Date()) => {
  const str = date.toLocaleString('en-US', { timeZone: getTimezone() });
  const d = new Date(str);
  const day = d.getDay() || 7; // Get current day number, converting Sun. to 7
  if (day !== 1) d.setHours(-24 * (day - 1)); // adjust when day is not monday
  d.setHours(0, 0, 0, 0);
  return d;
};
