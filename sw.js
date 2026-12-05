self.addEventListener("install",function(){self.skipWaiting()});self.addEventListener("activate",function(e){e.waitUntil(self.clients.claim())});
self.addEventListener("notificationclick",function(e){e.notification.close();var u=(e.notification.data&&e.notification.data.url)||"./index.html";e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(function(l){for(var i=0;i<l.length;i++){if("focus" in l[i]){l[i].navigate(u);return l[i].focus()}}return self.clients.openWindow(u)}))});
self.addEventListener("push",function(e){var d={};try{d=e.data.json()}catch(x){d={body:e.data?e.data.text():""}}
e.waitUntil(self.registration.showNotification(d.title||"جودة الحلقات",{body:d.body||"",icon:"icon-192.png",badge:"icon-192.png",tag:"jh-ev",renotify:true,dir:"rtl",lang:"ar",data:{url:d.url||"./index.html"}}))});
var CV="jh-v3";
self.addEventListener("fetch",function(e){var r=e.request;if(r.method!=="GET")return;var u=new URL(r.url);if(u.origin!==location.origin||u.pathname.indexOf("/api/")===0)return;
e.respondWith(fetch(r).then(function(res){if(res&&res.status===200){var c=res.clone();caches.open(CV).then(function(ca){return ca.put(r,c)}).catch(function(){})}return res}).catch(function(){return caches.match(r).then(function(m){return m||(r.mode==="navigate"?caches.match("./index.html"):null)}).then(function(m){return m||Response.error()})}))});
