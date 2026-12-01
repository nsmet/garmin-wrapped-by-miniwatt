import {test,expect} from '@playwright/test';
test.beforeEach(async({page})=>{await page.clock.setFixedTime(new Date('2025-10-23T12:00:00Z'));});
const runs=[{id:'1',utc:Date.UTC(2025,2,10,6),distance:5000},{id:'2',utc:Date.UTC(2025,2,17,6),distance:10000}].map(r=>({...r,type:'running',parentId:null,duration:1800}));
async function mocked(page,settings){
 await page.route('**/api/**',async route=>{
  const action=new URL(route.request().url()).pathname.split('/').pop(),input=route.request().postDataJSON();
  if(action==='config')return route.fulfill({json:{personalEnabled:true,sessionMinutes:20}});
  if(action==='settings')return typeof settings==='number'?route.fulfill({status:settings,json:{error:{code:'GARMIN_UNAVAILABLE',message:'Unavailable'}}}):route.fulfill({json:settings});
  if(action==='activities')return route.fulfill({json:{activities:input.start?[]:runs,complete:!!input.start,next:input.start?null:runs.length}});
  if(action==='wellness')return route.fulfill({json:{daily:[]}});
  if(action==='sleep')return route.fulfill({json:{sleep:[]}});
  if(action==='hrv')return route.fulfill({json:{hrv:[]}});
  return route.fulfill({json:{connected:true,disconnected:true}});
 });
 await page.goto('/');await page.locator('#connect-open').click();await page.locator('#api-key').fill('not-a-real-key-123');await page.locator('.connect-submit').click();
 await expect(page.locator('#story')).toBeVisible();
}
async function open(page,id){await page.evaluate(id=>{location.hash=id;},id);await expect(page.locator('#story')).toHaveAttribute('data-story',id);}

test('A Garmin account set to statute units sees miles on cards, charts and the activity breakdown',async({page})=>{
 await mocked(page,{measurementSystem:'statute_us'});
 await open(page,'running-distance');
 await expect(page.locator('#story-description')).toContainText('9.3 RECORDED MILES');await expect(page.locator('#story-description')).toContainText('4.7 mi per run');
 await open(page,'running-longest');await expect(page.locator('#story-description')).toContainText('01: 6.2 mi; 02: 3.1 mi');
 await expect(page.locator('#story-description')).not.toContainText('km');
 await page.locator('#chapters-button').dispatchEvent('click');await page.locator('#recap-details').click();
 await expect(page.locator('#coverage-details')).toContainText('Distances are in miles, following your Garmin Connect unit setting.');
 await page.locator('.activity-audit summary').first().click();await expect(page.locator('.activity-audit ol li').first()).toContainText('3.1 mi');
});

test('A metric account sees kilometres, and an unavailable setting never blocks the recap',async({page})=>{
 await mocked(page,{measurementSystem:'metric'});
 await open(page,'running-distance');await expect(page.locator('#story-description')).toContainText('15.0 RECORDED KILOMETRES');
 await page.unrouteAll();await page.goto('about:blank');
 await mocked(page,503);
 await open(page,'running-distance');await expect(page.locator('#story-description')).toContainText('RECORDED');
});
