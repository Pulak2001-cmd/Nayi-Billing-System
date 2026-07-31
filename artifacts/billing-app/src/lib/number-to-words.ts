const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function convertHundreds(num: number): string {
  if (num === 0) return '';
  if (num < 10) return ones[num];
  if (num < 20) return teens[num - 10];
  if (num < 100) {
    const tenDigit = Math.floor(num / 10);
    const oneDigit = num % 10;
    return tens[tenDigit] + (oneDigit > 0 ? ' ' + ones[oneDigit] : '');
  }
  const hundredDigit = Math.floor(num / 100);
  const remainder = num % 100;
  return ones[hundredDigit] + ' Hundred' + (remainder > 0 ? ' ' + convertHundreds(remainder) : '');
}

export function numberToIndianWords(num: number): string {
  if (num === 0) return 'Zero';
  
  // Handle decimals by rounding to 2 decimal places
  const rounded = Math.round(num * 100) / 100;
  const integerPart = Math.floor(rounded);
  const decimalPart = Math.round((rounded - integerPart) * 100);
  
  let result = '';
  
  if (integerPart === 0) {
    result = 'Zero';
  } else {
    const crore = Math.floor(integerPart / 10000000);
    const lakh = Math.floor((integerPart % 10000000) / 100000);
    const thousand = Math.floor((integerPart % 100000) / 1000);
    const hundred = integerPart % 1000;
    
    const parts: string[] = [];
    if (crore > 0) parts.push(convertHundreds(crore) + ' Crore');
    if (lakh > 0) parts.push(convertHundreds(lakh) + ' Lakh');
    if (thousand > 0) parts.push(convertHundreds(thousand) + ' Thousand');
    if (hundred > 0) parts.push(convertHundreds(hundred));
    
    result = parts.join(' ');
  }
  
  if (decimalPart > 0) {
    result += ' and ' + convertHundreds(decimalPart) + ' Paise';
  }
  
  return 'INR ' + result + ' Only';
}
