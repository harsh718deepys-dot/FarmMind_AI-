// Firebase Cloud Messaging Service Worker
/* global importScripts, firebase */
importScripts('https://www.gstatic.com/firebasejs/10.14.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.0/firebase-messaging-compat.js');

self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : {};
  const title = data?.notification?.title || 'FarmMind AI Reminder';
  const options = {
    body: data?.notification?.body || 'Check your crop schedule and weather alerts.',
    icon: './favicon.svg',
  };
  event.waitUntil(self.registration.showNotification(title, options));
});
