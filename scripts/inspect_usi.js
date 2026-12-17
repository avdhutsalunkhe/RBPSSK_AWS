const fs = require('fs');
const content = fs.readFileSync('c:/Users/Administrator/Desktop/usi.sql', 'utf8');
const pos = content.indexOf('be_employees` VALUES');
console.log('pos:', pos);
if (pos !== -1) {
  const line = content.substring(pos, pos + 300);
  console.log('Sample:', line);
}
