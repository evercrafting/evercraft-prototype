import {pagesClient} from '../pages-client.mjs?v=social-session-recovery1-shared-session1-reject2';
const expected = location.origin === 'https://joinevercraft.com' ? 'https://joinevercraft.com/' : 'https://evercrafting.github.io/evercraft-prototype/';
if (location.origin + location.pathname === expected + 'account-social-callback.html') {
  const client = pagesClient({browser:window, appURL:expected, brokerURL:'https://evercraft-owner-social.evercraft-app.workers.dev', authorizationURL:'https://evercraft-owner-social.evercraft-app.workers.dev', authorizationPath:'/auth/pages-social', enrollRenewal:true});
  client.finish().catch(() => {
    document.querySelector('[role=status]').textContent = 'EverCraft sign-in could not finish. Return to Evercraft and try again.';
  });
}
