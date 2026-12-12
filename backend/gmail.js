const fs = require('node:fs');
const path = require('node:path');
const nodemailer = require('nodemailer');
const settings = path.join(__dirname, '../.runtime/gmail-sender.json');
const sender = process.env.GMAIL_SENDER;
function transport(password) {
  if (!password && fs.existsSync(settings)) password = JSON.parse(fs.readFileSync(settings, 'utf8')).password;
  if (!sender || !password) return null;
  return nodemailer.createTransport({host:'smtp.gmail.com', port:465, secure:true, auth:{user:sender,pass:password}, connectionTimeout:15000, socketTimeout:20000});
}
module.exports = { sender, transport };
if (require.main === module) {
  (async () => {
    let input = '';
    for await (const chunk of process.stdin) input += chunk;
    const password = input.replace(/\s/g,'');
    if (!/^[a-zA-Z0-9]{16}$/.test(password)) throw Error('Enter the 16-character Google App Password.');
    await transport(password).verify();
    const temp = settings + '.' + require('node:crypto').randomUUID();
    fs.writeFileSync(temp, JSON.stringify({password}), {mode:0o600,flag:'wx'});
    fs.renameSync(temp,settings);
    console.log('Gmail connected. Click Request verification code on the signup page.');
  })().catch(() => { console.error('Gmail setup failed. Check the App Password, account and internet connection.');process.exitCode=1; });
}
