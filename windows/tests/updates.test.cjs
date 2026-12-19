'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Updates,AutomaticUpdateScheduler,compareVersions,installerDeadline,UPDATE_ARGUMENTS,FEED,REPOSITORY}=require('../lib/updates.cjs');
function fixture(){const pair=crypto.generateKeyPairSync('ed25519'),publicKey=pair.publicKey.export({format:'der',type:'spki'}).subarray(-32).toString('base64');const bytes=Buffer.alloc(2500,7);bytes.write('MZ');const manifest={schemaVersion:1,repository:REPOSITORY,platform:'win32',arch:'x64',version:'1.7.1',build:63,sourceRevision:'a'.repeat(40),url:'https://github.com/'+REPOSITORY+'/releases/download/windows-1.7.1-build63/ClipBoardLine-Setup-1.7.1-x64.exe',size:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};const envelope=value=>{const payload=Buffer.from(JSON.stringify(value));return Buffer.from(JSON.stringify({payload:payload.toString('base64'),signature:crypto.sign(null,payload,pair.privateKey).toString('base64')}));};return{bytes,manifest,publicKey,envelope};}
function setup(t){const f=fixture(),directory=fs.mkdtempSync(path.join(os.tmpdir(),'clipboardline-update-test-'));t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));let now=1_000_000,calls=[];const options={build:62,version:'1.7.0',publicKey:f.publicKey,clock:()=>now,fetcher:async url=>{calls.push(url);return{bytes:url===FEED?f.envelope(f.manifest):f.bytes};}};const updates=new Updates(directory,options);return{f,directory,options,updates,calls,time:value=>{now=value;}};}
test('concurrent manual/automatic checks share one signed fetch; About refresh throttles while manual refresh does not',async t=>{const s=setup(t);const first=s.updates.check(),second=s.updates.check();assert.equal(first,second);await first;assert.equal(s.calls.length,1);await s.updates.check({force:false});assert.equal(s.calls.length,1);await s.updates.check();assert.equal(s.calls.length,2);s.time(1_060_000);await s.updates.check({force:false});assert.equal(s.calls.length,3);assert.equal(s.updates.state.canInstall,true);assert.equal(s.updates.state.busy,false);});
test('automatic preference stops all checks; hourly success and five-minute failure retry use actual completion state',async t=>{const s=setup(t);let enabled=false;const schedule=new AutomaticUpdateScheduler(s.updates,{enabled:()=>enabled,clock:s.options.clock});await schedule.tick();assert.equal(s.calls.length,0);enabled=true;await schedule.tick();assert.equal(s.calls.length,1);s.time(1_060_000);await schedule.tick();assert.equal(s.calls.length,1);s.time(4_600_000);await schedule.tick();assert.equal(s.calls.length,2);s.updates.fetcher=async()=>{s.calls.push('offline');throw new Error('offline');};s.time(8_200_000);await schedule.tick();assert.ok(s.updates.state.error);assert.equal(s.updates.state.availableBuild,63);s.time(8_499_999);await schedule.tick();assert.equal(s.calls.length,3);s.time(8_500_000);await schedule.tick();assert.equal(s.calls.length,4);enabled=false;s.time(99_000_000);await schedule.tick({force:true});assert.equal(s.calls.length,4);});
test('a network failure keeps a previously authenticated offer and successful-check date',async t=>{const s=setup(t);await s.updates.check();const checked=s.updates.state.checkedAt;s.updates.fetcher=async()=>{throw new Error('temporary outage');};await s.updates.check();assert.equal(s.updates.state.status,'available');assert.equal(s.updates.state.checkedAt,checked);assert.equal(s.updates.state.canInstall,true);assert.match(s.updates.state.error,/outage/);});
test('no version downgrade even if its build number is higher; same-version rebuild and correct version upgrades work',async t=>{const s=setup(t);s.f.manifest.version='1.6.9';s.f.manifest.build=100;await s.updates.check();assert.equal(s.updates.state.status,'current');s.f.manifest.version='1.7.0';await s.updates.check();assert.equal(s.updates.state.availableBuild,100);assert.equal(compareVersions('1.7.0-review.10','1.7.0-review.9'),1);assert.equal(compareVersions('1.7.0','1.7.0-review.99'),1);assert.equal(compareVersions('1.7.0','1.7.1'),-1);});
test('concurrent download/install requests fetch and launch once, verify full installer, and retain unrelated data',async t=>{const s=setup(t);const library=path.join(s.directory,'library-preserved.json');fs.writeFileSync(library,'synthetic history');await s.updates.check();const download=s.updates.download();assert.equal(download,s.updates.download());await download;assert.equal(s.calls.filter(url=>url!==FEED).length,1);let launches=0;const launch=async(file,args)=>{launches++;assert.deepEqual(args,['/S','--updated','--force-run']);assert.deepEqual(fs.readFileSync(file),s.f.bytes);};const first=s.updates.install(launch),second=s.updates.install(launch);assert.equal(first,second);await first;assert.equal(launches,1);assert.equal(s.calls.length,2);assert.equal(fs.readFileSync(library,'utf8'),'synthetic history');assert.equal(s.updates.state.status,'installing');assert.equal(s.updates.state.canInstall,false);assert.deepEqual(UPDATE_ARGUMENTS,['/S','--updated','--force-run']);});
test('ready installer and signed availability survive restart; notification announces once per release',async t=>{const s=setup(t);let announced=0;s.updates.available=()=>{announced++;};await s.updates.check();await s.updates.download();s.updates.announce();assert.equal(announced,1);const restored=new Updates(s.directory,{...s.options,available:()=>{announced++;}});assert.equal(restored.state.status,'ready');restored.announce();assert.equal(announced,1);await restored.download();assert.equal(s.calls.filter(url=>url!==FEED).length,1);});
test('a corrupt cached installer is discarded and fetched again before launch',async t=>{const s=setup(t);await s.updates.check();const file=await s.updates.download();fs.writeFileSync(file,Buffer.alloc(s.f.bytes.length));const restored=new Updates(s.directory,s.options);assert.equal(restored.state.status,'available');let launches=0;await restored.install(async path=>{launches++;assert.deepEqual(fs.readFileSync(path),s.f.bytes);});assert.equal(launches,1);assert.equal(s.calls.filter(url=>url!==FEED).length,2);});
test('failed installer launch stays retryable with verified download and never redownloads unnecessarily',async t=>{const s=setup(t);await s.updates.check();await assert.rejects(s.updates.install(async()=>{throw new Error('launch denied');}),/launch denied/);assert.equal(s.updates.state.status,'ready');assert.equal(s.updates.state.canInstall,true);let launched=false;await s.updates.install(async()=>{launched=true;});assert.equal(launched,true);assert.equal(s.calls.filter(url=>url!==FEED).length,1);});
test('bad bytes never reach installer launcher and incomplete cache writes do not leave temporary files',async t=>{const s=setup(t);await s.updates.check();s.updates.fetcher=async()=>({bytes:Buffer.alloc(s.f.bytes.length)});let launched=false;await assert.rejects(s.updates.install(async()=>{launched=true;}),/integrity/);assert.equal(launched,false);assert.equal(s.updates.state.canInstall,true);assert.ok(!fs.readdirSync(s.directory).some(name=>name.includes('.tmp-')));});
test('a cache envelope without the pinned signature cannot create an update offer',async t=>{const s=setup(t);await s.updates.check();const cache=path.join(s.directory,'update-state.json'),data=JSON.parse(fs.readFileSync(cache));const raw=JSON.parse(Buffer.from(data.envelope,'base64'));raw.payload=Buffer.from(JSON.stringify({...s.f.manifest,build:999})).toString('base64');data.envelope=Buffer.from(JSON.stringify(raw)).toString('base64');fs.writeFileSync(cache,JSON.stringify(data));const restored=new Updates(s.directory,s.options);assert.equal(restored.state.status,'idle');assert.equal(restored.manifest,null);});
test('turning automatic checks off preserves manual checking and never invokes downloads',async t=>{const s=setup(t),schedule=new AutomaticUpdateScheduler(s.updates,{enabled:()=>false});await schedule.tick({force:true});assert.equal(s.calls.length,0);await s.updates.check();assert.equal(s.updates.state.status,'available');assert.deepEqual(s.calls,[FEED]);});

test('large authenticated offline-model installer requests a bounded long timeout but rejects incomplete data',async t=>{
  const s=setup(t);s.f.manifest.size=550*1024*1024;let received;
  s.updates.fetcher=async(url,options)=>{
    if(url===FEED){assert.equal(options.maximum,200000);assert.equal(options.timeout,undefined);return{bytes:s.f.envelope(s.f.manifest)};}
    received=options;return{bytes:s.f.bytes};
  };
  await s.updates.check();assert.equal(s.updates.state.status,'available');let launched=false;
  await assert.rejects(s.updates.install(async()=>{launched=true;}),/integrity/);
  assert.equal(received.maximum,s.f.manifest.size);assert.equal(received.timeout,300000);assert.equal(received.deadline,installerDeadline(s.f.manifest.size));assert.ok(received.deadline>=4*60*60*1000,'550 MiB installer deadline must allow slow links');assert.equal(launched,false);
  assert.equal(s.updates.installer,null);assert.equal(s.updates.state.canInstall,true);assert.ok(!fs.readdirSync(s.directory).some(file=>file.endsWith('.exe')||file.includes('.tmp-')));
});
test('installer timeout remains retryable without bypassing signature or integrity checks',async t=>{
  const s=setup(t);await s.updates.check();s.updates.fetcher=async(_url,options)=>{assert.equal(options.maximum,s.f.manifest.size);assert.equal(options.timeout,300000);throw new Error('Network request timed out');};
  await assert.rejects(s.updates.download(),/timed out/);assert.equal(s.updates.state.status,'available');assert.equal(s.updates.installer,null);
  s.updates.fetcher=async()=>({bytes:s.f.bytes});const file=await s.updates.download();assert.deepEqual(fs.readFileSync(file),s.f.bytes);assert.equal(s.updates.state.status,'ready');
});


test('automatic retry cooldown starts when a slow failed update check ends',async t=>{
 const s=setup(t),scheduler=new AutomaticUpdateScheduler(s.updates,{clock:s.options.clock});
 s.updates.fetcher=async()=>{s.calls.push('slow-offline');s.time(1_600_000);throw new Error('timed out');};
 await scheduler.tick();
 assert.equal(s.updates.state.lastAttemptAt,1_600_000);
 s.updates.fetcher=async()=>{s.calls.push('retry');return{bytes:s.f.envelope(s.f.manifest)};};
 s.time(1_899_999);await scheduler.tick();assert.deepEqual(s.calls,['slow-offline']);
 s.time(1_900_000);await scheduler.tick();assert.deepEqual(s.calls,['slow-offline','retry']);
});


test('failed automatic update retry deadline survives restart with a signed cached offer',async t=>{
 const s=setup(t);await s.updates.check();
 s.time(2_000_000);s.updates.fetcher=async()=>{throw new Error('synthetic outage');};
 await s.updates.check();
 assert.equal(s.updates.state.lastAttemptAt,2_000_000);
 const cache=JSON.parse(fs.readFileSync(path.join(s.directory,'update-state.json'),'utf8'));
 assert.equal(cache.lastAttemptAt,2_000_000,'the failed check time must be persisted');
 assert.equal(cache.lastAttemptFailed,true);
 let requests=0;
 const recovered=new Updates(s.directory,{...s.options,fetcher:async()=>{requests++;return{bytes:s.f.envelope(s.f.manifest)};}});
 assert.equal(recovered.state.lastAttemptAt,2_000_000);
 assert.ok(recovered.state.error,'the scheduler must know that the last check failed');
 const scheduler=new AutomaticUpdateScheduler(recovered,{clock:s.options.clock});
 s.time(2_299_999);await scheduler.tick();assert.equal(requests,0);
 s.time(2_300_000);await scheduler.tick();assert.equal(requests,1);
 assert.equal(recovered.state.error,null);
});

test('update feed and installer fetches enforce an HTTPS-only redirect guard and finite total deadline',async t=>{
 const s=setup(t);const seen=[];
 s.updates.fetcher=async(url,options)=>{seen.push({url,options});return{bytes:url===FEED?s.f.envelope(s.f.manifest):s.f.bytes};};
 await s.updates.check();
 await s.updates.download();
 assert.equal(seen.length,2);
 for(const {url,options} of seen){
  assert.equal(typeof options.guard,'function',url+' missing redirect guard');
  assert.doesNotThrow(()=>options.guard(new URL('https://github.com/test')),url+' valid https control');
  assert.throws(()=>options.guard(new URL('http://github.com/test')),url+' should reject http');
  assert.ok(Number.isFinite(options.deadline)&&options.deadline>0,url+' missing finite deadline');
 }
 assert.equal(installerDeadline(2500),30*60*1000);
 assert.equal(installerDeadline(550*1024*1024),Math.ceil((550*1024*1024/32_000)*1000));
});
