import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('two-step form keeps required identity, vehicle and consent',()=>{
 const html=read('index.html');
 assert.equal((html.match(/data-step="\d"/g)||[]).length,2);
 for(const field of ['full_name','phone','email','city','vehicle_type','cedula','license_plate','accept_terms','accept_privacy'])
   assert.match(html,new RegExp('name="'+field+'"'));
 assert.match(read('assets/app.js'),/validateStep\(form, 2\)/);
 assert.match(read('assets/app.js'),/higodriver\.com:' \+ ref/);
});
test('preregistration persists before best effort mail and recovers with code',()=>{
 const php=read('api/register-driver.php');
 assert.ok(php.indexOf("rd_update_application_status($applicationId, 'received')")<php.indexOf("'auto_invite' => true"));
 assert.match(php,/confirmationSent = \$inviteSent/);
 assert.doesNotMatch(php,/rd_send\(502, \['ok' => false, 'error' => 'mail_failed'/);
 assert.match(php,/higodriver\\\.com/);
 assert.match(read('status/index.html'),/resendLink/);
 assert.match(read('assets/app.js'),/driver-application-resend\.php/);
});
test('files are individually saved and review requires a complete set',()=>{
 const html=read('documents/index.html'),js=read('assets/documents.js');
 assert.equal((html.match(/data-document=/g)||[]).length,9);
 assert.match(html,/referrer" content="no-referrer"/);
 assert.match(js,/call\('save',\{document_type:kind,file:await encode\(file\)/);
 assert.match(js,/call\('finish'/);
 assert.match(js,/required\.every/);
 assert.match(js,/call\('status'/);
 assert.match(js,/location\.hash/);
 assert.doesNotMatch(js,/localStorage|sessionStorage/);
 assert.doesNotMatch(js,/innerHTML/);
});
