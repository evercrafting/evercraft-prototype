import {pagesClient} from '../pages-client.mjs?v=device-renewal1';
const expected = 'https://evercrafting.github.io/evercraft-prototype/';
if (location.origin === 'https://evercrafting.github.io' && location.pathname === '/evercraft-prototype/account-social-callback.html') {
  const client = pagesClient({browser:window, appURL:expected, brokerURL:'https://evercraft-owner-social.evercraft-app.workers.dev', authorizationURL:'https://evercraft-owner-social.evercraft-app.workers.dev', authorizationPath:'/auth/pages-social'});
  client.finish().catch(() => {
    document.querySelector('[role=status]').textContent = 'Social sign-in could not finish. Return to Evercraft and try again.';
  });
}
