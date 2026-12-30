// לא שומר שום דבר. קיים רק כדי שאתר אחר באותה כתובת לא יטפל בעמוד הזה.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
