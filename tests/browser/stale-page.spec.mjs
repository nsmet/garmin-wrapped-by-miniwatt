import {test,expect} from '@playwright/test';
test.beforeEach(async({page})=>{await page.clock.setFixedTime(new Date('2025-10-23T12:00:00Z'));});

// A tab opened before a deploy keeps the older shared modules. When the recap code loads after
// the import, it can ask one of them for an export that only the new version has.
test('A page left open across a deploy asks for a reload instead of showing a module error',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 let stale=true;
 await page.route('**/app.mjs',route=>stale?route.fulfill({contentType:'text/javascript',body:"import {exportFromANewerDeploy} from './measurement-format.mjs';export const prepareRecap=exportFromANewerDeploy;"}):route.continue());
 await page.route('**/api/**',async route=>{
  const action=new URL(route.request().url()).pathname.split('/').pop(),input=route.request().postDataJSON();
  if(action==='config')return route.fulfill({json:{personalEnabled:true,sessionMinutes:20}});
  if(action==='activities')return route.fulfill({json:{activities:input.start?[]:[{id:'1',utc:Date.UTC(2025,2,10,6),type:'running',parentId:null,distance:5000,duration:1800}],complete:!!input.start,next:input.start?null:1}});
  if(action==='wellness')return route.fulfill({json:{daily:[]}});
  if(action==='sleep')return route.fulfill({json:{sleep:[]}});
  if(action==='hrv')return route.fulfill({json:{hrv:[]}});
  if(action==='settings')return route.fulfill({json:{measurementSystem:'metric'}});
  return route.fulfill({json:{connected:true,disconnected:true}});
 });
 await page.goto('/');await page.locator('#connect-open').click();await page.locator('#api-key').fill('not-a-real-key-123');await page.locator('.connect-submit').click();
 await expect(page.locator('#loading-status')).toHaveText('Garmin Wrapped was updated while this page was open. Reload the page and connect again to build your recap.');
 await expect(page.locator('#loading-retry')).toHaveText('Reload the page ↗');
 stale=false;
 await Promise.all([page.waitForEvent('load'),page.locator('#loading-retry').click()]);
 await expect(page.locator('#connect-open')).toBeVisible();
 expect(errors).toEqual([]);
});
