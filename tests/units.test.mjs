import test from 'node:test';
import assert from 'node:assert/strict';
import {distanceUnitFor,DISTANCE_UNITS} from '../public/measurement-format.mjs';
import {unitSettings} from '../server/garmin.mjs';
import {handleApi,seal} from '../server/api.mjs';
import {buildRecap} from '../public/metrics.mjs';
import {collectRecap} from '../public/importer.mjs';
import {datasetFromPlan,displayFields,sanitizedCard,chartDescription} from '../public/story-model.mjs';
import {cardSpec,recapContext} from '../public/dot-spec.mjs';
import {build} from '../public/dot-engine.mjs';
import {recapSequence} from '../public/recap-sequence.mjs';
import {demoDataset} from '../public/sample-data.mjs';

const token='a.b.c',secret='x'.repeat(43),env={SESSION_SECRET:secret,GARMIN_MODE:'personal'};
const MI=1609.344;
// Two rides of exactly 10 and 20 miles, a 5 km run and a 5 km run, so both unit systems give round figures.
const activities=[
 {id:'r1',utc:Date.UTC(2025,2,1,7),type:'cycling',parentId:null,distance:10*MI,duration:3600},
 {id:'r2',utc:Date.UTC(2025,2,8,7),type:'cycling',parentId:null,distance:20*MI,duration:7200},
 {id:'u1',utc:Date.UTC(2025,3,1,7),type:'running',parentId:null,distance:5000,duration:1800},
 {id:'u2',utc:Date.UTC(2025,3,8,7),type:'running',parentId:null,distance:5000,duration:1800}
];
const recap=distanceUnit=>buildRecap({year:2025,timeZone:'UTC',distanceUnit,activities,indexComplete:true,now:new Date(Date.UTC(2026,0,15))});
const story=(plan,id)=>plan.stories.find(s=>s.id===id);

test('Garmin statute settings mean miles; metric means kilometres; otherwise the time zone decides',()=>{
 assert.deepEqual(distanceUnitFor({measurementSystem:'statute_us',timeZone:'Europe/Brussels'}),{unit:'mi',source:'garmin'});
 assert.deepEqual(distanceUnitFor({measurementSystem:'statute_uk'}),{unit:'mi',source:'garmin'});
 assert.deepEqual(distanceUnitFor({measurementSystem:'metric',timeZone:'America/New_York'}),{unit:'km',source:'garmin'});
 for(const zone of ['America/New_York','America/Los_Angeles','America/Indiana/Indianapolis','Pacific/Honolulu','Europe/London'])assert.equal(distanceUnitFor({timeZone:zone}).unit,'mi',zone);
 for(const zone of ['Europe/Brussels','Europe/Dublin','America/Toronto','Australia/Sydney','UTC'])assert.equal(distanceUnitFor({timeZone:zone}).unit,'km',zone);
 // A bare language (en) is not a country: it never switches anyone to miles.
 assert.equal(distanceUnitFor({locale:'en'}).unit,'km');assert.equal(distanceUnitFor({locale:'en-US'}).unit,'mi');assert.equal(distanceUnitFor({}).unit,'km');
});

test('Only the measurement system leaves the profile settings, and any Garmin error is treated as unknown',async()=>{
 const call=body=>unitSettings({token,fetcher:async url=>{assert.ok(url.endsWith('/userprofile-service/userprofile/settings'));return typeof body==='number'?new Response('private',{status:body}):Response.json(body);},sleep:async()=>{}});
 assert.deepEqual(await call({measurementSystem:'statute_us',displayName:'private',birthDate:'1990-01-01',weight:80000}),{measurementSystem:'statute_us'});
 assert.deepEqual(await call({userData:{measurementSystem:'STATUTE_UK',gender:'private'}}),{measurementSystem:'statute_uk'});
 assert.deepEqual(await call({measurementSystem:'nautical'}),{measurementSystem:null});
 assert.deepEqual(await call({}),{measurementSystem:null});
 for(const status of [401,403,404,500])assert.deepEqual(await call(status),{measurementSystem:null});
});

test('The settings route keeps the session alive even when Garmin refuses the request',async()=>{
 const user='owner',cookie=await seal({user,token,exp:Date.now()+10000},secret);
 const req=()=>new Request('https://mini.test/api/settings',{method:'POST',headers:{Origin:'https://mini.test','Content-Type':'application/json','oai-authenticated-user-id':user,Cookie:'__Host-mini-session='+cookie},body:'{}'});
 const ok=await handleApi(req(),env,{fetcher:async()=>Response.json({measurementSystem:'metric',fullName:'private'}),log(){}});
 assert.equal(ok.status,200);assert.deepEqual(await ok.json(),{measurementSystem:'metric'});
 const refused=await handleApi(req(),env,{fetcher:async()=>new Response('',{status:401}),log(){}});
 assert.equal(refused.status,200);assert.equal(refused.headers.get('Set-Cookie'),null,'the session cookie is not cleared');
});

test('Kilometre recaps are unchanged; mile recaps convert every distance, label and headline',()=>{
 const km=recap('km'),mi=recap('mi');
 assert.equal(story(km,'cycling-distance').value,'48.3');assert.equal(story(km,'cycling-distance').unit,'RECORDED KILOMETRES');
 assert.deepEqual(story(km,'cycling-distance').title,['THE KILOMETRES','ROLLED.']);assert.match(story(km,'cycling-distance').caption,/^24\.1 km per ride/);
 assert.equal(story(km,'running-longest').unit,'KM · LONGEST RECORDED');assert.equal(story(km,'running-longest').chart.unit,'km');
 assert.deepEqual(km.units,{distance:'km',source:'default'});

 assert.equal(story(mi,'cycling-distance').value,'30.0');assert.equal(story(mi,'cycling-distance').unit,'RECORDED MILES');
 assert.deepEqual(story(mi,'cycling-distance').title,['THE MILES ROLLED.']);assert.match(story(mi,'cycling-distance').caption,/^15\.0 mi per ride, on average\./);
 assert.equal(story(mi,'cycling-longest').value,'20.0');assert.equal(story(mi,'cycling-longest').unit,'MI · LONGEST RECORDED');
 assert.deepEqual(story(mi,'cycling-longest').chart,{kind:'record',unit:'mi',items:[{label:'01',value:20},{label:'02',value:10}]});
 assert.equal(story(mi,'running-distance').value,'6.2');assert.equal(story(mi,'running-distance').distanceUnit,'mi');
 const finale=story(mi,'finale').chart.items.find(i=>i.label==='MILES');assert.ok(finale,'finale shows miles');assert.equal(finale.value,'36');
 assert.ok(!story(mi,'finale').chart.items.some(i=>i.label==='KILOMETRES'));
 // Measurements themselves stay in metres.
 assert.equal(mi.metrics.find(m=>m.key==='cycling.distance_sum').unit,'m');
 assert.ok(!JSON.stringify(mi.stories).match(/KILOMET|\bkm\b|\bKM\b/),'no kilometre wording remains in a miles recap');
 assert.throws(()=>buildRecap({year:2025,timeZone:'UTC',distanceUnit:'furlong',activities}));
});

test('Mile cards, dot legends, chart descriptions and sanitized exports all say miles',()=>{
 const d=datasetFromPlan(recap('mi')),stories=recapSequence(d),ctx=recapContext(stories);
 const dist=stories.find(s=>s.id==='cycling-distance'),long=stories.find(s=>s.id==='cycling-longest');
 const exported=sanitizedCard(dist,d);assert.equal(exported.distanceUnit,'mi');assert.equal(displayFields(long).chart.unit,'mi');
 const flow=cardSpec(exported,ctx);assert.match(flow.note,/^EACH DOT = \d[\d.,]* MI$/);assert.match(flow.legend,/^1 dot = [\d.]+ mi$/);
 const top=cardSpec(sanitizedCard(long,d),ctx);assert.match(top.note,/ MI$/);
 const labels=build(top).labels.map(l=>l.t);assert.ok(labels.some(t=>/20\.0 mi$/.test(t)),labels.join(','));assert.ok(!labels.some(t=>/km/.test(t)));
 assert.equal(chartDescription(displayFields(long).chart),'01: 20.0 mi; 02: 10.0 mi');
 const swim=cardSpec({...exported,id:'swimming-distance',value:'0.6',distanceUnit:'mi'},ctx);assert.match(swim.note,/= 0\.\d MI$/,'water units below a mile keep a decimal');
 // Older plans without a unit stay kilometres.
 const legacy=cardSpec({...sanitizedCard(long,d),chart:{kind:'record',items:[{label:'01',value:5}]},distanceUnit:undefined},ctx);
 assert.match(legacy.note,/ (KM|M)$/);assert.ok(build(legacy).labels.some(l=>/ km$/.test(l.t)));
});

test('The importer reads the Garmin unit setting, and falls back to the time zone without failing',async()=>{
 const original=globalThis.fetch;
 const run=async(settings,timeZone='UTC')=>{
  globalThis.fetch=async(url,init)=>{
   const path=url.split('/').pop(),body=JSON.parse(init.body);
   if(path==='settings')return typeof settings==='number'?Response.json({error:{code:'GARMIN_UNAVAILABLE',message:'x'}},{status:settings}):Response.json(settings);
   if(path==='activities')return Response.json({activities:body.start?[]:activities,next:activities.length,complete:!!body.start});
   if(path==='wellness')return Response.json({daily:[]});
   if(['sleep'].includes(path))return Response.json({sleep:[]});
   if(path==='hrv')return Response.json({hrv:[]});
   return Response.json({connected:true,disconnected:true});
  };
  try{return await collectRecap({key:'fictional-test-key',year:2025,timeZone,locale:'en-US'});}finally{globalThis.fetch=original;}
 };
 const us=await run({measurementSystem:'statute_us'});assert.deepEqual(us.units,{distance:'mi',source:'garmin'});assert.equal(story(us,'cycling-distance').unit.split(' ·')[0],'RECORDED MILES');
 const metric=await run({measurementSystem:'metric'},'America/Chicago');assert.deepEqual(metric.units,{distance:'km',source:'garmin'});
 const unknown=await run({measurementSystem:null},'Europe/London');assert.deepEqual(unknown.units,{distance:'mi',source:'device'});
 const failed=await run(503,'Europe/Brussels');assert.deepEqual(failed.units,{distance:'km',source:'device'});assert.ok(story(failed,'cycling-distance'));
});

test('The fictional demo can be previewed in miles',()=>{
 const mi=demoDataset('mi');assert.equal(mi.units.distance,'mi');assert.ok(mi.stories.some(s=>s.unit.startsWith('RECORDED MILES')));
 assert.equal(demoDataset().units.distance,'km');assert.equal(DISTANCE_UNITS.mi.metres,1609.344);
});
