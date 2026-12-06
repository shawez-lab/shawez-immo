/* La page /visite/ : le lien « Choisir un créneau » du PDF d'estimation et de l'e-mail au vendeur.
   Le vendeur y arrive sans session (un autre navigateur, son téléphone) : la clé de sa demande suffit, il n'a rien à
   retaper, et sa visite est demandée sur son dossier. Sans clé valable, la page redevient le rendez-vous en 2 clics. */
import { test, expect } from '@playwright/test';
import { fausseBan, estimationComplete, moi } from './aides.mjs';

test.beforeEach(async ({ page }) => { await fausseBan(page); });

test('depuis le PDF : le vendeur choisit son créneau sans rien retaper, et le retrouve dans son espace', async ({ page, browser }, info) => {
  const { contact, reponse } = await estimationComplete(page, { adresse: '30 rue Bannelier Dijon' }, { prenom: 'Nadia', nom: 'Essai' });
  expect(reponse.statut).toBe(201);
  const lien = new URL(await page.locator('[data-test="pdf-lien"]').getAttribute('href'), 'http://site.test').searchParams;
  const cle = lien.get('cle'), ref = lien.get('reference');
  expect(ref).toBe(reponse.corps.reference);

  // un autre navigateur, sans session : celui qui ouvre le PDF reçu par e-mail
  const ailleurs = await browser.newContext({ ...info.project.use, storageState: undefined });
  const p = await ailleurs.newPage();
  await p.route(/tracker\.metricool\.com/, (r) => r.abort());
  // l'adresse de la page porte la clé du dossier : aucune mesure d'audience ne doit la recevoir
  const mesures = [], origine = new URL(page.url()).origin;
  p.on('request', (r) => { if (!r.url().startsWith(origine + '/') && !/^(data|blob|about):/.test(r.url())) mesures.push(r.url()); });
  await p.goto(`/visite/?c=${cle}&r=${ref}`);
  await expect(p.locator('h1')).toContainText('Votre prix précis');
  const rdv = p.locator('#rdv');
  await expect(rdv).toContainText(`Bonjour ${contact.prenom}.`);
  await expect(rdv.locator('.rdvx-day').first()).toBeVisible();
  await rdv.locator('.rdvx-day').nth(1).click();
  const heure = rdv.locator('.rdvx-h').first(), debut = await heure.getAttribute('data-h');
  await heure.click();
  await expect(rdv.locator('.rdvx-choisi')).toContainText('Rendez-vous');
  await expect(rdv.locator('input:not([name="ee_hp"])'), 'rien à retaper : ni prénom, ni téléphone, ni adresse').toHaveCount(0);
  await p.screenshot({ path: `captures/${info.project.name}-visite-1-choix.png`, fullPage: true });
  await rdv.locator('[data-test="rdv-confirmer"]').click();
  await expect(rdv.locator('[data-test="rdv-ok"]')).toContainText('C\'est noté');
  await expect(rdv.locator('[data-test="rdv-ok"]')).toContainText(ref);
  await p.screenshot({ path: `captures/${info.project.name}-visite-2-note.png`, fullPage: true });

  // la visite est sur son dossier : il la retrouve dans son espace (premier navigateur, connecté)
  expect(JSON.stringify((await moi(page)).demandes[0])).toContain(debut);

  // page rouverte : le créneau demandé est rappelé, et il n'est plus proposé
  await p.reload();
  await expect(rdv.locator('[data-test="rdv-demande"]')).toContainText('Créneau déjà demandé');
  await rdv.locator('.rdvx-day').nth(1).click();
  await expect(rdv.locator(`.rdvx-h[data-h="${debut}"]`)).toHaveCount(0);

  // un créneau touché dans le PDF arrive déjà choisi : il ne reste qu'à confirmer
  await rdv.locator('.rdvx-day').nth(2).click();
  const autre = await rdv.locator('.rdvx-h').first().getAttribute('data-h');
  await p.goto(`/visite/?c=${cle}&r=${ref}&h=${encodeURIComponent(autre)}`);
  await expect(rdv.locator(`.rdvx-h[data-h="${autre}"]`)).toHaveAttribute('aria-pressed', 'true');
  await expect(rdv.locator('[data-test="rdv-confirmer"]')).toBeVisible();
  // un créneau du PDF qui n'est plus libre : la page le dit et propose les autres
  await p.goto(`/visite/?c=${cle}&r=${ref}&h=${encodeURIComponent(debut)}`);
  await expect(rdv.locator('.rdvx-err')).toContainText('n\'est plus libre');
  expect(mesures, 'avec la clé dans l\'adresse, la page n\'appelle aucun autre site').toEqual([]);
  await ailleurs.close();
});

test('sans clé valable : la page redevient le rendez-vous en 2 clics, avec prénom, téléphone et adresse', async ({ page }) => {
  for (const adresse of ['/visite/', '/visite/?c=cle-inconnue-0000-0000-0000&r=E-00000000-000000']) {
    await page.goto(adresse);
    const rdv = page.locator('#rdv');
    await rdv.locator('.rdvx-h').first().click();
    await expect(rdv.locator('input[name="prenom"]')).toBeVisible();
    await expect(rdv.locator('input[name="telephone"]')).toBeVisible();
    await expect(rdv.locator('input[name="adresse"]')).toBeVisible();
    await expect(rdv).not.toContainText('Bonjour');
  }
  // hors des moteurs de recherche, comme /merci/
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});
