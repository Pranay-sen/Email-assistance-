// Used only on the owner's laptop. The mail client opens an addressed draft for the owner to send.
require('dotenv').config({ path: require('node:path').join(__dirname, '.env') });
const mongoose = require('mongoose');
const { spawn } = require('node:child_process');
const { emailAddress, prepareManualEmail } = require('./verification');

async function main() {
  let address = process.argv[2];
  if (!address) {
    const prompt = require('node:readline/promises').createInterface({ input: process.stdin, output: process.stdout });
    try { address = await prompt.question("Recipient's requested email address: "); } finally { prompt.close(); }
  }
  const email = emailAddress(address);
  if (!email) throw new Error('Usage: npm run verification-mail -- friend@example.com');
  if (!process.env.JWT_SECRET) throw new Error('Set JWT_SECRET in backend/.env.');
  await mongoose.connect(process.env.MONGODB_URL || 'mongodb://127.0.0.1:27028/hawkmail');
  const code = await prepareManualEmail(email);
  const body = 'Your email verification code is ' + code + '. It expires in 10 minutes.';
  const link = 'mailto:' + encodeURIComponent(email) + '?subject=Email%20verification&body=' + encodeURIComponent(body);
  if (process.platform !== 'win32') throw new Error('Opening the verification draft requires the Windows host.');
  await new Promise((resolve, reject) => {
    // Pass the URI as one argument; addresses and message contents never enter a shell.
    const app = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', link], { shell: false, windowsHide: true });
    app.on('error', reject);
    app.on('exit', status => status === 0 ? resolve() : reject(new Error('Could not open the default mail client.')));
  });
  console.log('Send the addressed draft from your default mail app. Only the recipient should receive the code.');
}
main().catch(e => { console.error(e.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
