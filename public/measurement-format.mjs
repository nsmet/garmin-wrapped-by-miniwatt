// Format only at the display boundary; calculations retain the source precision.
const number=new Intl.NumberFormat('en',{maximumFractionDigits:1});
const decimal=new Intl.NumberFormat('en',{minimumFractionDigits:1,maximumFractionDigits:1});
export const formatNumber=value=>number.format(value);
export const formatDecimal=value=>decimal.format(value);

// Activity times need seconds. Round once before splitting so 59.5s carries
// into the next minute (and 59m 59.5s into the next hour).
export function formatActivityTime(seconds){
 const total=Math.round(seconds),hours=Math.floor(total/3600),minutes=Math.floor(total%3600/60),remainder=String(total%60).padStart(2,'0');
 return hours?`${hours}h ${String(minutes).padStart(2,'0')}m ${remainder}s`:`${minutes}m ${remainder}s`;
}

// Distance display units. Garmin sends distances in metres; calculations stay in metres
// and only the displayed value and its labels follow the account's unit setting.
export const DISTANCE_UNITS={
 km:{key:'km',metres:1000,short:'km',upper:'KM',plural:'KILOMETRES'},
 mi:{key:'mi',metres:1609.344,short:'mi',upper:'MI',plural:'MILES'}
};
export const distanceUnit=key=>DISTANCE_UNITS[key]||DISTANCE_UNITS.km;
// Garmin Connect's account setting: metric, statute_us (miles, feet) or statute_uk
// (miles for distance, metric elsewhere). Both statute systems show distance in miles.
export const GARMIN_MEASUREMENT_SYSTEMS=['metric','statute_us','statute_uk'];
// Fallback when Garmin does not return the account setting: the device's time zone
// (more reliable than the browser language, which is often en-US everywhere), then
// an explicit region in the locale. Only the US and UK time zones mean miles.
const MILE_ZONES=/^(America\/(New_York|Detroit|Kentucky\/.+|Indiana\/.+|Chicago|Menominee|North_Dakota\/.+|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak)|Pacific\/Honolulu|US\/.+|Europe\/(London|Belfast|Isle_of_Man|Jersey|Guernsey))$/;
const MILE_REGIONS=new Set(['US','GB','LR','MM']);
export function distanceUnitFor({measurementSystem,timeZone,locale}={}){
 if(measurementSystem==='metric')return {unit:'km',source:'garmin'};
 if(measurementSystem==='statute_us'||measurementSystem==='statute_uk')return {unit:'mi',source:'garmin'};
 if(typeof timeZone==='string'&&timeZone)return {unit:MILE_ZONES.test(timeZone)?'mi':'km',source:'device'};
 let region='';try{region=new Intl.Locale(locale).region||'';}catch{}
 return {unit:MILE_REGIONS.has(region)?'mi':'km',source:'device'};
}
