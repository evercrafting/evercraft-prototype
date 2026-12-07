import {pagesClient} from '../pages-client.mjs?v=social-session-recovery1';
const expected = 'https://evercrafting.github.io/evercraft-prototype/';
if (location.origin === 'https://evercrafting.github.io' && location.pathname === '/evercraft-prototype/account-social-callback.html') {
  const client = pagesClient({browser:window, appURL:expected, brokerURL:'https://evercraft-owner-social.evercraft-app.workers.dev', authorizationURL:'https://evercraft-owner-social.evercraft-app.workers.dev', authorizationPath:'/auth/pages-social', enrollRenewal:true});
  client.finish().catch(() => {
    document.querySelector('[role=status]').textContent = 'EverCraft sign-in could not finish. Return to Evercraft and try again.';
  });
}
