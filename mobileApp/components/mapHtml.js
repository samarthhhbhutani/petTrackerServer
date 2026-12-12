// Leaflet page shared by the native (WebView) and web (iframe) map.
// OpenStreetMap tiles are fine for development; for a public launch use a paid tile provider (OSM's tile policy is for light use).
export const HTML = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>html,body,#m{height:100%;margin:0}.dog{font-size:28px;line-height:28px;text-align:center}</style></head><body><div id="m"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
var map=L.map('m',{zoomControl:false}).setView([20.59,78.96],4);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);
var marker=null,line=null,fence=null,first=true;
map.on('click',function(e){window.ReactNativeWebView.postMessage(JSON.stringify({tap:{lat:e.latlng.lat,lon:e.latlng.lng}}))});
window.update=function(p){
  if(p.track){var pts=p.track.map(function(t){return [t.lat,t.lon]});if(line){line.setLatLngs(pts)}else{line=L.polyline(pts,{color:'#FF6B6B',weight:4,opacity:.8}).addTo(map)}}
  if(fence){map.removeLayer(fence);fence=null}
  if(p.fence){fence=L.circle([p.fence.lat,p.fence.lon],{radius:p.fence.radiusM,color:'#4ECDC4',fillOpacity:.12}).addTo(map)}
  if(p.location){var ll=[p.location.lat,p.location.lon];
    if(marker){marker.setLatLng(ll)}else{marker=L.marker(ll,{icon:L.divIcon({className:'dog',html:'\\ud83d\\udc15',iconSize:[30,30]})}).addTo(map)}
    if(p.location.accuracyM){ if(window.acc){map.removeLayer(window.acc)} window.acc=L.circle(ll,{radius:p.location.accuracyM,color:'#FF9F43',fillOpacity:.1}).addTo(map)}
    if(first||p.recenter){map.setView(ll,16);first=false}}
};
window.ReactNativeWebView.postMessage(JSON.stringify({ready:true}));
</script></body></html>`;
