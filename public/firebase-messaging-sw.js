// Pratibimb Academy - Firebase Cloud Messaging (FCM) Web Push Service Worker
// Uses only public Firebase web app identifiers (zero private secrets).
importScripts('https://www.gstatic.com/firebasejs/11.0.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.0.2/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyC5Sa7RtdvNYDV8EBgYQmmJBjy2PeZuAFU',
  authDomain: 'pratibimb-academy-a3859.firebaseapp.com',
  projectId: 'pratibimb-academy-a3859',
  storageBucket: 'pratibimb-academy-a3859.firebasestorage.app',
  messagingSenderId: '58869790616',
  appId: '1:58869790616:web:9dca1445750ae2b92ddded',
});

var messaging = firebase.messaging();

messaging.onBackgroundMessage(function (payload) {
  var title = (payload.notification && payload.notification.title) || 'Pratibimb Academy';
  var body = (payload.notification && payload.notification.body) || 'You have a new update.';
  var link = (payload.data && payload.data.url) || self.registration.scope || '/';

  self.registration.showNotification(title, {
    body: body,
    data: { url: link },
    tag: 'pratibimb-notification',
  });
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var targetUrl = (event.notification.data && event.notification.data.url) || self.registration.scope || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        if ('focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
      return null;
    }),
  );
});
