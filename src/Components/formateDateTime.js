function formatDateTime() {
  
  const date = new Date(); // ✅ define current date
  
  const day = String(date.getDate()).padStart(2, '0'); // ✅ define day
  const month = String(date.getMonth() + 1).padStart(2, '0'); // Months are 0-based
  const year = date.getFullYear();

  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';

  hours = hours % 12;
  hours = hours ? hours : 12; // the hour '0' should be '12'

  const formattedTime = `${hours}:${minutes} ${ampm}`;
  const formattedDate = `${day}/${month}/${year}`;

  const result = `${formattedDate} ${formattedTime}`;
  
  return result;
}
export default formatDateTime;